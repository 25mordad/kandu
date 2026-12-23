"""Reads Claude usage at no token cost (DESIGN §6).

Fails closed: if usage cannot be read, the caller must treat it as over the limit.
"""
import json
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

SESSION = re.compile(r"Current session:\s*(\d+)% used(.*)")
WEEK = re.compile(r"Current week \(all models\):\s*(\d+)% used(.*)")
# "resets Oct 30, 6:20pm", "resets 8pm" or "resets Oct 30, 8pm (Europe/Berlin)": a day is left out when it is the next.
RESETS = re.compile(r"resets\s+(?:([A-Z][a-z]{2})\s+(\d{1,2}),\s*)?(\d{1,2})(?::(\d{2}))?\s*([ap]m)(?:\s*\(([^)]+)\))?", re.I)
MONTHS = ("jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec")
TIMEOUT_SECONDS = 60
# `/usage` sometimes answers without its limit lines, only the part on what fills the usage. One such answer is no
# sign of a broken login, so it is read again, a little later, before Kandu stops for it.
ATTEMPTS, PAUSE_SECONDS = 3, 10
UNKNOWN_SHAPE = "usage text has an unknown shape"


class UsageError(Exception):
    pass


# The short names `claude --model` takes for the newest model of a family. Each new model moves its short name along
# with an update of Claude Code, so a role set to one never has to be changed by hand.
MODEL_FAMILIES = ("opus", "sonnet", "haiku", "fable")
DEFAULT_MODEL = "default"  # what a run without `--model` gets: the `model` in the user's own Claude settings, or Claude's
MODEL_NAMES_EVERY = 6 * 3600
MODEL_NAMES_TICK = 60


EFFORT = re.compile(r"(?:currently|effort level:) (low|medium|high|xhigh|max)\b", re.I)


def model_name(short, timeout=TIMEOUT_SECONDS):
    """The exact model `claude --model SHORT` runs on today and the effort it runs at by itself, each None when Claude
    Code does not say.

    `/effort status` is answered by Claude Code itself, so it costs no tokens; the address that leads nowhere makes
    sure that nothing reaches Claude."""
    command = ["claude", "-p", "--output-format", "stream-json", "--verbose", "--setting-sources", "user",
               "--settings", '{"disableAllHooks": true}', "--strict-mcp-config", "--tools", "",
               "--no-session-persistence", *([] if short == DEFAULT_MODEL else ["--model", short]), "/effort status"]
    env = {**os.environ, "ANTHROPIC_BASE_URL": "http://127.0.0.1:9", "CLAUDE_CODE_DISABLE_CLAUDE_MDS": "1"}
    model = effort = None
    try:
        with tempfile.TemporaryDirectory() as cwd:
            done = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, env=env, cwd=cwd,
                                  timeout=timeout)
    except (OSError, subprocess.TimeoutExpired):
        return None, None
    for line in done.stdout.splitlines():
        try:
            event = json.loads(line)
        except ValueError:
            continue
        if not isinstance(event, dict):
            continue
        if event.get("subtype") == "init":
            model = event.get("model") or None
        elif event.get("type") == "result":
            found = EFFORT.search(str(event.get("result")))
            effort = found.group(1).lower() if found else None
    return model, effort


class ModelNames:
    """Which exact model the default and each short name mean today, and the effort each runs at by itself, read in the
    background. A name not read yet, or one Claude Code does not know, is left out. `also` gives more names to read: the
    exact versions the config names."""

    def __init__(self, read=model_name, also=lambda: ()):
        self._read = read
        self._also = also
        self._names = {}
        self._efforts = {}
        self._stamp = None
        self._at = None

    def names(self):
        return dict(self._names)

    def efforts(self):
        return dict(self._efforts)

    @staticmethod
    def stamp():
        """Changes when Claude Code is updated or the user's Claude settings change: then every name is read again."""
        home = Path(os.environ.get("CLAUDE_CONFIG_DIR") or Path.home() / ".claude")
        found = []
        for path in (shutil.which("claude"), home / "settings.json"):
            try:
                real = Path(path or "").resolve()
                found.append((str(real), real.stat().st_mtime))
            except OSError:
                found.append(None)
        return found

    def refresh(self, clock=time.monotonic):
        """Reads the names again when something changed or they are old; a name that cannot be read keeps its last."""
        wanted = [DEFAULT_MODEL, *MODEL_FAMILIES, *sorted(set(self._also()) - set(MODEL_FAMILIES))]
        stamp = [self.stamp(), wanted]
        if stamp == self._stamp and self._at is not None and clock() - self._at < MODEL_NAMES_EVERY:
            return
        self._stamp, self._at = stamp, clock()
        for short in wanted:
            name, effort = self._read(short)
            if name:
                self._names = {**self._names, short: name}
            if effort:
                self._efforts = {**self._efforts, short: effort}

    def refresh_forever(self, every=MODEL_NAMES_TICK):
        def run():
            while True:
                self.refresh()
                time.sleep(every)
        threading.Thread(target=run, daemon=True).start()


@dataclass
class Usage:
    session: int
    week: int
    session_resets: str | None = None  # When Claude resets each limit, as an ISO time; None when `/usage` does not say.
    week_resets: str | None = None


def parse_resets(rest, now):
    """Takes what follows a line's percent; returns when that limit resets as an ISO time, or None.

    `/usage` names the time on this machine's clock unless it names a zone, and leaves out the year: the reset is the
    next time it comes, so a day already past by more than a day is next year's.
    """
    found = RESETS.search(rest)
    if found is None:
        return None
    month, day, hour, minute, half, zone = found.groups()
    try:
        here = now.astimezone(ZoneInfo(zone)) if zone else now
    except (ZoneInfoNotFoundError, ValueError):
        return None
    if month and month.lower() not in MONTHS:
        return None
    hour = int(hour) % 12 + (12 if half.lower() == "pm" else 0)
    try:
        at = here.replace(month=MONTHS.index(month.lower()) + 1 if month else here.month, day=int(day) if day else here.day,
                          hour=hour, minute=int(minute or 0), second=0, microsecond=0)
    except ValueError:
        return None
    if not month and at < here:
        at += timedelta(days=1)
    elif month and at < here - timedelta(days=1):
        at = at.replace(year=at.year + 1)
    return at.isoformat(timespec="seconds")


def parse_usage(text, now=None):
    """Takes the text of `/usage`; returns Usage, or raises UsageError.

    The weekly line must be there. Some plans have no 5-hour window, and then `/usage` shows no
    session line: that counts as 0%. A reset time it cannot read is None; the percents still count.
    """
    session, week = SESSION.search(text), WEEK.search(text)
    if week is None:
        raise UsageError(UNKNOWN_SHAPE)
    now = now or datetime.now().astimezone()
    return Usage(int(session.group(1)) if session else 0, int(week.group(1)),
                 parse_resets(session.group(2), now) if session else None, parse_resets(week.group(2), now))


def read_usage(attempts=ATTEMPTS, pause=PAUSE_SECONDS, sleep=time.sleep):
    """Reads `/usage`, up to `attempts` times with `pause` seconds between; raises the last UsageError.

    Only an answer without its limit lines is read again. A missing `claude`, a refused login or any other error is
    raised at once: none of them passes in a few seconds.
    """
    for attempt in range(1, attempts + 1):
        try:
            return _read_once()
        except UsageError as e:
            if str(e) != UNKNOWN_SHAPE or attempt == attempts:
                raise
            sleep(pause)


def _read_once():
    args = ["claude", "-p", "/usage", "--output-format", "json"]
    try:
        result = subprocess.run(args, capture_output=True, text=True, timeout=TIMEOUT_SECONDS)
    except (subprocess.TimeoutExpired, FileNotFoundError) as e:
        raise UsageError(f"could not run claude: {type(e).__name__}") from e
    if result.returncode != 0:
        raise UsageError(f"claude exited with {result.returncode}")
    try:
        return parse_usage(json.loads(result.stdout).get("result", ""))
    except (json.JSONDecodeError, AttributeError, TypeError) as e:
        raise UsageError("claude gave no JSON result") from e


DAYS = ("mon", "tue", "wed", "thu", "fri", "sat", "sun")


@dataclass
class Pace:
    day: int            # the day of Claude's week, 1 to 7
    allowed: int        # the weekly percent usage may reach until the next step
    next_step: str      # when the next day starts and `allowed` grows, as an ISO time


def week_start(limits, week_resets, now):
    """When this week of Claude's started: from `week_starts` when set, else 7 days before the weekly reset `/usage`
    named. None when neither is known."""
    if limits.week_starts:
        day, at = limits.week_starts.split()
        hour, minute = (int(x) for x in at.split(":"))
        start = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
        start -= timedelta(days=(now.weekday() - DAYS.index(day)) % 7)
        return start - timedelta(days=7) if start > now else start
    if not week_resets:
        return None
    try:
        start = datetime.fromisoformat(week_resets) - timedelta(days=7)
    except ValueError:
        return None
    while start > now:  # a reset already past, or one read long ago, still names the same weekday and hour
        start -= timedelta(days=7)
    while start + timedelta(days=7) <= now:
        start += timedelta(days=7)
    return start


def pace(limits, week_resets, now=None):
    """The weekly pace now, or None when it is off or the week's start is not known.

    Day n of the week allows n/7 of `weekly_percent`, so what a day leaves unused carries to the next ones."""
    if not limits.weekly_pace:
        return None
    now = now or datetime.now().astimezone()
    start = week_start(limits, week_resets, now)
    if start is None:
        return None
    day = min(7, int((now - start) / timedelta(days=1)) + 1)
    allowed, next_step = round(limits.weekly_percent * day / 7), start + timedelta(days=day)
    if limits.pace_today_percent is not None and limits.pace_today_until:
        try:
            until = datetime.fromisoformat(str(limits.pace_today_until))
        except ValueError:
            until = None
        if until is not None and now < until:  # the owner's own limit, set until this step ends
            allowed = limits.pace_today_percent
    return Pace(day, allowed, next_step.isoformat(timespec="seconds"))


def over_limit(usage, limits, now=None):
    """Returns why usage is over a limit, or None if it is under every one."""
    if usage.session >= limits.session_5h_percent:
        return f"5-hour usage at {usage.session}%, limit {limits.session_5h_percent}%"
    if usage.week >= limits.weekly_percent:
        return f"weekly usage at {usage.week}%, limit {limits.weekly_percent}%"
    today = pace(limits, usage.week_resets, now)
    if today is not None and usage.week >= today.allowed:
        return (f"weekly usage at {usage.week}%, day {today.day} of 7 allows {today.allowed}% "
                f"until {today.next_step}")
    return None
