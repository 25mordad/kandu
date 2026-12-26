"""Install-wide options changed from the settings tab: written to kandu.yaml with its comments kept, only after the
whole config passes its check, and never `permissions`, `brain.*` or a secret."""
import json
import re
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from urllib.parse import urlencode

from kandu.config import load_config
from kandu.dashboard import Api, dispatch
from kandu.github import GitHubError, reachable_owners
from kandu.state import StateStore
from kandu.usage import ModelNames
from tests.words import words
from tests.example_config import copy_kandu_yaml

ROOT = Path(__file__).resolve().parent.parent
TOKEN = "secret-token"
NODE = shutil.which("node")

# Each option the issue names, with a new value the config accepts, and where the loaded config shows it.
CHANGES = {
    "notify.language": ("fa", lambda s: s.notify.language),
    "notify.adapter": ("none", lambda s: s.notify.adapter),
    "notify.digest_at": ("08:30", lambda s: s.notify.digest_at),
    "github.account": ("acme-org", lambda s: s.github.account),
    "github.sync_every_minutes": ("15", lambda s: s.github.sync_every_minutes),
    "claude.models.worker": ("claude-opus-5-5", lambda s: s.claude.models.get("worker")),
    "claude.effort.worker": ("xhigh", lambda s: s.claude.effort.get("worker")),
    "claude.models.queen": ("claude-opus-5-5", lambda s: s.claude.models.get("queen")),
    "claude.login_warn_days": ("3", lambda s: s.claude.login_warn_days),
    "claude.limits.week_starts": ("fri 20:00", lambda s: s.claude.limits.week_starts),
    "supervisor.queen": ("false", lambda s: s.supervisor.queen),
    "supervisor.queen_max_retries": ("5", lambda s: s.supervisor.queen_max_retries),
    "supervisor.queen_daily_token_limit": ("3000000", lambda s: s.supervisor.queen_daily_token_limit),
    "supervisor.max_parallel_sizers": ("2", lambda s: s.supervisor.max_parallel_sizers),
    "supervisor.auto_merge": ("true", lambda s: s.supervisor.auto_merge),
    "supervisor.unreachable_alert_hours": ("6", lambda s: s.supervisor.unreachable_alert_hours),
    "bazras.at": ("07:30", lambda s: s.bazras.at),
    "watchdog.enabled": ("true", lambda s: s.watchdog.enabled),
    "watchdog.ping_url_env": ("KANDU_WATCHDOG_PING_URL", lambda s: s.watchdog.ping_url_env),
    "upstream.enabled": ("true", lambda s: s.upstream.enabled),
    "upstream.remote": ("public", lambda s: s.upstream.remote),
    "upstream.branch": ("stable", lambda s: s.upstream.branch),
    "upstream.every_hours": ("8", lambda s: s.upstream.every_hours),
    "dashboard.calendar": ("gregorian", lambda s: s.dashboard.calendar),
    "dashboard.bind": ("0.0.0.0", lambda s: s.dashboard.bind),
    "dashboard.port": ("8791", lambda s: s.dashboard.port),
    "agent_memory.enabled": ("true", lambda s: s.agent_memory.enabled),
    "agent_memory.high": ("1500M", lambda s: s.agent_memory.high),
    "agent_memory.max": ("2G", lambda s: s.agent_memory.max),
}
EXPECTED = {"15": 15, "3": 3, "5": 5, "3000000": 3000000, "2": 2, "6": 6, "8": 8, "8791": 8791, "true": True, "false": False}

# What the card's script needs from the rest of the page.
FILL_IN = "const fillIn = (key, values) => Object.entries(values).reduce((s, [k, v]) => s.replaceAll(`{${k}}`, v), t(key));\n"


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.local = self.root / "local"
        self.local.mkdir()
        copy_kandu_yaml(self.local, self.local / "backups")
        shutil.copy(ROOT / "config.example" / "projects.example.yaml", self.local / "projects.yaml")
        self.store = StateStore(self.root / "state")
        self.restarted = []
        self.api = Api(load_config(self.local), self.store, None, self.root / "logs", TOKEN, timer_on=lambda: True,
                       local_dir=self.local, restart=self.restarted.append,
                       owners=lambda: ["your-github-login", "acme-org", "other-org"],
                       watchdog_timer=lambda config: None)

    def file(self):
        return (self.local / "kandu.yaml").read_text(encoding="utf-8")

    def change(self, pairs, token=TOKEN):
        return dispatch(self.api, "POST", "/api/v1/settings", token, urlencode(pairs))

    def state(self):
        return dispatch(self.api, "GET", "/api/v1/state")[1]


class ModelNamesTest(Base):
    def test_the_state_says_which_model_each_choice_is_today(self):
        self.api.model_names = ModelNames(read=lambda short: {
            "default": ("claude-opus-5-6", "medium"), "sonnet": ("claude-sonnet-5-6", None)}.get(short, (None, None)))
        self.api.model_names.refresh()
        field = self.state()["install_settings"]["fields"]["claude.models.worker"]
        self.assertEqual((field["default"], field["names"], field["efforts"]),
                         ("claude-opus-5-6", {"sonnet": "claude-sonnet-5-6"}, {"": "medium"}))

    def test_an_effort_is_saved_refused_when_unknown_and_taken_out_when_empty(self):
        self.assertEqual(self.change([("claude.effort.reviewer", "high")])[0], 200)
        self.assertEqual(load_config(self.local).effort_for("reviewer"), "high")
        self.assertEqual(self.change([("claude.effort.reviewer", "huge")])[0], 400)
        self.assertEqual(self.change([("claude.effort.reviewer", "")])[0], 200)
        self.assertIsNone(load_config(self.local).effort_for("reviewer"))

    def test_a_short_name_is_saved_as_the_model(self):
        self.assertEqual(self.change([("claude.models.worker", "opus")])[0], 200)
        self.assertEqual(load_config(self.local).settings.claude.models["worker"], "opus")


class ChangeTest(Base):
    def test_each_option_is_written_with_the_comments_kept_and_shows_in_the_state(self):
        comments = [line.split("#", 1)[1] for line in self.file().splitlines() if "#" in line]
        for key, (value, read) in CHANGES.items():
            # The check turns the upstream check on only with a project that has a board, Kandu's own repo.
            pairs = [(key, value)] if key != "upstream.enabled" else [("upstream.project", "website"), (key, value)]
            status, body = self.change(pairs)
            self.assertEqual(status, 200, (key, body))
            settings = load_config(self.local).settings
            self.assertEqual(read(settings), EXPECTED.get(value, value), key)
            self.assertEqual(self.state()["install_settings"]["values"][key], EXPECTED.get(value, value), key)
        after = self.file()
        for comment in comments:
            self.assertIn(comment, after)

    def test_the_owners_are_written_as_a_list_and_the_comment_beside_them_stays(self):
        status, body = self.change([("github.owners", "your-github-login"), ("github.owners", "acme-org"),
                                    ("github.owners", "other-org")])
        self.assertEqual(status, 200, body)
        self.assertEqual(load_config(self.local).settings.github.owners, ["your-github-login", "acme-org", "other-org"])
        self.assertIn("  owners:                      # users / orgs Kandu may work in\n    - your-github-login\n"
                      "    - acme-org\n    - other-org\n  sync_every_minutes: 10", self.file())

    def test_an_empty_model_takes_the_line_out_so_the_role_runs_on_claudes_default(self):
        self.assertEqual(load_config(self.local).settings.claude.models.get("splitter"), "claude-sonnet-5-5")
        self.assertEqual(self.change([("claude.models.splitter", "")])[0], 200)
        models = load_config(self.local).settings.claude.models
        self.assertNotIn("splitter", models)
        self.assertEqual(models.get("live_check"), "claude-sonnet-5-5")
        self.assertNotIn("    splitter: claude-sonnet-5-5", self.file())

    def test_an_empty_digest_hour_turns_the_digest_off(self):
        self.assertEqual(self.change([("notify.digest_at", "08:30")])[0], 200)
        self.assertEqual(load_config(self.local).settings.notify.digest_at, "08:30")
        self.assertEqual(self.change([("notify.digest_at", "")])[0], 200)
        self.assertEqual(load_config(self.local).settings.notify.digest_at, "")

    def test_only_the_changed_line_differs(self):
        before = self.file().splitlines()
        self.assertEqual(self.change([("supervisor.max_parallel_sizers", "2")])[0], 200)
        after = self.file().splitlines()
        self.assertEqual(len(after), len(before))
        changed = [(a, b) for a, b in zip(before, after) if a != b]
        self.assertEqual(changed, [("  max_parallel_sizers: 4       # splitter runs at once; they only read, so every "
                                    "unsized task is sized in the same cycle",
                                    "  max_parallel_sizers: 2       # splitter runs at once; they only read, so every "
                                    "unsized task is sized in the same cycle")])

    def test_each_change_is_logged_with_the_option_and_its_new_value(self):
        self.change([("github.sync_every_minutes", "15")])
        event = self.store.last_event("setting_changed")
        self.assertEqual((event["setting"], event["old"], event["new"]), ("github.sync_every_minutes", 10, 15))

    def test_a_change_needs_the_token(self):
        before = self.file()
        self.assertEqual(self.change([("supervisor.auto_merge", "true")], token="")[0], 403)
        self.assertEqual(self.file(), before)


class RefusedTest(Base):
    def assert_refused(self, pairs, says):
        before = self.file()
        status, body = self.change(pairs)
        self.assertEqual(status, 400, pairs)
        self.assertIn(says, body["error"])
        self.assertEqual(self.file(), before)
        self.assertIsNone(self.store.last_event("setting_changed"))

    def test_a_value_the_check_refuses_leaves_the_file_as_it_was_and_says_why(self):
        self.assert_refused([("supervisor.auto_revert", "true")], "must be false")
        self.assert_refused([("dashboard.port", "99999")], "between 1 and 65535")
        self.assert_refused([("github.owners", "someone-else")], "is not in github.owners")
        self.assert_refused([("bazras.at", "7am")], "bazras.at")
        self.assert_refused([("notify.digest_at", "8am")], "notify.digest_at")
        self.assert_refused([("upstream.enabled", "true")], "upstream.project")
        self.assert_refused([("agent_memory.max", "lots")], "agent_memory.max")
        self.assert_refused([("agent_memory.high", "8G")], "not be more than agent_memory.max")

    def test_one_refused_value_writes_none_of_the_others(self):
        self.assert_refused([("supervisor.auto_merge", "true"), ("github.sync_every_minutes", "0")],
                            "github.sync_every_minutes")
        self.assertFalse(load_config(self.local).settings.supervisor.auto_merge)

    def test_permissions_install_paths_and_secrets_cannot_be_changed(self):
        for key, value in (("permissions.worker.allow", "Bash"), ("permissions", "{}"), ("brain.machine", "laptop"),
                           ("brain.install_dir", "/tmp/elsewhere"), ("notify.telegram.bot_token_env", "OTHER"),
                           ("notify.telegram.chat_id_env", "OTHER"), ("claude.auth", "api_key")):
            self.assert_refused([(key, value)], key)

    def test_the_state_carries_no_permission_path_or_secret(self):
        values = self.state()["install_settings"]["values"]
        self.assertFalse([key for key in values if key.split(".")[0] in ("permissions", "brain")])
        self.assertFalse([key for key in values if key.startswith("notify.telegram")])

    def test_a_block_written_on_one_line_is_left_for_a_hand_edit(self):
        text = self.file()
        start = text.index("claude:\n")
        end = text.index("\n", text.index("\n  models:", start) + 1)
        while text[end + 1:].startswith("    "):
            end = text.index("\n", end + 1)
        (self.local / "kandu.yaml").write_text(
            text[:start] + "claude: {models: {worker: claude-sonnet-5-5}}" + text[end:], encoding="utf-8")
        self.assert_refused([("claude.models.worker", "claude-opus-5-5")],
                            "claude: written on one line; change it in kandu.yaml by hand")

    def test_a_value_that_does_not_read_back_as_asked_leaves_the_file_as_it_was(self):
        # A key written twice: the line changed is the first, YAML reads the last, so the value asked for is not there.
        text = self.file().replace("  auto_merge: false", "  auto_merge: false\n  auto_merge: false", 1)
        (self.local / "kandu.yaml").write_text(text, encoding="utf-8")
        self.assert_refused([("supervisor.auto_merge", "true")],
                            "supervisor.auto_merge: could not be written; change it in kandu.yaml by hand")


class RestartTest(Base):
    def test_the_dashboards_port_says_it_needs_a_restart_and_the_restart_applies_it(self):
        self.assertIn("dashboard.port", self.state()["install_settings"]["restart"])
        self.assertIn("dashboard.bind", self.state()["install_settings"]["restart"])
        status, body = self.change([("dashboard.port", "8791")])
        self.assertEqual((status, body["restart"]), (200, ["dashboard.port"]))
        self.assertEqual(self.change([("supervisor.auto_merge", "true")])[1]["restart"], [])
        self.assertEqual(dispatch(self.api, "POST", "/api/v1/restart", TOKEN)[0], 200)
        self.assertEqual(self.restarted[-1].settings.dashboard.port, 8791)


class OwnersTest(Base):
    def test_the_owners_gh_can_reach_are_listed_with_those_chosen(self):
        status, body = dispatch(self.api, "POST", "/api/v1/github/owners", TOKEN)
        self.assertEqual(status, 200)
        self.assertEqual(body["reachable"], ["your-github-login", "acme-org", "other-org"])
        self.assertEqual(body["chosen"], ["your-github-login", "acme-org"])
        self.assertEqual(body["owners"], ["your-github-login", "acme-org", "other-org"])
        self.assertEqual(dispatch(self.api, "POST", "/api/v1/github/owners", "")[0], 403)

    def test_owners_answer_502_when_github_cannot_be_read(self):
        def fail():
            raise GitHubError("gh: could not connect")

        self.api.reachable_owners = fail
        self.assertEqual(dispatch(self.api, "POST", "/api/v1/github/owners", TOKEN),
                         (502, {"error": "GitHub could not be read"}))

    def test_gh_is_asked_for_the_login_and_its_organizations(self):
        asked = []

        def run(args):
            asked.append(args[:2])
            return "me\n" if args[1] == "user" else "org-one\norg-two\n"

        self.assertEqual(reachable_owners(run), ["me", "org-one", "org-two"])
        self.assertEqual(asked, [["api", "user"], ["api", "user/orgs"]])


class PageTest(unittest.TestCase):
    def setUp(self):
        self.page = (ROOT / "kandu" / "classic-new.html").read_text(encoding="utf-8")
        self.words = words()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        local = Path(tmp.name)
        copy_kandu_yaml(local, local / "backups")
        shutil.copy(ROOT / "config.example" / "projects.example.yaml", local / "projects.yaml")
        api = Api(load_config(local), StateStore(local / "state"), None, local / "logs", TOKEN, local_dir=local)
        self.install = dispatch(api, "GET", "/api/v1/state")[1]["install_settings"]

    def function(self, name):
        begin = self.page.index(f"function {name}(")
        return self.page[begin:self.page.index("\n}\n", begin) + 2]

    def test_each_option_is_in_a_group_with_a_label_and_a_hint_in_both_languages(self):
        groups = self.page.split("const INSTALL_GROUPS = ", 1)[1].split("];\n", 1)[0]
        for key in self.install["fields"]:
            self.assertEqual(groups.count(f'"{key}"'), 1, key)
            word = "ins_" + key.replace(".", "_")
            for lang in ("en", "fa"):
                self.assertTrue(self.words[lang].get(word), (lang, word))
                self.assertTrue(self.words[lang].get(word + "_hint"), (lang, word))
        for lang in ("en", "fa"):
            for word in ("ins_title", "ins_restart", "ins_saved", "ins_saved_restart", "ins_owners_find", "pace_wake_restart"):
                self.assertTrue(self.words[lang].get(word), (lang, word))

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_the_card_draws_each_option_and_says_which_need_a_restart(self):
        script = ("const lang = 'en', TEXT = " + json.dumps(self.words) + ";\nconst t = k => TEXT[lang][k] ?? k;\n" + FILL_IN
                  + "const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\"/g, '&quot;');\n"
                  "let insOwners = null, insAsking = false;\n"
                  + self.page.split("const INSTALL_GROUPS = ", 1)[1].split("];\n", 1)[0].join(["const INSTALL_GROUPS = ", "];\n"])
                  + "const insWord = key => \"ins_\" + key.replaceAll(\".\", \"_\");\n"
                  + self.function("modelTitle") + self.function("menuOption") + self.function("styledMenu") + self.function("modelField") + self.function("modelsNote")
                  + self.function("installField") + self.function("installHtml")
                  + f"console.log(installHtml({json.dumps(self.install)}));\n")
        done = subprocess.run([NODE, "-"], input=script, capture_output=True, text=True, timeout=30)
        self.assertEqual(done.returncode, 0, done.stderr)
        html = done.stdout
        for key in self.install["fields"]:
            if key != "github.owners":
                self.assertIn(f'data-install="{key}"', html)
        self.assertIn('data-install-owner="acme-org" checked', html)
        self.assertIn("data-install-owners", html)
        port = html.split('data-install="dashboard.bind"')[0].rsplit('<div class="set-field">', 1)[1]
        self.assertIn(self.words["en"]["ins_restart"], port)
        self.assertEqual(html.count(self.words["en"]["ins_restart"]), 2)
        self.assertNotRegex(html, re.compile(r"permissions|brain\.|bot_token"))

    def model_menu(self, value, default="claude-opus-5-6", names=None, effort=None):
        """The card with `value` as the worker's model: the worker's menu as it is drawn, and the note above the roles."""
        fields = {**self.install["fields"], "claude.models.worker": {
            "kind": "model", "choices": ["opus", "sonnet"], "default": default,
            "names": {"opus": "claude-opus-5-6", "sonnet": "claude-sonnet-5-6"} if names is None else names,
            "efforts": {"": "medium", "sonnet": "high"} if names is None else {}}}
        install = {**self.install, "fields": fields, "values": {**self.install["values"], "claude.models.worker": value,
                                                                   "claude.effort.worker": effort}}
        script = ("const lang = 'en', TEXT = " + json.dumps(self.words) + ";\nconst t = k => TEXT[lang][k] ?? k;\n" + FILL_IN
                  + "const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\"/g, '&quot;');\n"
                  "let insOwners = null, insAsking = false;\n"
                  "const insWord = key => 'ins_' + key.replaceAll('.', '_');\n"
                  + self.function("modelTitle") + self.function("menuOption") + self.function("styledMenu") + self.function("modelField") + self.function("modelsNote")
                  + self.function("installField")
                  + f"const ins = {json.dumps(install)}, key = 'claude.models.worker';\n"
                  "console.log(JSON.stringify([installField(key, ins), modelsNote(ins.fields[key])]));\n")
        done = subprocess.run([NODE, "-"], input=script, capture_output=True, text=True, timeout=30)
        self.assertEqual(done.returncode, 0, done.stderr)
        menu, note = json.loads(done.stdout)
        menu, efforts = menu.split("</select>")[:2]
        self.efforts = self.options(efforts)
        return menu, self.options(menu), note

    @staticmethod
    def options(menu):
        return [(chosen != "", re.sub(r"<[^>]+>", "", text)) for chosen, text in
                re.findall(r'<option value="[^"]*"( selected)?>(.*?)</option>', menu)]

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_the_effort_is_chosen_beside_the_model_and_its_default_is_the_models_own(self):
        note = self.model_menu(None)[2]
        self.assertEqual(self.efforts, [(True, "Default · Medium"), (False, "Low"), (False, "Medium"), (False, "High"),
                                        (False, "Extra high"), (False, "Max")])
        self.assertIn("The default is Opus 5.6 at effort Medium", note)
        self.model_menu("sonnet", effort="max")
        self.assertEqual((self.efforts[0], self.efforts[-1]), ((False, "Default · High"), (True, "Max")))

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_a_model_is_chosen_from_a_menu_that_says_what_the_default_is(self):
        menu, options, note = self.model_menu(None)
        self.assertEqual(options, [(True, "Default · Opus 5.6"), (False, "Opus · 5.6"), (False, "Sonnet · 5.6")])
        self.assertNotIn("<input", menu)
        self.assertIn("The default is Opus 5.6", note)
        menu, options, _ = self.model_menu("sonnet")
        self.assertEqual([text for chosen, text in options if chosen], ["Sonnet · 5.6"])
        self.assertIn('<option value="sonnet" selected>', menu)

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_an_exact_version_in_the_file_stays_chosen_as_a_fixed_one(self):
        self.assertEqual(self.model_menu("claude-opus-4-8")[1][-1], (True, "Opus 4.8 · fixed"))
        self.assertEqual(self.model_menu("my-model[1m]")[1][-1], (True, "my-model[1m] · fixed"))

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_the_menu_works_before_claude_code_named_any_model(self):
        _, options, note = self.model_menu(None, default=None, names={})
        self.assertEqual(options, [(True, "Default"), (False, "Opus"), (False, "Sonnet")])
        self.assertNotIn("{model}", note)

    def test_the_menu_offers_what_claude_code_named_and_nothing_when_it_named_none(self):
        field = self.install["fields"]["claude.models.queen"]
        self.assertEqual((field["choices"], field["default"], field["names"]), (["opus", "sonnet", "haiku", "fable"], None, {}))

    def run_merge_switch(self, lang, steps):
        """Runs the card's script in node with the network replaced: each step is "on", "off", "yes" or "no". Prints
        what was sent to POST /settings and the card as drawn after the steps, as JSON."""
        script = ("const TEXT = " + json.dumps(self.words) + ";\nlet lang = " + json.dumps(lang) + ";\n"
                  "const t = k => TEXT[lang][k] ?? k;\n" + FILL_IN
                  + "const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\"/g, '&quot;');\n"
                  "let insOwners = null, insAsking = false;\n"
                  "const sent = [], ins = " + json.dumps(self.install) + ";\n"
                  "let lastState = {install_settings: ins}, html = '';\n"
                  "function renderSettings(s) { html = installHtml(s.install_settings); }\n"
                  "function changeInstall(control, key, values) { sent.push([key, values]); renderSettings(lastState); }\n"
                  "const document = {querySelectorAll: () => []};\n"
                  + self.page.split("const INSTALL_GROUPS = ", 1)[1].split("];\n", 1)[0].join(["const INSTALL_GROUPS = ", "];\n"])
                  + "const insWord = key => \"ins_\" + key.replaceAll(\".\", \"_\");\n"
                  + self.function("modelTitle") + self.function("menuOption") + self.function("styledMenu") + self.function("modelField") + self.function("modelsNote")
                  + self.function("installField") + self.function("installHtml")
                  + self.function("installMergeAnswer") + self.function("installChanged")
                  + "const box = checked => ({dataset: {install: 'supervisor.auto_merge'}, type: 'checkbox', checked});\n"
                  + "renderSettings(lastState);\n"
                  + "for (const step of " + json.dumps(steps) + ") {\n"
                  "  if (step === 'on' || step === 'off') installChanged(box(step === 'on'));\n"
                  "  else installMergeAnswer({}, step === 'yes');\n}\n"
                  "console.log(JSON.stringify({sent, html}));\n")
        done = subprocess.run([NODE, "-"], input=script, capture_output=True, text=True, timeout=30)
        self.assertEqual(done.returncode, 0, done.stderr)
        return json.loads(done.stdout)

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_turning_merge_by_itself_on_asks_first_and_sends_only_on_yes(self):
        for lang in ("en", "fa"):
            asked = self.run_merge_switch(lang, ["on"])
            self.assertEqual(asked["sent"], [])
            self.assertIn(esc_text(self.words[lang]["ins_merge_ask"]), asked["html"])
            self.assertIn("data-install-merge-yes", asked["html"])
            self.assertIn(self.words[lang]["set_merge_yes"], asked["html"])
            self.assertIn(self.words[lang]["set_merge_no"], asked["html"])
            confirmed = self.run_merge_switch(lang, ["on", "yes"])
            self.assertEqual(confirmed["sent"], [["supervisor.auto_merge", ["true"]]])
            self.assertNotIn("data-install-merge-yes", confirmed["html"])

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_cancelling_merge_by_itself_sends_nothing(self):
        cancelled = self.run_merge_switch("en", ["on", "no"])
        self.assertEqual(cancelled["sent"], [])
        self.assertNotIn("data-install-merge-yes", cancelled["html"])
        self.assertNotIn('data-install="supervisor.auto_merge" checked', cancelled["html"])

    @unittest.skipUnless(NODE, "needs node to run the page's script")
    def test_turning_merge_by_itself_off_asks_nothing(self):
        off = self.run_merge_switch("en", ["off"])
        self.assertEqual(off["sent"], [["supervisor.auto_merge", ["false"]]])
        self.assertNotIn("data-install-merge-yes", off["html"])


def esc_text(text):
    return text.replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;")


if __name__ == "__main__":
    unittest.main()
