import shutil
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from kandu.config import load_config
from kandu import timer
from kandu.timer import render_dashboard, render_service, render_timer
from tests.example_config import copy_kandu_yaml

EXAMPLES = Path(__file__).resolve().parent.parent / "config.example"


class TimerTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        local = Path(tmp.name)
        copy_kandu_yaml(local, local / "backups")
        shutil.copy(EXAMPLES / "projects.example.yaml", local / "projects.yaml")
        self.config = load_config(local)

    def test_service_runs_from_the_venv(self):
        self.assertIn('ExecStart="%h/kandu/.venv/bin/python" -m kandu.supervisor cycle', render_service(self.config))

    def test_a_oneshot_is_limited_by_its_start_timeout(self):
        # RuntimeMaxSec has no effect on Type=oneshot.
        text = render_service(self.config)
        self.assertIn("Type=oneshot", text)
        self.assertIn("TimeoutStartSec=85min", text)
        self.assertNotIn("RuntimeMaxSec", text)

    def test_dashboard_runs_from_the_venv_with_its_token_file(self):
        text = render_dashboard(self.config)
        self.assertIn('ExecStart="%h/kandu/.venv/bin/python" -m kandu.dashboard', text)
        self.assertIn("EnvironmentFile=-%h/kandu/local/.env", text)

    def test_timer_uses_the_wake_interval(self):
        self.config.settings.supervisor.wake_every_minutes = 30
        self.assertIn("OnUnitActiveSec=30min", render_timer(self.config))

    def test_a_cycle_starts_unless_one_is_running(self):
        for state, expected, calls in (("inactive\n", True, 2), ("activating\n", None, 1)):
            with mock.patch("kandu.timer.subprocess.run") as run:
                run.return_value = mock.Mock(stdout=state, returncode=0)
                self.assertIs(timer.start_cycle(), expected)
                self.assertEqual(run.call_count, calls)

    def test_timer_on_reads_the_timer_unit(self):
        for state, expected in (("active\n", True), ("inactive\n", False)):
            with mock.patch("kandu.timer.subprocess.run") as run:
                run.return_value = mock.Mock(stdout=state)
                self.assertIs(timer.timer_on(), expected)
                self.assertIn("kandu.timer", run.call_args.args[0])

    def test_restart_re_arms_the_timer_and_restarts_the_dashboard_from_outside(self):
        with mock.patch.object(timer, "install") as install, mock.patch.object(timer.subprocess, "run") as run:
            timer.restart(self.config)
        install.assert_called_once_with(self.config)
        first, second = (c.args[0] for c in run.call_args_list)
        self.assertEqual(first, ["systemctl", "--user", "try-restart", "kandu.timer", "kandu-sync.timer", "kandu-bazras.timer",
                                 "kandu-backup.timer"])
        self.assertEqual(second[:2], ["systemd-run", "--user"])
        self.assertEqual(second[-1], "kandu-dashboard.service")

    def test_the_backup_wakes_often_and_runs_from_the_venv(self):
        self.assertIn('ExecStart="%h/kandu/.venv/bin/python" -m kandu.backup run', timer.render_backup_service(self.config))
        self.assertIn("OnCalendar=*:0/15", timer.render_backup_timer(self.config))

    def test_turning_the_backup_on_writes_its_units_and_starts_its_timer(self):
        units = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, units)
        with mock.patch.object(timer.subprocess, "run") as run:
            timer.enable_backup(self.config, units)
        self.assertTrue((units / "kandu-backup.service").exists())
        self.assertTrue((units / "kandu-backup.timer").exists())
        self.assertEqual(run.call_args.args[0], ["systemctl", "--user", "enable", "--now", "kandu-backup.timer"])

    def test_dashboard_flag_never_starts_the_timer(self):
        with mock.patch.object(timer, "load_config", return_value=self.config), \
                mock.patch.object(timer, "install") as install, \
                mock.patch.object(timer.subprocess, "run") as run, \
                mock.patch("sys.argv", ["timer", "--dashboard"]):
            self.assertEqual(timer.main(), 0)
        install.assert_called_once()
        run.assert_called_once_with(["systemctl", "--user", "enable", "--now", "kandu-dashboard.service"], check=True)


if __name__ == "__main__":
    unittest.main()
