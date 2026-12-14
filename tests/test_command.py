"""The `kandu` command: read-only tools over Kandu's copy of GitHub and its own records."""
import io
import json
import shutil
import subprocess
import tempfile
import unittest
from copy import deepcopy
from unittest import mock
from pathlib import Path

from kandu import command
from kandu.github import BoardItem
from kandu.mirror import Mirror
from kandu.state import StateStore

ROOT = Path(__file__).resolve().parent.parent
REPO = "acme-org/website"
PROJECT = "website"
TOKEN = "tok-9f8e7d6c5b4a3921"
HOST = "hidden-host.example.net"
USER = "builder"
ISSUE = f"https://github.com/{REPO}/issues/{{}}"
META = {"project_id": "P", "fields": {
    "Status": {"id": "FS", "options": {c: f"s-{c}" for c in ("Backlog", "To do", "In progress", "In review", "Done",
                                                             "Technical debt", "Blocked")}}}}


class Remote:
    """GitHub as the copy first read it. The tools themselves never reach it."""

    def __init__(self):
        self.calls = 0
        self.items = [
            BoardItem(REPO, 1, "Add a login page", ISSUE.format(1), "In review", ["agent"], "## Goal\nLog in."),
            BoardItem(REPO, 2, "Fix the footer", ISSUE.format(2), "Backlog", ["agent"], "body"),
            BoardItem(REPO, 3, "Clean old styles", ISSUE.format(3), "Technical debt", ["agent"], "body"),
        ]
        self.pr = {"number": 7, "title": "Add a login page", "state": "OPEN", "url": f"https://github.com/{REPO}/pull/7",
                   "body": "Closes #1", "changedFiles": 2, "headRefName": "kandu/1-login", "headRefOid": "abc",
                   "isDraft": False, "isCrossRepository": False, "mergeable": "MERGEABLE", "labels": [],
                   "comments": [], "files": [], "reviewThreads": [],
                   "statusCheckRollup": [{"name": "tests", "status": "COMPLETED", "conclusion": "SUCCESS"}]}

    def read_board(self, board):
        self.calls += 1
        return deepcopy(self.items), META

    def read_repo(self, repo, since=None):
        self.calls += 1
        issues = [{"number": i.number, "title": i.title, "body": i.body, "url": i.url, "state": "OPEN",
                   "labels": i.labels, "comments": []} for i in self.items]
        return {"default_branch": "main", "issues": issues, "prs": [deepcopy(self.pr)]}


class Base(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.local = self.root / "local"
        self.local.mkdir()
        settings = (ROOT / "config.example" / "kandu.example.yaml").read_text(encoding="utf-8")
        settings = settings.replace("reach: ssh laptop", f"reach: ssh {USER}@{HOST}")
        settings = settings.replace("destination: ~/kandu-backups", "destination: /srv/private-backups")
        (self.local / "kandu.yaml").write_text(settings, encoding="utf-8")
        shutil.copy(ROOT / "config.example" / "projects.example.yaml", self.local / "projects.yaml")
        (self.local / ".env").write_text(f"KANDU_DASHBOARD_TOKEN={TOKEN}\n", encoding="utf-8")
        self.store = StateStore(self.root / "state")
        self.remote = Remote()
        self.mirror_dir = self.root / "mirror"
        from kandu.config import load_config
        board = next(p for p in load_config(self.local).projects if p.name == PROJECT).board
        seeded = Mirror(self.remote, self.mirror_dir, account="kandu-bot")
        seeded.refresh_board(board)
        seeded.refresh_repo(REPO)
        self.read_before = self.remote.calls
        self.timers = {"supervisor": True, "sync": True, "bazras": False, "backup": False}

    def install(self, local):
        return command.Install(local, store=self.store, mirror_dir=self.mirror_dir, timers=lambda: self.timers,
                               dashboard_answers=lambda: True)

    def run_tool(self, *argv):
        out, err = io.StringIO(), io.StringIO()
        code = command.run(["--local", str(self.local), *argv], install_for=self.install, out=out, err=err)
        return code, out.getvalue(), err.getvalue()

    def json(self, *argv):
        code, out, err = self.run_tool(*argv, "--json")
        self.assertEqual(code, 0, err)
        return json.loads(out)

    def event(self, kind, task=1, **fields):
        return self.store.record(kind, task=f"{REPO}#{task}", project=PROJECT, **fields)


class HelpTest(Base):
    def test_help_lists_every_tool(self):
        out = io.StringIO()
        with self.assertRaises(SystemExit), mock.patch("sys.stdout", out):
            command.run(["--help"])
        for tool in ("projects", "tasks", "task", "changes", "health", "brief", "requests", "splits", "held",
                     "debt", "questions"):
            self.assertIn(tool, out.getvalue())

    def test_the_command_runs_from_any_folder_with_the_installs_python(self):
        script = (ROOT / "bin" / "kandu").read_text(encoding="utf-8")
        self.assertIn('cd "$repo"', script)
        self.assertIn(".venv/bin/python -m kandu.command", script)
        done = subprocess.run(["bash", "-n", str(ROOT / "bin" / "kandu")], capture_output=True)
        self.assertEqual(done.returncode, 0)


class ReadTest(Base):
    def test_projects_lists_repos_board_and_pause(self):
        self.store.pause_project(PROJECT)
        answer = self.json("projects")
        website = next(p for p in answer["projects"] if p["name"] == PROJECT)
        self.assertEqual(website, {"name": PROJECT, "repos": [REPO], "board": "acme-org/1", "paused": True})

    def test_tasks_lists_each_with_id_title_column_status_and_link(self):
        answer = self.json("tasks", "--project", PROJECT)
        first = answer["tasks"][0]
        self.assertEqual({k: first[k] for k in ("id", "title", "column", "url")},
                         {"id": f"{REPO}#1", "title": "Add a login page", "column": "In review",
                          "url": ISSUE.format(1)})
        self.assertTrue(first["status"])
        self.assertNotIn("\n", first["status"])

    def test_tasks_filters_by_state_and_since(self):
        self.assertEqual([t["id"] for t in self.json("tasks", "--project", PROJECT, "--state", "backlog")["tasks"]],
                         [f"{REPO}#2"])
        self.event("task_picked", task=2)
        self.assertEqual([t["id"] for t in self.json("tasks", "--project", PROJECT, "--since", "2000-01-01")["tasks"]],
                         [f"{REPO}#2"])
        self.assertEqual(self.json("tasks", "--project", PROJECT, "--since", "2999-01-01")["tasks"], [])

    def test_task_gives_stage_pr_checks_review_merge_and_wait(self):
        self.event("task_picked")
        self.event("phase_changed", phase="review round 1")
        self.event("review_finished", run_id="r-1", round=1, head_sha="abc", findings=0, blockers=0, door="two-way",
                   criteria_met=True, wait_for_user=["Keep the old login?"], user_brief=None)
        self.event("decision", decision="merge_waits", reason="the user decides next")
        answer = self.json("task", f"{REPO}#1")
        self.assertEqual(answer["stage"], "review round 1")
        self.assertEqual(answer["column"], "In review")
        self.assertEqual(answer["pr"], {"number": 7, "state": "OPEN", "url": f"https://github.com/{REPO}/pull/7"})
        self.assertEqual(answer["checks"], [{"name": "tests", "result": "SUCCESS"}])
        self.assertEqual((answer["review"]["round"], answer["review"]["door"]), (1, "two-way"))
        self.assertEqual(answer["merge"], "waits")
        self.assertEqual([q["line"] for q in answer["question"]], ["Keep the old login?"])
        self.assertTrue(answer["waits"])  # the dashboard's words for what it waits on
        self.assertIsNone(answer["deploy"])

    def test_task_names_a_failed_deploy(self):
        self.event("phase_changed", phase="deploy")
        self.event("task_finished", outcome="deploy_failed")
        self.assertEqual(self.json("task", f"{REPO}#1")["deploy"], "failed")

    def test_an_unknown_task_is_refused(self):
        code, out, err = self.run_tool("task", "someone/else#1")
        self.assertEqual((code, out), (1, ""))
        self.assertIn("not a task of a registered project", err)

    def test_changes_start_today_and_give_the_next_cursor(self):
        self.event("task_picked")
        self.event("phase_changed", phase="implement")
        answer = self.json("changes")
        self.assertEqual([(c["type"], c["task"]) for c in answer["changes"]],
                         [("task_picked", f"{REPO}#1"), ("phase_changed", f"{REPO}#1")])
        self.assertIn("implement", answer["changes"][1]["line"])
        self.assertTrue(all(c["time"] for c in answer["changes"]))
        self.event("task_finished", outcome="merged")
        after = self.json("changes", "--cursor", answer["cursor"])
        self.assertEqual([c["type"] for c in after["changes"]], ["task_finished"])
        self.assertEqual(self.json("changes", "--cursor", after["cursor"])["changes"], [])

    def test_health_says_timers_dashboard_stop_and_week(self):
        self.store.write_current({"usage": {"session": 10, "week": 23}})
        answer = self.json("health")
        self.assertEqual(answer["timers"], self.timers)
        self.assertTrue(answer["dashboard"])
        self.assertFalse(answer["stopped"])
        self.assertEqual((answer["week"]["used"], answer["week"]["limit"]), (23, 50))
        self.store.request_stop()
        self.assertTrue(self.json("health")["stopped"])

    def test_what_didban_reads_each_item_with_id_and_line(self):
        self.store.write_request({"id": "q1", "text": "A dark\nmode", "project": PROJECT})
        self.event("task_sized", task=2, run_id="r-2", size="Small", files=1, door="two-way", criteria=2, slices=[])
        self.event("task_held", task=2, areas=["migrations/"], reason="it adds a table")
        self.event("review_finished", run_id="r-1", round=1, head_sha="abc", findings=0, blockers=0, door="two-way",
                   criteria_met=True, wait_for_user=["Which font?"], user_brief=None)
        self.assertEqual(self.json("requests")["items"], [{"id": "q1", "project": PROJECT, "line": "A dark mode"}])
        self.assertEqual(self.json("held")["items"],
                         [{"id": f"{REPO}#2", "line": "needs migrations/ (it adds a table)"}])
        self.assertEqual([i["id"] for i in self.json("debt")["items"]], [f"{REPO}#3"])
        self.assertEqual([i["line"] for i in self.json("questions")["items"]], ["Which font?"])
        self.assertEqual(self.json("splits")["items"], [])

    def test_brief_gives_each_line_with_its_section(self):
        (self.local / "brief").mkdir()
        (self.local / "brief" / f"{PROJECT}.md").write_text(
            f"# {PROJECT}\n\n## What it is\nThe public site.\n\n## Main parts\n- pages\n- styles\n\n"
            "## Rules and decisions\n\n## Incidents\n\n## Reports\n", encoding="utf-8")
        items = self.json("brief", PROJECT)["items"]
        self.assertEqual(items, [{"id": "what-1", "line": "The public site."}, {"id": "parts-1", "line": "pages"},
                                 {"id": "parts-2", "line": "styles"}])

    def test_every_tool_prints_text_without_json(self):
        for argv in (["projects"], ["tasks", "--project", PROJECT], ["task", f"{REPO}#1"], ["changes"], ["health"],
                     ["brief", PROJECT], ["requests"], ["splits"], ["held"], ["debt"], ["questions"]):
            code, out, err = self.run_tool(*argv)
            self.assertEqual(code, 0, (argv, err))
            self.assertTrue(out.strip(), argv)
            with self.assertRaises(ValueError, msg=argv):
                json.loads(out)

    def test_no_tool_reads_github_itself(self):
        self.event("task_picked", task=9)  # a task the copy does not hold
        for argv in (["projects"], ["tasks", "--project", PROJECT], ["task", f"{REPO}#1"], ["task", f"{REPO}#9"],
                     ["changes"], ["health"], ["brief", PROJECT], ["requests"], ["splits"], ["held"], ["debt"],
                     ["questions"]):
            self.run_tool(*argv)
            self.run_tool(*argv, "--json")
        self.assertEqual(self.remote.calls, self.read_before)


class PrivateTest(Base):
    """No output holds a token, a secret, a host, a path or another value of the private config."""

    PRIVATE = (TOKEN, HOST, USER, "/srv/private-backups", "kandu-work", "kandu-tmp", "~/notes",
               "projects/website/.env", "KANDU_TELEGRAM_BOT_TOKEN", "wrangler")

    def test_no_output_holds_a_private_value(self):
        leaky = f"{TOKEN} on {USER}@{HOST} in ~/kandu-work/website and /srv/private-backups"
        self.store.write_request({"id": "q1", "text": f"Deploy to {HOST}", "project": PROJECT})
        self.event("decision", decision="internal_error", reason=leaky)
        self.event("task_held", task=2, areas=["migrations/"], reason=leaky)
        self.event("review_finished", run_id="r-1", round=1, head_sha="abc", findings=0, blockers=0, door="two-way",
                   criteria_met=True, wait_for_user=[f"Use {TOKEN}?"], user_brief=None)
        self.store.record("backup_failed", reason=f"cannot write /srv/private-backups on {HOST}")
        (self.local / "brief").mkdir()
        (self.local / "brief" / f"{PROJECT}.md").write_text(
            f"# {PROJECT}\n\n## What it is\nRuns on {HOST} from ~/kandu-work/website.\n\n## Main parts\n\n"
            "## Rules and decisions\n\n## Incidents\n\n## Reports\n", encoding="utf-8")
        said = []
        for argv in (["projects"], ["tasks", "--project", PROJECT], ["task", f"{REPO}#1"], ["changes"], ["health"],
                     ["brief", PROJECT], ["requests"], ["splits"], ["held"], ["debt"], ["questions"]):
            for form in ([], ["--json"]):
                code, out, err = self.run_tool(*argv, *form)
                self.assertEqual(code, 0, (argv, err))
                said.append(out + err)
        everything = "\n".join(said)
        for value in self.PRIVATE:
            self.assertNotIn(value, everything)
        self.assertIn(command.REDACTED, everything)  # the leaky texts were there, and were hidden


if __name__ == "__main__":
    unittest.main()
