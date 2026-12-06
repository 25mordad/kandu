"""The words Kandu shows the user, one file per language in `kandu/languages/` (DESIGN §8.2).

A language is its file: `<code>.json`, with `language` (its name, its English name, direction, locales and the marks
it writes numbers with), `page` (Classic new's words), `values` and `patterns` (how the page says the English values
the API returns), `messages` (the notifications and the Telegram buttons) and `waits` (what a waiting task waits on).
The languages Kandu offers are the files present, so adding a language is adding a file. A key missing from a
language's file says the English text.
"""
import json
import logging
from pathlib import Path

log = logging.getLogger(__name__)

DIR = Path(__file__).with_name("languages")
ENGLISH = "en"
SECTIONS = ("language", "page", "messages", "waits")  # each falls back to English key by key
OWN = ("values", "patterns")  # a language's own: English needs none


def languages():
    """The codes of the languages present, English first. A file that is not a JSON object is left out, with a
    warning in the log, so that one bad file never stops the dashboard."""
    codes = sorted(path.stem for path in DIR.glob("*.json") if _readable(path))
    return sorted(codes, key=lambda code: code != ENGLISH)


def _readable(path):
    try:
        if isinstance(json.loads(path.read_text(encoding="utf-8")), dict):
            return True
        problem = "it is not a JSON object"
    except (OSError, UnicodeDecodeError, ValueError) as error:
        problem = str(error)
    log.warning("Kandu leaves out the language file %s: %s", path.name, problem)
    return False


def _read(code):
    return json.loads((DIR / f"{code}.json").read_text(encoding="utf-8"))


def load(code):
    """The language's whole file, with English for every key it lacks; English itself for a code with no file."""
    english = _read(ENGLISH)
    if code == ENGLISH or code not in languages():
        return english
    own = _read(code)
    merged = {section: english.get(section, {}) | own.get(section, {}) for section in SECTIONS}
    return merged | {section: own.get(section, english.get(section)) for section in OWN}


def words(code, section):
    """One section of the language's words, English where it has none."""
    return load(code)[section]


def english_name(code):
    """The language's name in English, as the agents' English prompts name it."""
    return words(code, "language")["english_name"]


def all_languages():
    """Every language present, whole, for the dashboard's page."""
    return {code: load(code) for code in languages()}
