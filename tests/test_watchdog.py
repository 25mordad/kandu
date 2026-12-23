"""The watchdog keeps Kandu's own units alive, leaves alone what a person stopped, and is noticed when it is silent.

Every test runs on a fake `systemctl` and a clock of its own: no unit of the machine is read, started or stopped."""
import contextlib
import io
import shutil
import subprocess
import tempfile
import unittest
import urllib.error
import warnings
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest import mock
from urllib.parse import urlencode

import yaml

from kandu import doctor, timer, watchdog
from kandu.config import ConfigError, load_config
from kandu.notify import Notifier, NotifyError
from kandu.state import StateStore
from tests.test_dashboard import TOKEN, dispatch
from tests.test_waiting_queue import Adapter, QueueBase

CYCLE, SYNC, DASHBOARD = "kandu.timer", "kandu-sync.timer", "kandu-dashboard.service"
WATCHDOG = "kandu-watchdog.timer"
NOON = datetime(2026, 12, 10, 12, 0, tzinfo=timezone.utc)
# The kinds of an install that listed its own before the watchdog came: no kind of the watchdog's own can be in it.
OWN_KINDS = ["supervisor_stopped", "failure", "needs_decision"]

RUNNING = {"UnitFileState": "enabled", "ActiveState": "active", "InactiveExitTimestampMonotonic": "11219112"}
FAILED = RUNNING | {"ActiveState": "failed"}
STOPPED = RUNNING | {"ActiveState": "inactive"}
NEVER_RAN = STOPPED | {"InactiveExitTimestampMonotonic": "0"}
DISABLED = NEVER_RAN | {"UnitFileState": "disabled"}
NOT_THERE = NEVER_RAN | {"UnitFileState": ""}


class FakeSystemctl:
    """Answers `show` from `units` and keeps every other command; a started unit stays as it is unless `mends`."""

    def __init__(self):
        self.units = {unit: dict(RUNNING) for unit in (*watchdog.UNITS, WATCHDOG)}
        self.asked, self.mends, self.mute = [], False, set()

    def __call__(self, argv, **kwargs):
        assert argv[:2] == ["systemctl", "--user"], argv  # no model, no gh, nothing else is ever run
        if argv[2] == "show":
            if argv[3] in self.mute:
                raise subprocess.CalledProcessError(1, argv)
            wanted = [argv[i + 1] for i, word in enumerate(argv) if word == "-p"]
            said = self.units[argv[3]]
            return SimpleNamespace(stdout="".join(f"{name}={said[name]}\n" for name in wanted), returncode=0)
        self.asked.append((argv[2], argv[-1]))
        if self.mends:
            self.units[argv[-1]] = dict(RUNNING)
        return SimpleNamespace(stdout="", returncode=0)


class Base(QueueBase):
    def setUp(self):
        super().setUp()
        self.systemctl = FakeSystemctl()
        patched = mock.patch.object(timer.subprocess, "run", self.systemctl)
        patched.start()
        self.addCleanup(patched.stop)
        self.config.settings.watchdog.enabled = True
        self.notifier = Notifier(self.store, self.adapter, OWN_KINDS, "en")
        self.store.listeners[:] = [self.notifier.on_event]
        self.answers = True

    def look(self, minutes=0):
        """One pass, so many minutes after noon."""
        return watchdog.Pass(self.config, self.store, NOON + timedelta(minutes=minutes), lambda config, store: self.answers).run()

    def events(self, kind):
        return [e for day in self.store.days() for e in self.store.events(day) if e["type"] == kind]


class UnitsTest(Base):
    def test_an_enabled_unit_that_failed_or_never_ran_is_started(self):
        self.systemctl.units[CYCLE] = FAILED
        self.systemctl.units[SYNC] = NEVER_RAN
        self.systemctl.units[DASHBOARD] = FAILED
        self.assertEqual(self.look(), [])
        self.assertEqual(self.systemctl.asked, [("start", CYCLE), ("start", SYNC), ("start", DASHBOARD)])
        self.assertEqual(self.adapter.sent, [])  # it was put right: no news

    def test_after_three_starts_in_24_hours_it_stops_trying_and_sends_one_text(self):
        self.systemctl.units[SYNC] = FAILED
        for minutes in range(0, 60, 10):
            self.look(minutes)
        self.assertEqual(self.systemctl.asked, [("start", SYNC)] * 3)
        self.assertEqual(len(self.adapter.sent), 1)
        self.assertIn(SYNC, self.adapter.sent[0])
        for hours in (25, 49):  # still broken the next days: told once, and left to the user
            self.look(hours * 60)
        self.assertEqual(len(self.systemctl.asked), 3)
        self.assertEqual(len(self.adapter.sent), 1)

    def test_starts_older_than_24_hours_do_not_count(self):
        self.systemctl.mends = True
        for minutes in (0, 10, 20, 24 * 60 + 5):
            self.systemctl.units[SYNC] = FAILED
            self.look(minutes)
        self.assertEqual(len(self.systemctl.asked), 4)
        self.assertEqual(self.adapter.sent, [])

    def test_a_unit_that_comes_and_goes_past_the_limit_is_still_one_text(self):
        for minutes in range(0, 120, 20):
            self.systemctl.units[SYNC] = FAILED
            self.look(minutes)
            self.systemctl.units[SYNC] = RUNNING
            self.look(minutes + 10)
        self.assertEqual(len(self.systemctl.asked), 3)
        self.assertEqual(len(self.adapter.sent), 1)

    def test_each_unit_has_its_own_limit(self):
        self.systemctl.units[SYNC] = FAILED
        for minutes in range(0, 40, 10):
            self.look(minutes)
        self.systemctl.units[CYCLE] = FAILED
        self.look(40)
        self.assertEqual(self.systemctl.asked[-1], ("start", CYCLE))

    def test_a_disabled_or_missing_unit_and_one_a_person_stopped_are_not_started(self):
        for state in (DISABLED, NOT_THERE, DISABLED | {"ActiveState": "failed"}, STOPPED):
            with self.subTest(state):
                for unit in watchdog.UNITS:
                    self.systemctl.units[unit] = state
                self.assertEqual(self.look(), [])
                self.assertEqual(self.look(10), [])
                self.assertEqual(self.systemctl.asked, [])
        self.assertEqual(self.adapter.sent, [])

    def test_a_50_minute_cycle_whose_timer_has_no_next_wake_causes_nothing(self):
        self.systemctl.units[CYCLE] = RUNNING | {"SubState": "running", "NextElapseUSecMonotonic": "infinity"}
        self.systemctl.units["kandu.service"] = {"UnitFileState": "static", "ActiveState": "activating",
                                                 "InactiveExitTimestampMonotonic": "11219112"}
        for minutes in range(0, 60, 10):
            self.assertEqual(self.look(minutes), [])
        self.assertEqual(self.systemctl.asked, [])
        self.assertEqual(self.store.days(), [])  # nothing logged, nothing told
        self.assertEqual(self.store.heartbeat(), NOON + timedelta(minutes=50))


class UnsentTextTest(Base):
    """Telegram is out of reach when the text goes: it is tried again while the trouble stands, and sent once."""

    def setUp(self):
        super().setUp()
        self.tries, self.reachable = 0, False
        send = self.adapter.send

        def try_to_send(text, buttons=None):
            self.tries += 1
            if not self.reachable:
                raise NotifyError("could not reach Telegram: URLError")
            send(text, buttons)
        self.adapter.send = try_to_send
        clock = mock.patch("kandu.state.datetime", wraps=datetime)
        self.clock = clock.start()
        self.addCleanup(clock.stop)

    def passes(self, first, last):
        for minutes in range(first, last, 10):
            self.clock.now.return_value = NOON + timedelta(minutes=minutes)
            watchdog.Pass(self.config, self.store, NOON + timedelta(minutes=minutes), lambda *_: True,
                          tell=self.notifier.on_event).run()

    def ticks(self, first, last):
        for minute in range(first, last):
            self.clock.now.return_value = NOON + timedelta(minutes=minute)
            self.api.watchdog_tick(NOON + timedelta(minutes=minute))

    def test_a_given_up_unit_is_told_once_telegram_answers(self):
        self.systemctl.units[SYNC] = FAILED
        self.passes(0, 210)  # given up at 30 minutes, then a try each half hour
        self.assertEqual((self.tries, self.adapter.sent), (6, []))
        self.reachable = True
        self.passes(210, 3 * 24 * 60)
        self.assertEqual((self.tries, len(self.adapter.sent)), (7, 1))
        self.assertIn(SYNC, self.adapter.sent[0])

    def test_a_unit_that_came_back_first_is_no_text(self):
        self.systemctl.units[SYNC] = FAILED
        self.passes(0, 40)
        self.systemctl.units[SYNC] = RUNNING
        self.reachable = True
        self.passes(40, 300)
        self.assertEqual((self.tries, self.adapter.sent), (1, []))

    def watch_silence(self):
        self.api.refresh_config = lambda: None
        telling = mock.patch("kandu.dashboard.notifier_for", return_value=self.notifier)
        telling.start()
        self.addCleanup(telling.stop)
        self.store.listeners[:] = []
        self.store.beat(NOON)
        self.ticks(0, 100)  # told at 46 minutes, tried again at 76
        self.assertEqual((self.tries, self.adapter.sent), (2, []))
        self.reachable = True

    def test_a_silent_watchdog_is_told_once_telegram_answers(self):
        self.watch_silence()
        self.ticks(100, 600)
        self.assertEqual((self.tries, len(self.adapter.sent)), (3, 1))

    def test_a_watchdog_that_came_back_first_is_no_text(self):
        self.watch_silence()
        self.store.beat(NOON + timedelta(minutes=100))
        self.ticks(100, 125)
        self.assertEqual((self.tries, self.adapter.sent), (2, []))


class StoppedInTheDigestTest(Base):
    def digest(self, days=0):
        self.config.settings.notify.digest_at = "08:00"
        return self.api.digest_tick(NOON.astimezone() + timedelta(days=days))

    def setUp(self):
        super().setUp()
        clock = mock.patch("kandu.state.datetime", wraps=datetime)  # the log's own clock, one day a digest
        self.clock = clock.start()
        self.clock.now.return_value = NOON + timedelta(hours=1)
        self.addCleanup(clock.stop)

    def test_the_digest_names_a_stopped_unit_once(self):
        self.systemctl.units[SYNC] = STOPPED
        self.look()
        self.look(10)
        self.assertEqual(self.digest(), "sent")  # also when nothing else waits
        self.assertEqual(self.adapter.sent[0].count(SYNC), 1)
        self.look(24 * 60)
        self.assertEqual(self.digest(days=1), "skipped")

    def test_one_started_again_before_the_digest_is_not_named(self):
        self.systemctl.units[SYNC] = STOPPED
        self.look()
        self.systemctl.units[SYNC] = RUNNING
        self.look(10)
        self.assertEqual(self.digest(), "skipped")

    def test_one_stopped_again_later_is_named_again(self):
        self.systemctl.units[SYNC] = STOPPED
        self.look()
        self.assertEqual(self.digest(), "sent")
        self.clock.now.return_value = NOON + timedelta(days=1, hours=1)
        self.systemctl.units[SYNC] = RUNNING
        self.look(24 * 60)
        self.systemctl.units[SYNC] = STOPPED
        self.look(24 * 60 + 10)
        self.assertEqual(self.digest(days=1), "sent")


class DashboardTest(Base):
    def test_no_answer_in_two_passes_in_a_row_restarts_it(self):
        self.answers = False
        self.look()
        self.assertEqual(self.systemctl.asked, [])
        self.look(10)
        self.assertEqual(self.systemctl.asked, [("restart", DASHBOARD)])

    def test_an_answer_between_two_silent_passes_starts_the_count_again(self):
        for minutes, self.answers in ((0, False), (10, True), (20, False), (30, True)):
            self.look(minutes)
        self.assertEqual(self.systemctl.asked, [])

    def test_a_silent_pass_of_long_ago_is_not_the_pass_before(self):
        self.answers = False
        self.look()
        self.look(8 * 60)
        self.assertEqual(self.systemctl.asked, [])

    def test_one_that_crashes_and_comes_back_all_the_time_is_restarted_too(self):
        self.answers = False
        self.systemctl.units[DASHBOARD] = RUNNING | {"ActiveState": "activating"}
        self.look()
        self.look(10)
        self.assertEqual(self.systemctl.asked, [("restart", DASHBOARD)])

    def test_restarts_have_the_same_limit_and_one_text(self):
        self.answers = False
        for minutes in range(0, 200, 10):
            self.look(minutes)
        self.assertEqual(self.systemctl.asked, [("restart", DASHBOARD)] * 3)
        self.assertEqual(len(self.adapter.sent), 1)
        self.assertIn(DASHBOARD, self.adapter.sent[0])

    def test_a_stopped_or_disabled_dashboard_is_not_asked_and_not_restarted(self):
        self.answers = False
        for state in (STOPPED, DISABLED):
            self.systemctl.units[DASHBOARD] = state
            self.look()
            self.look(10)
        self.assertEqual(self.systemctl.asked, [])


class AnswerTest(unittest.TestCase):
    def ask(self, bind, **urlopen):
        config = SimpleNamespace(settings=SimpleNamespace(dashboard=SimpleNamespace(bind=bind, port=8790)))
        with mock.patch("urllib.request.urlopen", **urlopen) as opened:
            return watchdog.dashboard_answers(config), opened.call_args.args[0]

    def test_it_asks_where_the_running_dashboard_listens_not_a_port_changed_since(self):
        with tempfile.TemporaryDirectory() as root:
            store = StateStore(Path(root))
            config = SimpleNamespace(settings=SimpleNamespace(dashboard=SimpleNamespace(bind="0.0.0.0", port=8791)))
            store.write_dashboard_address("127.0.0.1", 8790)
            with mock.patch("urllib.request.urlopen", return_value=mock.MagicMock()) as opened:
                self.assertTrue(watchdog.dashboard_answers(config, store))
            self.assertEqual(opened.call_args.args[0], "http://127.0.0.1:8790/api/v1/days")

    def test_it_asks_the_dashboards_own_address_on_this_machine(self):
        self.assertEqual(self.ask("0.0.0.0", return_value=mock.MagicMock()), (True, "http://127.0.0.1:8790/api/v1/days"))
        self.assertEqual(self.ask("::1", return_value=mock.MagicMock())[1], "http://[::1]:8790/api/v1/days")

    def test_a_refused_or_hanging_connection_is_no_answer_and_an_http_error_is_one(self):
        import urllib.error
        self.assertFalse(self.ask("127.0.0.1", side_effect=ConnectionRefusedError())[0])
        self.assertFalse(self.ask("127.0.0.1", side_effect=TimeoutError())[0])
        self.assertTrue(self.ask("127.0.0.1", side_effect=urllib.error.HTTPError("u", 500, "x", {}, None))[0])


class LateDigestTest(Base):
    def test_a_late_digest_never_restarts_the_dashboard(self):
        self.config.settings.notify.digest_at = "11:30"
        for minutes in range(30, 200, 10):
            self.look(minutes)
        self.assertEqual(self.systemctl.asked, [])

class HeartbeatTest(Base):
    def test_it_is_written_only_when_every_check_ran_to_its_end(self):
        self.look()
        self.assertEqual(self.store.heartbeat(), NOON)
        self.systemctl.mute = {CYCLE}
        self.systemctl.units[SYNC] = FAILED
        self.assertEqual(len(self.look(10)), 1)
        self.assertEqual(self.systemctl.asked, [("start", SYNC)])  # the checks after it still ran
        self.assertEqual(self.store.heartbeat(), NOON)
        self.systemctl.mute = set()
        self.look(20)
        self.assertEqual(self.store.heartbeat(), NOON + timedelta(minutes=20))

    def test_a_dashboard_check_that_breaks_leaves_the_old_heartbeat(self):
        broken = watchdog.Pass(self.config, self.store, NOON, mock.Mock(side_effect=RuntimeError)).run()
        self.assertEqual(broken, [f"{DASHBOARD}: RuntimeError"])
        self.assertIsNone(self.store.heartbeat())


class SilentWatchdogTest(Base):
    """The dashboard's own clock, minutes after noon."""

    def setUp(self):
        super().setUp()
        self.api.refresh_config = lambda: None  # the test's config, not the file's
        telling = mock.patch("kandu.dashboard.notifier_for", return_value=self.notifier)
        telling.start()
        self.addCleanup(telling.stop)
        self.store.listeners[:] = []  # the dashboard tells of the events it logs itself
        self.store.beat(NOON)
        self.api.watchdog_tick(NOON)

    def ticks(self, first, last):
        for minute in range(first, last + 1):
            self.api.watchdog_tick(NOON + timedelta(minutes=minute))

    def test_an_old_heartbeat_starts_the_enabled_timer_once_then_sends_one_text(self):
        self.systemctl.units[WATCHDOG] = FAILED
        self.ticks(1, 30)
        self.assertEqual(self.systemctl.asked, [])
        self.ticks(31, 31)
        self.assertEqual(self.systemctl.asked, [("start", WATCHDOG)])
        self.assertEqual(self.adapter.sent, [])
        self.ticks(32, 300)
        self.assertEqual(self.systemctl.asked, [("start", WATCHDOG)])
        self.assertEqual(len(self.adapter.sent), 1)
        self.assertIn("watchdog is silent", self.adapter.sent[0])

    def test_a_timer_that_runs_but_brings_no_heartbeat_is_armed_again(self):
        self.ticks(31, 300)
        self.assertEqual(self.systemctl.asked, [("restart", WATCHDOG)])
        self.assertEqual(len(self.adapter.sent), 1)

    def test_a_start_that_helped_is_no_news(self):
        self.ticks(31, 31)
        self.store.beat(NOON + timedelta(minutes=32))
        self.ticks(32, 60)
        self.assertEqual(self.adapter.sent, [])

    def test_a_later_silence_is_a_new_one(self):
        self.ticks(31, 60)
        self.store.beat(NOON + timedelta(minutes=61))
        self.ticks(61, 120)
        self.assertEqual(len(self.systemctl.asked), 2)
        self.assertEqual(len(self.adapter.sent), 2)

    def test_a_timer_that_is_not_enabled_or_that_a_person_stopped_is_one_text_and_no_start(self):
        for state in (DISABLED, NOT_THERE, STOPPED):
            with self.subTest(state):
                self.adapter.sent.clear()
                shutil.rmtree(self.store.events_dir, ignore_errors=True)
                self.systemctl.units[WATCHDOG] = state
                self.ticks(31, 120)
                self.assertEqual(self.systemctl.asked, [])
                self.assertEqual(len(self.adapter.sent), 1)
                self.assertIn("its timer is off", self.adapter.sent[0])

    def test_off_it_does_nothing_and_turned_on_again_it_has_its_time(self):
        self.config.settings.watchdog.enabled = False
        self.ticks(31, 500)
        self.config.settings.watchdog.enabled = True
        self.ticks(501, 531)
        self.assertEqual((self.systemctl.asked, self.adapter.sent), ([], []))
        self.ticks(532, 532)
        self.assertEqual(self.systemctl.asked, [("restart", WATCHDOG)])


class TurnedOnTest(Base):
    def test_it_is_off_by_default_and_then_a_pass_does_nothing(self):
        local = self.root / "local"
        self.assertFalse(load_config(local).settings.watchdog.enabled)
        with mock.patch.object(watchdog, "StateStore", side_effect=AssertionError):
            self.assertEqual(watchdog.main(["--local", str(local)]), 0)

    def test_turning_the_setting_on_writes_it_and_starts_the_timer(self):
        turned_on = []
        self.api.watchdog_timer = turned_on.append
        local = self.root / "local"
        for value, starts in (("false", 0), ("true", 1)):
            status, body = dispatch(self.api, "POST", "/api/v1/settings", TOKEN, f"watchdog.enabled={value}")
            self.assertEqual(status, 200, body)
            self.assertEqual(load_config(local).settings.watchdog.enabled, value == "true")
            self.assertEqual(len(turned_on), starts)

    def test_a_timer_systemd_refuses_is_said_and_the_setting_is_saved(self):
        self.api.watchdog_timer = mock.Mock(side_effect=subprocess.CalledProcessError(1, "systemctl"))
        status, body = dispatch(self.api, "POST", "/api/v1/settings", TOKEN, "watchdog.enabled=true")
        self.assertEqual(status, 500)
        self.assertIn("saved", body["error"])
        self.assertTrue(load_config(self.root / "local").settings.watchdog.enabled)

    def test_its_units_run_every_10_minutes_as_their_own_process(self):
        units = self.root / "units"
        timer.enable_watchdog(self.config, units)
        self.assertIn("-m kandu.watchdog", (units / "kandu-watchdog.service").read_text(encoding="utf-8"))
        self.assertIn("OnUnitActiveSec=10min", (units / WATCHDOG).read_text(encoding="utf-8"))
        self.assertEqual(self.systemctl.asked[-1], ("enable", WATCHDOG))

    def test_enabling_kandus_timers_takes_the_watchdog_along_only_when_it_is_on(self):
        for on in (True, False):
            self.config.settings.watchdog.enabled = on
            with mock.patch.object(timer, "load_config", return_value=self.config), \
                    mock.patch.object(timer, "install"), mock.patch.object(timer.subprocess, "run") as run, \
                    mock.patch("sys.argv", ["timer", "--enable"]):
                self.assertEqual(timer.main(), 0)
            self.assertEqual(WATCHDOG in run.call_args.args[0], on)


class MainBase(Base):
    """The command the timer runs, with the setting on in the config file and the notifier it builds itself."""

    def setUp(self):
        super().setUp()
        self.local = self.root / "local"
        self.configure({"enabled": True}, digest_at="23:59", events=OWN_KINDS)
        clock = mock.patch.object(watchdog, "datetime", wraps=datetime)
        self.clock = clock.start()
        self.addCleanup(clock.stop)
        # A store of its own for each run, as each pass is a new process: no listener is left from the test's setup.
        for patched in (mock.patch.object(watchdog, "StateStore", lambda: StateStore(self.root / "state")),
                        mock.patch("kandu.notify.Telegram", return_value=self.adapter),
                        mock.patch("urllib.request.urlopen", return_value=mock.MagicMock())):
            patched.start()
            self.addCleanup(patched.stop)

    def configure(self, section, **notify):
        path = self.local / "kandu.yaml"
        settings = yaml.safe_load(path.read_text(encoding="utf-8"))
        settings["watchdog"] = section
        settings["notify"].update(notify)
        path.write_text(yaml.safe_dump(settings), encoding="utf-8")

    def run_main(self, minutes=0):
        """The exit code and what it said on stderr, so many minutes after noon."""
        self.clock.now.return_value = NOON + timedelta(minutes=minutes)
        with warnings.catch_warnings(), contextlib.redirect_stderr(io.StringIO()) as said:
            warnings.simplefilter("ignore", ResourceWarning)  # what another test left open is not the watchdog's word
            code = watchdog.main(["--local", str(self.local)])
        return code, said.getvalue()


class MainTest(MainBase):
    def test_a_unit_past_its_limit_sends_one_text(self):
        self.systemctl.units[SYNC] = FAILED
        for minutes in range(0, 60, 10):
            self.assertEqual(self.run_main(minutes), (0, ""))
        self.assertEqual(self.systemctl.asked, [("start", SYNC)] * 3)
        self.assertEqual(len(self.adapter.sent), 1)
        self.assertIn(SYNC, self.adapter.sent[0])
        self.assertEqual(self.store.heartbeat(), NOON + timedelta(minutes=50))

    def test_a_check_that_breaks_is_exit_code_1_and_no_heartbeat(self):
        self.systemctl.mute = {CYCLE}
        code, said = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn(CYCLE, said)
        self.assertIsNone(self.store.heartbeat())

    def test_a_broken_config_is_exit_code_1_and_no_pass(self):
        self.configure({"enabled": "perhaps"})
        self.systemctl.units[SYNC] = FAILED
        code, said = self.run_main()
        self.assertEqual(code, 1)
        self.assertIn("problem(s) in config", said)
        self.assertEqual(self.systemctl.asked, [])
        self.assertIsNone(self.store.heartbeat())



class PingTest(MainBase):
    """After a complete pass an outside listener is asked once, and only while the user can be told."""
    URL = "https://listener.example/ping/very-secret"

    def setUp(self):
        super().setUp()
        self.configure({"enabled": True, "ping_url_env": "KANDU_WATCHDOG_PING_URL"})
        patched = mock.patch.dict("os.environ", {"KANDU_WATCHDOG_PING_URL": self.URL})
        patched.start()
        self.addCleanup(patched.stop)
        self.asked, self.trouble = [], None
        opened = mock.patch("urllib.request.urlopen", self.urlopen)
        opened.start()
        self.addCleanup(opened.stop)

    def urlopen(self, url, timeout=None):
        if "/api/v1/" not in url:  # not the dashboard's own answer
            self.asked.append((url, timeout))
            if self.trouble:
                raise self.trouble
        return mock.MagicMock()

    def texts(self, *kinds):
        for kind in kinds:
            extra = {"reason": "Telegram answered 502"} if kind == "notification_failed" else {}
            self.store.record(kind, now=NOON - timedelta(minutes=5), kind="failure", key=f"k{len(self.asked)}", **extra)

    def test_a_complete_pass_asks_the_listener_once_with_nothing_about_kandu(self):
        self.assertEqual(self.run_main(), (0, ""))
        self.assertEqual(self.asked, [(self.URL, watchdog.ANSWER_SECONDS)])

    def test_without_the_setting_nothing_is_sent(self):
        self.configure({"enabled": True})
        self.assertEqual(self.run_main(), (0, ""))
        self.assertEqual(self.asked, [])

    def test_a_watchdog_that_is_off_sends_none(self):
        self.configure({"enabled": False, "ping_url_env": "KANDU_WATCHDOG_PING_URL"})
        self.assertEqual(self.run_main(), (0, ""))
        self.assertEqual(self.asked, [])

    def test_a_check_that_did_not_run_sends_none(self):
        self.systemctl.mute.add(SYNC)
        self.assertEqual(self.run_main()[0], 1)
        self.assertEqual(self.asked, [])

    def test_a_kandu_its_owner_stopped_still_pings(self):
        self.store.request_stop()
        self.run_main()
        self.assertEqual(len(self.asked), 1)

    def test_three_texts_in_a_row_that_could_not_go_send_none_until_one_goes(self):
        self.texts("notification_sent", "notification_failed", "notification_failed")
        self.run_main()
        self.assertEqual(len(self.asked), 1)
        self.texts("notification_failed")
        self.run_main()
        self.assertEqual(len(self.asked), 1)
        self.texts("notification_sent")
        self.run_main()
        self.assertEqual(len(self.asked), 2)

    def test_a_day_after_the_last_failed_text_it_pings_again(self):
        self.texts(*["notification_failed"] * 3)
        self.run_main(minutes=23 * 60)
        self.assertEqual(self.asked, [])
        self.run_main(minutes=24 * 60)
        self.assertEqual(len(self.asked), 1)

    def test_a_listener_in_trouble_is_no_failed_pass_and_its_address_is_said_nowhere(self):
        for trouble, said in ((urllib.error.HTTPError(self.URL, 404, self.URL, {}, None), "answered 404"),
                              (urllib.error.URLError(self.URL), "URLError"), (ValueError(self.URL), "ValueError")):
            with self.subTest(said=said):
                self.trouble = trouble
                code, err = self.run_main()
                self.assertEqual(code, 0)
                self.assertIn(said, err)
                self.assertNotIn("listener.example", err)
        log = "".join(p.read_text(encoding="utf-8") for p in self.store.root.rglob("*") if p.is_file())
        self.assertNotIn("listener.example", log)

    def test_a_missing_address_or_one_that_is_no_web_address_is_said_and_not_asked(self):
        for value, said in (("", "is not set"), ("file:///etc/passwd", "does not hold a web address")):
            with self.subTest(said=said), mock.patch.dict("os.environ", {"KANDU_WATCHDOG_PING_URL": value}):
                code, err = self.run_main()
                self.assertEqual(code, 0)
                self.assertIn(said, err)
                self.assertNotIn("passwd", err)
        self.assertEqual(self.asked, [])

    def test_the_address_itself_in_the_setting_is_refused_and_not_shown(self):
        for wrong in (self.URL, "PING_URL"):  # a name without the prefix would reach the agents
            self.configure({"enabled": True, "ping_url_env": wrong})
            with self.assertRaises(ConfigError) as refused:
                load_config(self.local)
            self.assertIn("watchdog.ping_url_env", str(refused.exception))
            self.assertNotIn(wrong, str(refused.exception))
            status, body = dispatch(self.api, "POST", "/api/v1/settings", TOKEN, urlencode({"watchdog.ping_url_env": wrong}))
            self.assertEqual(status, 400)
            self.assertNotIn(wrong, str(body))

    def test_the_doctor_says_whether_a_ping_can_go(self):
        on = load_config(self.local).settings.watchdog
        self.assertEqual(doctor.check_ping(on, self.local)[0], doctor.OK)
        with mock.patch.dict("os.environ", {"KANDU_WATCHDOG_PING_URL": ""}):
            self.assertEqual(doctor.check_ping(on, self.local)[0], doctor.WARN)
        on.enabled = False
        self.assertEqual(doctor.check_ping(on, self.local)[0], doctor.WARN)
        on.ping_url_env = None
        self.assertIsNone(doctor.check_ping(on, self.local))

if __name__ == "__main__":
    unittest.main()
