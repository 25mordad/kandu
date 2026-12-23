"""Themes: a theme names Kandu's roles and things, and gives the colours, the logo, the icons and the overview picture;
Hive is the default, and the logic never changes with it (#172, ADR 0003)."""
import json
import os
import re
import shutil
import subprocess
import tempfile
import unittest
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from kandu import dashboard, text, theme
from kandu.config import ConfigError, load_config
from tests.test_dashboard import Base
from tests.test_looks import NODE, ROOT, Served, browser, chrome_profile
from tests.example_config import copy_kandu_yaml

SHIPPED = ROOT / "kandu" / "themes"
HIVE = SHIPPED / "hive"
LANGUAGES = ROOT / "kandu" / "languages"
KEY = re.compile(r"\{\{(\w+)\}\}")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def missing_words(folder):
    """The Hive theme's words the theme's folder lacks, as (language, key), for every language Kandu has a file for."""
    hive = set(read_json(HIVE / "vocabulary" / "en.json"))
    missing = set()
    for code in text.languages():
        path = folder / "vocabulary" / f"{code}.json"
        missing |= {(code, key) for key in hive - set(read_json(path) if path.is_file() else {})}
    return missing


def strings(value):
    if isinstance(value, dict):
        return [s for item in value.values() for s in strings(item)]
    if isinstance(value, list):
        return [s for item in value for s in strings(item)]
    return [value] if isinstance(value, str) else []


def own_theme(local, name="site", vocabulary=None, files=None, colors=None):
    """An install's own theme in its private config folder, `<local>/themes/<name>/`."""
    folder = local / "themes" / name
    (folder / "vocabulary").mkdir(parents=True)
    (folder / "theme.json").write_text(json.dumps({"names": {"en": "Site", "fa": "کارگاه"}, "colors": colors or {}}), encoding="utf-8")
    for code, words in (vocabulary or {}).items():
        (folder / "vocabulary" / f"{code}.json").write_text(json.dumps(words, ensure_ascii=False), encoding="utf-8")
    for filename, body in (files or {}).items():
        (folder / filename).write_text(body, encoding="utf-8")
    return folder


def choose(local, name):
    """Writes `dashboard.theme: name` in the install's kandu.yaml, with a new stamp so the dashboard reads it again."""
    path = local / "kandu.yaml"
    original = path.read_text(encoding="utf-8")
    changed = re.sub(r"(?m)^  theme: \S+", f"  theme: {name}", original)
    path.write_text(changed, encoding="utf-8")
    os.utime(path, ns=(path.stat().st_atime_ns, path.stat().st_mtime_ns + 10**9))


class ShippedThemesTest(unittest.TestCase):
    def test_the_hive_theme_is_a_folder_with_a_vocabulary_per_language_its_colours_logo_and_drawing(self):
        for name in ("theme.json", "overview.js", "overview.css", "logo.svg", "vocabulary/en.json", "vocabulary/fa.json"):
            self.assertTrue((HIVE / name).is_file(), name)
        colors = read_json(HIVE / "theme.json")["colors"]
        self.assertEqual(colors["light"]["bg"], "#f6f5f2")  # today's colours, unchanged
        self.assertEqual(colors["dark"]["bg"], "#131210")

    def test_hive_is_the_default_theme(self):
        self.assertEqual(theme.DEFAULT, "hive")
        with tempfile.TemporaryDirectory() as tmp:  # a kandu.yaml that names no theme
            local = Path(tmp)
            example = (ROOT / "config.example" / "kandu.example.yaml").read_text(encoding="utf-8")
            (local / "kandu.yaml").write_text(re.sub(r"(?m)^  theme: .*\n", "", example), encoding="utf-8")
            shutil.copy(ROOT / "config.example" / "projects.example.yaml", local / "projects.yaml")
            self.assertEqual(load_config(local).settings.dashboard.theme, "hive")
        self.assertEqual(list(theme.themes())[0], "hive")

    def test_every_shipped_theme_has_every_word_the_hive_theme_has_in_every_language(self):
        for folder in SHIPPED.iterdir():
            if (folder / "theme.json").is_file():
                self.assertEqual(missing_words(folder), set(), folder.name)

    def test_the_check_fails_for_a_theme_that_lacks_a_hive_word(self):
        with tempfile.TemporaryDirectory() as tmp:
            words = read_json(HIVE / "vocabulary" / "en.json")
            del words["meadow"]
            folder = own_theme(Path(tmp), vocabulary={"en": words, "fa": read_json(HIVE / "vocabulary" / "fa.json")})
            self.assertEqual(missing_words(folder), {("en", "meadow")})

    def test_every_word_a_language_file_names_by_its_key_is_a_hive_word(self):
        hive = set(read_json(HIVE / "vocabulary" / "en.json"))
        for path in LANGUAGES.glob("*.json"):
            used = {key.lower() for s in strings(read_json(path)) for key in KEY.findall(s)}
            self.assertTrue(used, path.name)
            self.assertEqual(used - hive, set(), path.name)

    def test_no_hive_word_is_left_in_a_language_file(self):
        brand = {code: read_json(LANGUAGES / f"{code}.json")["page"]["brand"] for code in ("en", "fa")}
        for code in ("en", "fa"):
            hive = read_json(HIVE / "vocabulary" / f"{code}.json")
            # Pronouns and Kandu's own name are not the theme's words; worker and inspector are plain words too.
            words = {word for key, word in hive.items() if not key.startswith("queen_") and key not in ("worker", "workers")
                     and word != brand[code]}
            for s in strings(read_json(LANGUAGES / f"{code}.json")):
                bare = KEY.sub("", s)
                for word in words:
                    self.assertIsNone(re.search(rf"(?<!\w){re.escape(word)}(?!\w)", bare, re.IGNORECASE), (code, word, s))

    def test_a_themes_script_keeps_no_text_of_its_own_and_names_only_words_the_language_files_have(self):
        """DESIGN §7, Languages: a new language needs one file and no code, a theme's own layout included."""
        page, used = read_json(LANGUAGES / "en.json")["page"], set()
        for path in SHIPPED.glob("*/*.js"):
            code = path.read_text(encoding="utf-8")
            self.assertIsNone(re.search(r"[\u0600-\u06ff]", code), path)
            self.assertNotRegex(code, r'\blang === "', path)
            used |= set(re.findall(r'"(lay_\w+)"', code))
        self.assertEqual({key for key in page if key.startswith("lay_")}, used)

    def test_with_hive_every_language_reads_with_no_key_left(self):
        for code, words in text.all_languages().items():
            self.assertEqual([s for s in strings(words) if KEY.search(s)], [], code)
        self.assertEqual(text.words("en", "page")["empty_meadow"], "The meadow is empty: no task is on a board yet.")
        self.assertEqual(text.words("en", "page")["bee_queen"], "Queen")
        self.assertEqual(text.words("fa", "page")["empty_meadow"], "مرغزار خالی است: هنوز تسکی روی هیچ بوردی نیست.")
        self.assertEqual(text.words("fa", "page")["hint_zanbourdar"].count("زنبوردار"), 1)

    def test_the_page_holds_no_drawing_of_its_own_and_draws_through_the_theme(self):
        page = dashboard.CLASSIC_NEW_PAGE.read_text(encoding="utf-8")
        for drawing in ("const FLOWERS", "function bee(", 'linearGradient id="sky"', "--hive:", "--honey:"):
            self.assertNotIn(drawing, page)
        for loaded in ('<script src="/theme/overview.js"></script>', 'href="/theme/overview.css"', 'href="/theme/logo.svg"'):
            self.assertIn(loaded, page)
        for call in ("OVERVIEW.task(", "OVERVIEW.plot(", "OVERVIEW.agent(", "OVERVIEW.ground(", "OVERVIEW.legend(", "OVERVIEW.home("):
            self.assertIn(call, page)


class VocabularyTest(unittest.TestCase):
    def setUp(self):
        self.local = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def test_a_word_the_theme_lacks_is_the_hive_word_in_that_language(self):
        own_theme(self.local, vocabulary={"en": {"queen": "foreman"}, "fa": {"queen": "سرکارگر"}})
        en, fa = theme.vocabulary("site", "en", self.local), theme.vocabulary("site", "fa", self.local)
        self.assertEqual((en["queen"], en["meadow"]), ("foreman", "meadow"))
        self.assertEqual((fa["queen"], fa["meadow"]), ("سرکارگر", "مرغزار"))

    def test_a_language_the_theme_has_no_file_for_takes_the_hive_words(self):
        own_theme(self.local, vocabulary={"en": {"queen": "foreman"}})
        self.assertEqual(theme.vocabulary("site", "fa", self.local)["queen"], "ملکه")

    def test_a_capital_key_writes_the_word_with_a_capital(self):
        words = {"queen": "foreman", "free_flight": "walk-through"}
        self.assertEqual(theme.resolve("{{Queen}} and the {{queen}}; a {{free_flight}}", words), "Foreman and the foreman; a walk-through")
        self.assertEqual(theme.resolve({"a": ["{{Free_flight}}"]}, words), {"a": ["Walk-through"]})

    def test_the_text_takes_the_themes_words_and_keeps_its_keys(self):
        own_theme(self.local, vocabulary={"en": {"queen": "foreman", "bees": "crews"}})
        page = text.words("en", "page", "site", self.local)
        self.assertEqual(page["bee_queen"], "Foreman")
        self.assertIn("crews", page["hint_stop"])
        self.assertEqual(set(page), set(text.words("en", "page")))

    def test_an_own_theme_with_a_shipped_name_or_a_bad_name_is_left_out(self):
        own_theme(self.local, name="hive", vocabulary={"en": {"queen": "foreman"}})
        own_theme(self.local, name="Bad_Name")
        self.assertEqual(list(theme.themes(self.local)), ["hive", "construction", "garden", "plain"])
        self.assertEqual(theme.vocabulary("hive", "en", self.local)["queen"], "queen")

    def test_a_theme_not_present_shows_hive(self):
        self.assertEqual(theme.chosen("gone", self.local), "hive")

    def test_an_own_theme_file_that_is_not_a_json_object_gives_hives_words_and_colours(self):
        folder = own_theme(self.local, vocabulary={"fa": {"queen": "سرکارگر"}})
        (folder / "vocabulary" / "en.json").write_text("{not json", encoding="utf-8")
        (folder / "vocabulary" / "fa.json").write_bytes(b'{"queen": "\xff"}')
        (folder / "theme.json").write_text(json.dumps([{"colors": {"light": {"honey": "#000000"}}}]), encoding="utf-8")
        with self.assertLogs("kandu", level="WARNING"):
            en, fa = theme.vocabulary("site", "en", self.local), theme.vocabulary("site", "fa", self.local)
        self.assertEqual((en["queen"], en["meadow"]), ("queen", "meadow"))
        self.assertEqual(fa["queen"], "ملکه")
        shown = theme.describe("site", self.local)
        self.assertEqual(shown["colors"]["light"]["honey"], "#f5b301")
        self.assertEqual(shown["names"]["en"], "Hive")


class ConfigTest(unittest.TestCase):
    def test_the_theme_must_be_a_folder_name(self):
        with tempfile.TemporaryDirectory() as tmp:
            local = Path(tmp)
            copy_kandu_yaml(local, local / "backups")
            shutil.copy(ROOT / "config.example" / "projects.example.yaml", local / "projects.yaml")
            choose(local, "../up")
            with self.assertRaises(ConfigError) as caught:
                load_config(local)
            self.assertIn("dashboard.theme", str(caught.exception))


class ThemeRouteTest(Base):
    def setUp(self):
        super().setUp()
        self.local = self.root / "local"

    def test_the_route_serves_hive_by_default_with_its_vocabulary_in_every_language(self):
        status, body = self.get("/api/v1/theme")
        self.assertEqual(status, 200)
        shown = body["theme"]
        self.assertEqual((shown["name"], shown["names"]["en"], shown["own"]), ("hive", "Hive", False))
        self.assertEqual(set(shown["vocabulary"]), {"en", "fa"})
        self.assertEqual((shown["vocabulary"]["en"]["queen"], shown["vocabulary"]["fa"]["queen"]), ("queen", "ملکه"))
        self.assertEqual(shown["colors"]["light"]["honey"], "#f5b301")
        self.assertEqual(shown["files"], {"overview": "/theme/overview.js", "style": "/theme/overview.css", "logo": "/theme/logo.svg",
                                          "page_style": "/theme/page.css", "page": "/theme/page.js", "heading": "/theme/heading.ttf"})
        self.assertEqual([each["name"] for each in body["themes"]], ["hive", "construction", "garden", "plain"])

    def test_an_installs_own_theme_gives_its_words_and_hive_for_those_it_lacks(self):
        own_theme(self.local, vocabulary={"en": {"queen": "foreman", "meadow": "site plan"}})
        choose(self.local, "site")
        shown = self.get("/api/v1/theme")[1]["theme"]
        self.assertEqual((shown["name"], shown["own"]), ("site", True))
        self.assertEqual((shown["vocabulary"]["en"]["queen"], shown["vocabulary"]["en"]["bees"]), ("foreman", "bees"))
        page = self.get("/api/v1/languages")[1]["languages"]["en"]["page"]
        self.assertEqual(page["empty_meadow"], "The site plan is empty: no task is on a board yet.")

    def test_fields_routes_and_events_keep_kandus_words_whatever_the_theme(self):
        self.store.write_current({"supervisor": "awake", "usage": {"session": 5, "week": 6}, "queen_run": "r-1"})
        before = self.get("/api/v1/state")[1]
        own_theme(self.local, vocabulary={"en": {"queen": "foreman", "workers": "crews", "bazras": "Inspector"}})
        choose(self.local, "site")
        after = self.get("/api/v1/state")[1]
        self.assertEqual(set(after), set(before))
        self.assertIn("queen_run", after)
        self.assertEqual(self.get("/api/v1/languages")[1]["languages"]["en"]["page"].keys(),
                         text.words("en", "page").keys())
        self.assertEqual(dashboard.dispatch(self.api, "GET", "/api/v1/foreman")[0], 404)

    def test_an_own_theme_with_bad_json_still_answers_with_hives_words_and_colours(self):
        folder = own_theme(self.local)
        (folder / "vocabulary" / "en.json").write_text("{not json", encoding="utf-8")
        (folder / "theme.json").write_text(json.dumps(["not", "an", "object"]), encoding="utf-8")
        choose(self.local, "site")
        status, body = self.get("/api/v1/theme")
        self.assertEqual(status, 200)
        shown = body["theme"]
        self.assertEqual(shown["name"], "site")
        self.assertEqual(shown["vocabulary"]["en"]["queen"], "queen")
        self.assertEqual(shown["colors"]["light"]["honey"], "#f5b301")

    def test_a_page_left_open_learns_that_its_files_changed(self):
        api = self.api
        before = api.page_stamp()
        self.assertEqual((api.page_stamp(), api.state({})["page"]), (before, before))
        choose(self.local, "garden")
        api.refresh_config()
        self.assertNotEqual(api.page_stamp(), before)

    def test_a_chosen_theme_that_is_not_present_serves_hive(self):
        choose(self.local, "gone")
        self.assertEqual(self.get("/api/v1/theme")[1]["theme"]["name"], "hive")


class ThemeFilesTest(Served):
    def fetch(self, path):
        with urllib.request.urlopen(self.base + path) as r:
            return r.headers["Content-Type"], r.read()

    def test_hive_serves_its_drawing_its_logo_and_its_colours_before_its_styles(self):
        self.assertEqual(self.fetch("/theme/overview.js"), ("text/javascript; charset=utf-8", (HIVE / "overview.js").read_bytes()))
        self.assertEqual(self.fetch("/theme/logo.svg"), ("image/svg+xml", (HIVE / "logo.svg").read_bytes()))
        kind, css = self.fetch("/theme/overview.css")
        css = css.decode("utf-8")
        self.assertEqual(kind, "text/css; charset=utf-8")
        self.assertIn("--bg:#f6f5f2", css.split("@media")[0])
        self.assertIn("--bg:#131210", css.split("@media")[1])
        self.assertTrue(css.endswith((HIVE / "overview.css").read_text(encoding="utf-8")))

    def test_an_installs_own_theme_serves_its_files_and_hives_for_those_it_lacks(self):
        local = self.root / "local"
        own_theme(local, files={"overview.js": "const OVERVIEW = {};"}, colors={"light": {"bg": "#ffffff"}})
        choose(local, "site")
        self.assertEqual(self.fetch("/theme/overview.js")[1], b"const OVERVIEW = {};")
        self.assertEqual(self.fetch("/theme/logo.svg")[1], (HIVE / "logo.svg").read_bytes())
        css = self.fetch("/theme/overview.css")[1].decode("utf-8")
        self.assertIn("--bg:#ffffff", css.split("@media")[0])
        self.assertIn("--honey:#f5b301", css.split("@media")[0])  # Hive's colour where the theme has none

    def test_a_colour_cannot_break_out_of_its_block(self):
        local = self.root / "local"
        own_theme(local, colors={"light": {"bg": "red; } body { display:none"}})
        choose(local, "site")
        self.assertNotIn("display:none", self.fetch("/theme/overview.css")[1].decode("utf-8"))

    def test_a_theme_without_a_layout_of_its_own_gets_empty_layout_files(self):
        for name in ("hive", "construction", "plain"):
            choose(self.root / "local", name)
            for path in ("/theme/page.css", "/theme/page.js", "/theme/heading.ttf"):
                self.assertEqual(self.fetch(path)[1], b"", (name, path))

    def test_a_dark_theme_opens_dark_whatever_the_browser_prefers(self):
        choose(self.root / "local", "garden")
        css = self.fetch("/theme/overview.css")[1].decode("utf-8")
        dark, light = css.split(':root[data-mode="light"]')[:2]
        colors = theme.describe("garden")["colors"]
        self.assertIn(f"--bg:{colors['dark']['bg']}", dark)
        self.assertIn(f"--bg:{colors['light']['bg']}", light.split("}")[0])
        self.assertNotIn("prefers-color-scheme", dark)
        self.assertEqual((theme.describe("garden")["scheme"], theme.describe("hive")["scheme"]), ("dark", "auto"))

    def test_garden_serves_its_layout_and_heading_font_and_loads_nothing_from_outside(self):
        choose(self.root / "local", "garden")
        for path, kind in (("page.css", "text/css; charset=utf-8"), ("page.js", "text/javascript; charset=utf-8"), ("heading.ttf", "font/ttf")):
            self.assertEqual(self.fetch("/theme/" + path), (kind, (SHIPPED / "garden" / path).read_bytes()), path)
        for path in ("page.css", "page.js", "overview.css", "overview.js"):
            body = (SHIPPED / "garden" / path).read_text(encoding="utf-8")
            self.assertIsNone(re.search(r"@import|url\(['\"]?https?:|(src|href)=['\"]https?:", body), path)

    def test_gardens_text_reads_on_every_ground_it_stands_on(self):
        def light(colour):
            red, green, blue = (v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in (int(colour[i:i + 2], 16) / 255 for i in (1, 3, 5)))
            return .2126 * red + .7152 * green + .0722 * blue
        grounds = ("bg", "surface", "sunken", "sunken2")
        pairs = [(ink, ground) for ink in ("ink", "muted") for ground in grounds] + [(ink, "surface") for ink in ("good", "warn", "bad", "pri2")] + [
            ("on-pri", "pri"), ("on-honey", "honey"), ("combink", "comb"), ("combink-old", "comb-old"), ("surface", "focus")]
        for mode, colours in theme.describe("garden")["colors"].items():
            for ink, ground in pairs:
                low, high = sorted((light(colours[ink]), light(colours[ground])))
                self.assertGreaterEqual((high + .05) / (low + .05), 4.5, (mode, ink, ground))

    def test_the_signs_from_other_icon_sets_carry_their_licences(self):
        for folder in (SHIPPED / "garden", ROOT / "docs" / "garden-design"):
            licence = (folder / "icons-LICENSE.txt").read_text(encoding="utf-8")
            for owner in ("Lucide Icons and Contributors", "Cole Bemis"):
                self.assertIn(owner, licence)

    @unittest.skipUnless(NODE, "needs node to build the page")
    def test_the_design_page_is_the_build_of_its_sources_and_loads_nothing_from_outside(self):
        kept = ROOT / "docs" / "garden-design"
        with tempfile.TemporaryDirectory() as folder:
            built = Path(folder) / "garden-design"
            shutil.copytree(kept, built)
            subprocess.run([NODE, str(built / "build.mjs")], check=True, capture_output=True, timeout=60)
            for name in ("index.html", "export/logo.svg", "export/colors.json"):
                self.assertEqual((built / name).read_bytes(), (kept / name).read_bytes(), name)
        page = (kept / "index.html").read_text(encoding="utf-8")
        self.assertIsNone(re.search(r"@import|url\(['\"]?https?:|(src|href)=['\"]https?:|timeZone", page))

    def test_no_other_file_of_the_folder_is_served(self):
        for path in ("/theme/theme.json", "/theme/vocabulary/en.json", "/theme/../theme.py"):
            with self.assertRaises(urllib.error.HTTPError, msg=path) as caught:
                self.fetch(path)
            caught.exception.close()
            self.assertEqual(caught.exception.code, 404, path)


# An install's own overview drawing: the whole interface, each part drawing a mark the test can find.
OWN_OVERVIEW = """const OVERVIEW = {
  swatch: column => "#123456",
  task: (item, index) => `<rect class="own-task" width="10" height="10"/>`,
  ground: (width, height) => `<rect class="own-ground" width="${width}" height="${height}" fill="#ddd"/>`,
  plot: (patch, title) => `<rect class="own-plot" x="${patch.x}" y="${patch.y}" width="${patch.width}" height="${patch.height}">${title}</rect>`,
  agent: (worker, spot, home, index) => `<circle class="own-agent" cx="${spot.x}" cy="${spot.y}" r="4"/>`,
  inspector: (looking, projects) => "",
  home: (asleep, deciding) => `<rect class="own-home" width="20" height="20"/>`,
  homeBox: "0 0 20 20",
  legend: over => `<div class="own-legend">${t("bee_queen")}</div>`,
  icons: {wake: '<svg class="own-wake" viewBox="0 0 1 1"></svg>'},
};"""


@unittest.skipUnless(NODE and browser(), "needs node and a Chromium to open the page")
class ThemeBrowserTest(Served):
    def drive(self, languages):
        with chrome_profile() as profile:
            done = subprocess.run([NODE, str(ROOT / "tests" / "drive_theme.js"), browser(), self.base, profile, json.dumps(languages)],
                                  capture_output=True, text=True, timeout=150)
        self.assertEqual(done.returncode, 0, done.stderr[-3000:])
        report = json.loads(done.stdout)
        self.assertEqual(report["errors"], [])
        return {case["asked"]: case["seen"] for case in report["results"]}

    def test_hive_draws_the_meadow_its_flowers_bees_and_hive_in_both_languages(self):
        seen = self.drive(["en", "fa"])
        for code in ("en", "fa"):
            self.assertIn('class="bloom"', seen[code]["scene"], code)  # a flower
            self.assertIn('class="soil', seen[code]["scene"], code)  # a project's patch
            self.assertIn(text.words(code, "page")["bee_queen"], seen[code]["legend"], code)
            self.assertEqual((seen[code]["bg"], seen[code]["icon"]), ("#f6f5f2", "/theme/logo.svg"), code)
        self.assertEqual(seen["fa"]["dir"], "rtl")

    def test_the_page_draws_whatever_an_installs_own_theme_gives(self):
        local = self.root / "local"
        own_theme(local, vocabulary={"en": {"queen": "foreman", "meadow": "site plan"}, "fa": {"queen": "سرکارگر"}},
                  files={"overview.js": OWN_OVERVIEW}, colors={"light": {"bg": "#fafafa"}, "dark": {"bg": "#fafafa"}})
        choose(local, "site")
        seen = self.drive(["en", "fa"])
        for code, queen in (("en", "Foreman"), ("fa", "سرکارگر")):
            scene = seen[code]["scene"]
            for mark in ("own-ground", "own-plot", "own-task", "own-agent"):
                self.assertIn(mark, scene, code)
            self.assertNotIn('class="bloom"', scene, code)
            self.assertIn(f'<div class="own-legend">{queen}</div>', seen[code]["legend"], code)
            self.assertIn("own-wake", seen[code]["wake"], code)
            self.assertEqual(seen[code]["bg"], "#fafafa", code)

    def test_garden_puts_every_page_in_a_side_rail_opens_dark_and_fits_every_width(self):
        choose(self.root / "local", "garden")
        asked = ["en/light/1280", "fa/light/1280", "en/light/1024", "en/light/800", "fa/light/390", "en/light/2400"]
        with ThreadPoolExecutor(2) as browsers:  # two browsers side by side: one through every width takes over a minute
            seen = {case: page for part in browsers.map(self.drive, (asked[::2], asked[1::2])) for case, page in part.items()}
        dark = theme.describe("garden")["colors"]["dark"]["bg"]
        for case in asked:
            page = seen[case]
            self.assertEqual((page["bg"], page["sideways"], page["sceneOut"]), (dark, 0, 0), case)
            self.assertIn('class="clickable flower', page["scene"], case)
            for heading, name in page["headings"]:
                self.assertEqual(heading, name, case)
            self.assertNotEqual(*[heading for heading, _ in page["headings"]], case)
            top, task, settings = (page["sheets"][name] for name in ("top", "task", "settings"))
            self.assertLess(top["height"], 90, case)  # one row, a session open or not
            self.assertEqual((top["past"], top["sessions"], task["past"], settings["past"]), (0, 1, 0, 0), case)
            self.assertEqual(top["ways"], {"opens": ["didban"], "closes": ["zanbourdar"]}, case)  # at every width
            self.assertEqual(top.get("asks"), [True, False, True] if case.endswith("/390") else None, case)
            self.assertEqual(page["sheets"]["portraits"], [True, True], case)  # the watchtower and the keeper, each a picture of its own
            self.assertTrue(task["title"] and task["now"] and task["flight"] and task["close"], (case, task))
            self.assertTrue(settings["kept"] and settings["flipped"] and settings["save"], (case, settings))
            self.assertLessEqual({"paused", "max_parallel_workers", "daily_token_limit", "auto_merge", "test", "name"}, set(settings["drafts"]), case)
            # The first page as it starts: the meadow, the hive, the open sessions and the legends, each as wide as the page.
            self.assertEqual(page["layout"]["start"], {"order": ["field", "comb", "flights", "legend"], "narrower": 0, "legends": True}, case)
            layout = page["layout"]  # no empty strip beside the pages, and each part, page and line follows the hand
            self.assertEqual((layout["fills"]["width"], layout["fills"]["mainEnds"], layout["part"], layout["page"], layout["left"]), (0, 0, True, True, 0), (case, layout))
            self.assertEqual(layout["seven"]["names"], 7, case)
            self.assertTrue(layout["title"], case)
            self.assertIn(layout["comb"], ([["#7", "0m ago", False], ["#8", "30h ago", True], ["#9", "3d ago", True]],
                                           [["#۷", "۰ د پیش", False], ["#۸", "۳۰ س پیش", True], ["#۹", "۳ روز پیش", True]]), case)
            self.assertIn(layout["bell"], [{"count": two, "question": True, "request": True, "project": "shop", "number": ["A", number]} for two, number in (("2", "#9"), ("۲", "#۹"))], case)
            self.assertEqual(layout["request"], {"cards": 2, "project": "shop", "text": "Wrap the gifts", "ask": "Which colour?", "way": ["didban", "shop"], "silent": 0}, case)
            self.assertEqual(layout["pulse"], ["queen-pulse", "none"], case)
            own = "rtl" if case.startswith("fa") else "ltr"
            self.assertEqual(layout["note"], {"hidden": False, "title": ["Sell gifts", "ltr"], "why": own, "signs": 2,
                                              "hint": ["ltr", "rtl"]}, case)
            self.assertEqual(layout["queen"], {"hints": True, "presses": 2, "whole": True, "first": "Nothing new.", "folded": True,
                                               "sent": ["supervisor.queen_daily_token_limit", "2500000"]}, case)
            if case.rpartition("/")[2] in ("1024", "2400"):  # every project is seen at once in a laptop's short window
                self.assertGreaterEqual(layout["seven"]["spare"], 0, (case, layout["seven"]))
            self.assertAlmostEqual(layout["line"], 400, delta=2, msg=case)
            use = page["use"]  # the search, the filters and the day picker draw this layout's own lists, never the page's
            self.assertEqual({name: use[name]["old"] for name in ("all", "found", "stopped", "both")}, dict.fromkeys(("all", "found", "stopped", "both"), 0), case)
            self.assertEqual((sorted(use["all"]["rows"]), use["found"]["rows"], use["stopped"]["rows"], use["both"]["rows"]), (sorted(use["board"]), ["3"], ["3"], []), case)
            self.assertGreaterEqual(len(use["board"]), 5, case)
            digits = {"11": "۱۱", "33": "۳۳"} if case.startswith("fa") else {"11": "11", "33": "33"}
            self.assertEqual((use["latest"], use["chosen"]), tuple({"days": [f"a/shop#{n}"], "tables": 0, "tokens": digits[n]} for n in ("33", "11")), case)
            self.assertEqual((use["bars"], use["unread"]), ([1, 0, 1], [False, True, False]), case)  # one unread day leaves the rest drawn
            self.assertEqual(use["reads"], ["03", "04", "04"], case)  # yesterday once more after it ended, then only today
            self.assertEqual(use["requests"], ["shop:", "Wrap the gifts"], case)
            self.assertEqual(page["frame"], {"refused": {"shown": True, "said": True, "past": 0, "gone": True}, "sent": ["55/80", "55/85"],
                                             "version": True, "setup": [], "wordless": []}, case)
            self.assertEqual(page["reopened"], {"rail": ["work", "meadow", "projects", "days", "sessions", "bazras", "activity"], "blocks": ["field", "legend", "comb", "flights"]}, case)
            self.assertEqual(len(page["words"]), 8, case)  # meadow, projects, tasks, usage, sessions, health, activity, settings
        self.assertEqual(seen["fa/light/1280"]["dir"], "rtl")


if __name__ == "__main__":
    unittest.main()
