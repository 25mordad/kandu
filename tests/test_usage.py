import json
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from unittest import mock

from kandu.config import ClaudeLimits
from kandu.usage import (MODEL_NAMES_EVERY, ModelNames, Usage, UsageError, model_name, over_limit, parse_usage,
                         read_usage)

# Shape of the real `/usage` text, read from `claude` itself.
REAL_TEXT = """Current session: 28% used · resets Oct 30, 6:20pm
Current week (all models): 93% used · resets Oct 30, 8pm
Current week (Fable): 0% used · resets Oct 30, 8pm
  53%  Trim a file · 6k tokens per request"""
CET = timezone(timedelta(hours=1))
NOW = datetime(2026, 10, 29, 12, tzinfo=CET)  # `/usage` names its times on this machine's clock.
LIMITS = ClaudeLimits(session_5h_percent=70, weekly_percent=60)


def claude_returns(stdout, returncode=0):
    return mock.patch("kandu.usage.subprocess.run",
                      return_value=SimpleNamespace(stdout=stdout, returncode=returncode))


class ModelNamesTest(unittest.TestCase):
    def claude(self, body):
        """Puts a stand-in `claude` first on PATH for this test."""
        import os
        import tempfile
        from pathlib import Path
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        stand_in = Path(tmp.name) / "claude"
        stand_in.write_text("#!/bin/sh\n" + body)
        stand_in.chmod(0o755)
        patch = mock.patch.dict(os.environ, {"PATH": f"{tmp.name}:{os.environ['PATH']}"})
        patch.start()
        self.addCleanup(patch.stop)

    def test_the_model_and_its_own_effort_come_from_claude_code_at_no_cost(self):
        self.claude('case "$*" in *"--model sonnet"*) m=claude-sonnet-5-6 e="auto (currently medium)";; *) m=claude-opus-5-6 e="xhigh (Deeper)";; esac\n'
                    '[ "$ANTHROPIC_BASE_URL" = http://127.0.0.1:9 ] || exit 1\n'
                    'for last; do :; done; [ "$last" = "/effort status" ] || exit 1\n'
                    'echo warning\nprintf \'{"type": "system", "subtype": "init", "model": "%s"}\\n\' "$m"\n'
                    'printf \'{"type": "result", "result": "Current effort level: %s"}\\n\' "$e"\n')
        self.assertEqual(model_name("sonnet"), ("claude-sonnet-5-6", "medium"))
        self.assertEqual(model_name("default"), ("claude-opus-5-6", "xhigh"))

    def test_no_name_when_claude_says_none(self):
        self.claude("echo not logged in\nexit 1\n")
        self.assertEqual(model_name("opus"), (None, None))

    def test_the_names_are_read_again_only_when_old_or_when_claude_changed(self):
        asked, answers, stamp = [], {"default": "a", "opus": "a"}, ["one"]
        more = []
        names = ModelNames(read=lambda short: asked.append(short) or (answers.get(short), "low" if short == "opus" else None),
                           also=lambda: more)
        names.stamp = lambda: list(stamp)
        names.refresh(clock=lambda: 0)
        names.refresh(clock=lambda: MODEL_NAMES_EVERY - 1)
        self.assertEqual((names.names(), len(asked)), ({"default": "a", "opus": "a"}, 5))
        stamp[0], answers["opus"] = "two", "b"
        del answers["default"]
        names.refresh(clock=lambda: 1)
        self.assertEqual(names.names(), {"default": "a", "opus": "b"})  # one not read keeps its last
        names.refresh(clock=lambda: 1 + MODEL_NAMES_EVERY)
        self.assertEqual((len(asked), names.efforts()), (15, {"opus": "low"}))
        more.extend(["claude-opus-4-8", "opus"])  # an exact version set since is read too, a short name only once
        names.refresh(clock=lambda: 2 + MODEL_NAMES_EVERY)
        self.assertEqual(asked[15:], ["default", "opus", "sonnet", "haiku", "fable", "claude-opus-4-8"])


class UsageTest(unittest.TestCase):
    def test_real_text(self):
        usage = parse_usage(REAL_TEXT, now=NOW)
        self.assertEqual((usage.session, usage.week), (28, 93))

    def test_when_each_limit_resets_is_read_from_the_text(self):
        usage = parse_usage(REAL_TEXT, now=NOW)
        self.assertEqual(usage.session_resets, "2026-10-30T18:20:00+01:00")
        self.assertEqual(usage.week_resets, "2026-10-30T20:00:00+01:00")

    def test_a_reset_early_next_year_is_next_year(self):
        text = "Current week (all models): 4% used · resets Jan 2, 9am"
        late = datetime(2026, 12, 30, 12, tzinfo=CET)
        self.assertEqual(parse_usage(text, now=late).week_resets, "2027-01-02T09:00:00+01:00")

    def test_a_reset_with_no_day_is_the_next_time_it_comes(self):
        text = "Current session: 5% used · resets 6:20pm\nCurrent week (all models): 4% used · resets 10am"
        usage = parse_usage(text, now=NOW)
        self.assertEqual(usage.session_resets, "2026-10-29T18:20:00+01:00")
        self.assertEqual(usage.week_resets, "2026-10-30T10:00:00+01:00")

    def test_a_reset_names_its_time_zone(self):
        text = "Current week (all models): 4% used · resets Oct 30, 8pm (America/New_York)"
        self.assertEqual(parse_usage(text, now=NOW).week_resets, "2026-10-30T20:00:00-04:00")

    def test_a_reset_it_cannot_read_is_unknown_but_the_usage_is_still_read(self):
        text = "Current session: 5% used\nCurrent week (all models): 4% used · resets soon"
        usage = parse_usage(text, now=NOW)
        self.assertEqual((usage.session, usage.week, usage.session_resets, usage.week_resets), (5, 4, None, None))

    def test_a_plan_with_no_5_hour_window(self):
        text = "You are currently using your subscription\n\nCurrent week (all models): 4% used · resets Nov 6, 8pm"
        usage = parse_usage(text, now=NOW)
        self.assertEqual((usage.session, usage.week, usage.session_resets), (0, 4, None))
        self.assertEqual(usage.week_resets, "2026-11-06T20:00:00+01:00")

    def test_unknown_text_fails_closed(self):
        with self.assertRaises(UsageError):
            parse_usage("Current session: 28% used")

    def test_read_from_the_json_result(self):
        with claude_returns(json.dumps({"result": REAL_TEXT})):
            usage = read_usage()
        self.assertEqual((usage.session, usage.week), (28, 93))

    def test_every_way_of_not_reading_it_fails_closed(self):
        for stdout, code in (("", 0), ("[]", 0), ('{"result": null}', 0), (json.dumps({"result": REAL_TEXT}), 1)):
            with claude_returns(stdout, code), self.assertRaises(UsageError):
                read_usage(sleep=lambda _: None)

    def test_missing_claude_fails_closed(self):
        with mock.patch("kandu.usage.subprocess.run", side_effect=FileNotFoundError), self.assertRaises(UsageError):
            read_usage()

    def test_an_answer_without_its_limit_lines_is_read_again(self):
        half = json.dumps({"result": "What's contributing to your usage?\nLast 24h · 3480 requests"})
        whole = json.dumps({"result": REAL_TEXT})
        answers = [SimpleNamespace(stdout=half, returncode=0), SimpleNamespace(stdout=whole, returncode=0)]
        pauses = []
        with mock.patch("kandu.usage.subprocess.run", side_effect=answers):
            usage = read_usage(sleep=pauses.append)
        self.assertEqual((usage.session, usage.week), (28, 93))
        self.assertEqual(pauses, [10])

    def test_it_stops_after_the_last_attempt(self):
        half = SimpleNamespace(stdout=json.dumps({"result": "no limits here"}), returncode=0)
        pauses = []
        with mock.patch("kandu.usage.subprocess.run", return_value=half) as run, \
                self.assertRaises(UsageError) as caught:
            read_usage(sleep=pauses.append)
        self.assertEqual((run.call_count, pauses), (3, [10, 10]))
        self.assertIn("unknown shape", str(caught.exception))

    def test_other_failures_are_not_read_again(self):
        with mock.patch("kandu.usage.subprocess.run", return_value=SimpleNamespace(stdout="", returncode=0)) as run, \
                self.assertRaises(UsageError):
            read_usage(sleep=lambda _: None)
        self.assertEqual(run.call_count, 1)

    def test_a_missing_claude_is_not_read_again(self):
        with mock.patch("kandu.usage.subprocess.run", side_effect=FileNotFoundError) as run, \
                self.assertRaises(UsageError):
            read_usage(sleep=lambda _: None)
        self.assertEqual(run.call_count, 1)

    def test_limits_are_reached_at_the_exact_percent(self):
        self.assertIsNone(over_limit(Usage(69, 59), LIMITS))
        self.assertIn("5-hour", over_limit(Usage(70, 0), LIMITS))
        self.assertIn("weekly", over_limit(Usage(0, 60), LIMITS))


if __name__ == "__main__":
    unittest.main()
