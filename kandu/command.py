"""The `kandu` command: Kandu's state for an outside system, one tool per subcommand (DESIGN §13).

    bin/kandu --help                 # the tools
    bin/kandu tasks --project NAME   # readable text
    bin/kandu tasks --project NAME --json

Each tool only reads, and holds no logic of its own: it calls what the dashboard or the existing command already
uses, and reads Kandu's copy of GitHub and its own records, never GitHub itself. Its answer is short: ids, states,
one line, links. No answer holds a token, a host, a path or another value of the private config: each one found is
written `<REDACTED>` before it is printed.
"""
import argparse
import json
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

from . import brief, bazras, dashboard, debt, privateterms, queen, questions, split, text, timer, waits
from .config import DEFAULT_LOCAL_DIR, ConfigError, load_config
from .github import GitHubError
from .mirror import MIRROR_DIR, Mirror
from .runner import DEFAULT_LOGS_DIR
from .state import StateStore

REDACTED = "<REDACTED>"
PAGE = dashboard.EVENT_PAGE  # events one `changes` call gives at most; its cursor reaches the rest
DASHBOARD_SECONDS = 3
ANY_ADDRESS = ("", "0.0.0.0", "::")
ONE_LINE_FIELDS = ("phase", "decision", "outcome", "size", "door", "round", "blockers", "role", "action")
TASK_ONLY_FIELDS = ("reason",)  # a task's reason is the merge gate's or the supervisor's words; elsewhere it may hold a path


class ToolError(Exception):
    pass


class NotInCopy:
    """Stands for GitHub behind the copy: the tools read the copy alone, so what it lacks is not read from GitHub."""

    def __getattr__(self, name):
        def refuse(*args, **kwargs):
            raise GitHubError("not in Kandu's copy of GitHub yet")
        return refuse


class Install:
    """What every tool reads: the config, the event log, the copy, and the dashboard's own functions over them."""

    def __init__(self, local_dir=DEFAULT_LOCAL_DIR, store=None, mirror_dir=MIRROR_DIR, logs_dir=DEFAULT_LOGS_DIR,
                 timers=None, dashboard_answers=None):
        self.local_dir = Path(local_dir)
        self.config = load_config(local_dir)
        self.store = store or StateStore()
        self.github = Mirror(NotInCopy(), mirror_dir, account=self.config.settings.github.account)
        self.api = dashboard.Api(self.config, self.store, self.github, logs_dir, local_dir=local_dir)
        self.timers = timers or timer.timers_on
        self.dashboard_answers = dashboard_answers or self._dashboard_answers

    def project(self, name):
        found = next((p for p in self.config.projects if p.name == name), None)
        if found is None:
            raise ToolError(f"no project {name!r} in the registry")
        return found

    def _dashboard_answers(self):
        settings = self.config.settings.dashboard
        address = "127.0.0.1" if settings.bind in ANY_ADDRESS else settings.bind
        try:
            with urllib.request.urlopen(f"http://{address}:{settings.port}{dashboard.API}/days",
                                        timeout=DASHBOARD_SECONDS) as answer:
                return answer.status == 200
        except (OSError, ValueError):
            return False

    def private_values(self):
        """Every value of the setup no answer may hold: tokens and secrets, hosts, users and paths."""
        settings, values = self.config.settings, privateterms._env_values(self.local_dir / ".env")
        paths = [settings.brain.work_dir, settings.brain.install_dir, settings.backup.destination,
                 *(source.path for source in settings.didban.knowledge),
                 *(m.run_tmp_dir for m in settings.machines if m.run_tmp_dir),
                 *(p.path for p in self.config.projects + self.config.archived),
                 *(p.secrets_from for p in self.config.projects + self.config.archived if p.secrets_from),
                 str(self.local_dir.resolve()), str(Path.home())]
        for path in paths:
            values += privateterms._path_terms(path)
        for machine in settings.machines:
            values += privateterms._reach_terms(machine.reach)
        return sorted({v for v in values if v and len(v) >= privateterms.MIN_LENGTH}, key=len, reverse=True)


def redacted(answer, values):
    """The answer with each private value written `<REDACTED>`, longest first, so a path goes before its folder."""
    if isinstance(answer, str):
        for value in values:
            answer = answer.replace(value, REDACTED)
        return answer
    if isinstance(answer, dict):
        return {key: redacted(item, values) for key, item in answer.items()}
    if isinstance(answer, list):
        return [redacted(item, values) for item in answer]
    return answer


def one_line(said):
    return " ".join(str(said or "").split())


# The dashboard's words for a task's status and what it waits on, in English.

def status_line(status):
    """One sentence for a task's status, as the dashboard's page words it."""
    if status is None:
        return "Nothing is recorded for it yet."
    words = text.words(text.ENGLISH, "page")
    detail = status.get("detail")
    sentence = words.get(f"status_{status.get('why') or status['state']}", words[f"status_{status['state']}"])
    if "{detail}" in sentence:
        sentence = sentence.replace("{detail}", detail or words["status_no_detail"])
    elif detail:
        sentence = f"{sentence} ({detail})"
    tries = status.get("tries")
    if tries:
        sentence += " " + words["status_tries"].replace("{this}", str(tries["this"])).replace("{of}", str(tries["of"]))
    return one_line(sentence)


def wait_lines(status):
    wait = (status or {}).get("wait")
    return [one_line(line) for line in waits.lines(wait, text.ENGLISH)] if wait else []


# The tools.

def projects(install, args):
    paused = install.api._paused()
    return {"projects": [{"name": p.name, "repos": list(p.repos),
                          "board": f"{p.board.owner}/{p.board.number}" if p.board else None,
                          "paused": p.name in paused}
                         for p in sorted(install.config.projects, key=lambda p: p.priority)]}


def _task_times(store):
    """When each task's last event was logged."""
    last = {}
    for day in store.days():
        for event in store.events(day):
            if event.get("task"):
                last[event["task"]] = event["ts"]
    return last


def _since(value):
    try:
        moment = datetime.fromisoformat(value)
    except ValueError:
        raise ToolError(f"--since {value!r} is not a date or time, such as 2026-12-14 or 2026-12-14T09:00") from None
    return moment if moment.tzinfo else moment.astimezone()


def tasks(install, args):
    project = install.project(args.project)
    if project.board is None:
        raise ToolError(f"{project.name} has no board")
    since = _since(args.since) if args.since else None
    marks = install.api._open_marks(dashboard.flower_marks(install.store))
    times = _task_times(install.store) if since else {}
    found = []
    for item in install.github.board_items(project.board):
        key = f"{item.repo}#{item.number}"
        if item.repo not in project.repos or (args.state and item.status.lower() != args.state.lower()):
            continue
        if since is not None:
            moments = [m for m in (times.get(key), item.closed_at) if m]
            if not any(datetime.fromisoformat(m.replace("Z", "+00:00")) >= since for m in moments):
                continue
        status = (marks.get(key) or {}).get("status")
        found.append({"id": key, "title": item.title, "column": item.status,
                      "status": status_line(status), "url": item.url})
    return {"project": project.name, "tasks": found}


def _last(store, kind, key):
    return store.last_event(kind, task=key)


def task(install, args):
    repo, _, number = args.id.partition("#")
    owner, _, name = repo.partition("/")
    try:
        install.api._split_task(owner, name, number)
    except dashboard.ApiError:
        raise ToolError(f"{args.id} is not a task of a registered project") from None
    key, store = f"{repo}#{number}", install.store
    card, _ = install.api._card(repo, int(number))
    mark = install.api._open_marks(dashboard.flower_marks(store)).get(key) or {}
    status = mark.get("status")
    phase = _last(store, "phase_changed", key)
    finished = _last(store, "task_finished", key)
    outcome = finished and finished["outcome"]
    try:
        reviews = install.api.reviews({}, owner, name, number)
    except GitHubError:
        reviews = {"pr": None, "rounds": []}
    pr, rounds = reviews["pr"], reviews["rounds"]
    checks = []
    if pr is not None:
        held = install.github.pr(repo, pr["number"])
        checks = [{"name": one_line(c.get("name") or c.get("context") or "a check"),
                   "result": c.get("conclusion") or c.get("state") or c.get("status") or "unknown"}
                  for c in held.get("statusCheckRollup") or []]
    review = rounds[-1] if rounds else None
    last_review = _last(store, "review_finished", key)
    deployed = _last(store, "deployed", key)
    asked = [q for q in questions.open_questions(store) if q["task"] == key]
    asked += [{"id": "queen", "question": q.get("question", "")}
              for q in (queen.last_report(store) or {}).get("questions", []) if q.get("task") == key]
    return {
        "id": key, "title": card.title if card else None, "column": card.status if card else None,
        "url": card.url if card else None,
        "stage": phase and phase["phase"],
        "status": status_line(status),
        "pr": pr and {"number": pr["number"], "state": pr["state"], "url": pr["url"]},
        "checks": checks,
        "review": (review or last_review) and {
            "round": (review or last_review)["round"],
            "verdict": review["recommendation"] if review else None,
            "blockers": last_review["blockers"] if last_review else None,
            "door": last_review["door"] if last_review else None},
        "merge": "merged" if (pr and pr["state"] == "MERGED") else mark.get("pr"),
        "deploy": "failed" if outcome == "deploy_failed" else "deployed" if deployed else None,
        "live_check": "failed" if outcome == "live_check_failed"
        else "passed" if outcome == "merged" and phase and phase["phase"] == "live check" else None,
        "question": [{"id": q["id"], "line": one_line(q["question"])} for q in asked],
        "waits": wait_lines(status),
    }


def _cursor(value, store):
    if value is None:
        return store.today(), 0
    day, _, count = value.partition(":")
    if not dashboard.DAY.fullmatch(day) or not count.isdigit():
        raise ToolError(f"--cursor {value!r} is not a cursor this command gave, such as 2026-12-14:12")
    return day, int(count)


def _event_line(event):
    fields = ONE_LINE_FIELDS + (TASK_ONLY_FIELDS if event.get("task") else ())
    said = [f"{name} {event[name]}" for name in fields if event.get(name) not in (None, "", [])]
    return one_line("; ".join([event["type"].replace("_", " "), *said]))


def changes(install, args):
    """The events after the cursor, oldest first, a page at most; the next cursor reaches the rest."""
    store = install.store
    day, count = _cursor(args.cursor, store)
    found, cursor = [], f"{day}:{count}"
    for each in [d for d in store.days() if d >= day]:
        events = store.events(each)
        start = count if each == day else 0
        taken = events[start:start + PAGE - len(found)]
        found += [{"type": e["type"], "task": e.get("task"), "project": e.get("project"), "time": e["ts"],
                   "line": _event_line(e)} for e in taken]
        cursor = f"{each}:{start + len(taken)}"
        if len(found) >= PAGE:
            break
    return {"changes": found, "cursor": cursor}


def health(install, args):
    store, limits = install.store, install.config.settings.claude.limits
    usage = store.read_current().get("usage") or {}
    pace = install.api._weekly_pace()
    return {"timers": install.timers(), "dashboard": install.dashboard_answers(),
            "stopped": store.stop_file.exists(), "stopping": store.stopping(),
            "week": {"used": usage.get("week"), "limit": limits.weekly_percent,
                     "today_allowed": pace["allowed"] if pace else None}}


def brief_(install, args):
    project = install.project(args.project)
    path = brief.path_for(project.name, install.local_dir)
    items = []
    if path.exists():
        section = None
        names = {heading: key for key, heading in brief.SECTIONS.items()}
        for line in path.read_text(encoding="utf-8").splitlines():
            heading = brief.HEADING.match(line)
            if heading:
                section, n = names.get(heading.group(1)), 0
            elif section and line.strip():
                n += 1
                items.append({"id": f"{section}-{n}", "line": one_line(line.lstrip("-* "))})
    for date, report in bazras.unread(project.name, install.local_dir):  # left unread: Didban's show marks them
        all_well, findings = bazras.summary(report)
        items.append({"id": f"bazras-{date}",
                      "line": "Bazras: all well" if all_well else f"Bazras: {findings} finding(s) not read yet"})
    return {"project": project.name, "brief": path.exists(), "items": items}


def requests(install, args):
    return {"items": [{"id": r["id"], "project": r.get("project"), "line": one_line(r["text"])}
                      for r in install.store.requests()]}


def splits(install, args):
    return {"items": [{"id": s["task"], "line": one_line(f"{s['title']} ({len(s['slices'])} slices)")}
                      for s in split.pending(install.store)]}


def held(install, args):
    return {"items": [{"id": h["task"], "line": one_line(f"needs {', '.join(h['areas'])} ({h['reason']})")}
                      for h in split.holds(install.store)]}


def debt_(install, args):
    return {"items": [{"id": f"{i.repo}#{i.number}", "line": one_line(i.title), "url": i.url}
                      for i in debt.parked(install.config, install.github)]}


def questions_(install, args):
    return {"items": [{"id": f"{q['task']} {q['id']}", "task": q["task"], "line": one_line(q["question"])}
                      for q in questions.open_questions(install.store)]}


TOOLS = {
    "projects": (projects, "each project with its repos, its board and whether it is paused"),
    "tasks": (tasks, "a project's tasks: id, title, column, a one-line status and link"),
    "task": (task, "one task: its stage, PR, checks, review, merge, deploy, live check, question and wait"),
    "changes": (changes, "the events after a cursor, and the next cursor; with none, from the start of today"),
    "health": (health, "the timers, the dashboard, whether Kandu is stopped, and the week's usage"),
    "brief": (brief_, "a project's brief, one item a line, and Bazras's reports not read yet"),
    "requests": (requests, "requests not yet tasks"),
    "splits": (splits, "split proposals that wait for the user"),
    "held": (held, "tasks held for a forbidden area"),
    "debt": (debt_, "tasks parked in Technical debt"),
    "questions": (questions_, "open questions reviews left for the user"),
}


# Readable text, for a person.

def _text(name, answer):
    if name == "projects":
        return [f"{p['name']}: {', '.join(p['repos'])}; board {p['board'] or 'none'}"
                + ("; paused" if p["paused"] else "") for p in answer["projects"]]
    if name == "tasks":
        return [f"{t['id']} [{t['column']}] {t['title']}: {t['status']} {t['url']}" for t in answer["tasks"]]
    if name == "changes":
        return [f"{c['time']} {c['task'] or c['project'] or '-'}: {c['line']}" for c in answer["changes"]] \
            + [f"cursor: {answer['cursor']}"]
    if name == "health":
        timers = ", ".join(f"{unit} {'on' if on else 'off'}" for unit, on in answer["timers"].items())
        week = answer["week"]
        return [f"timers: {timers}", f"dashboard: {'answers' if answer['dashboard'] else 'does not answer'}",
                f"stopped: {'yes' if answer['stopped'] else 'no'}",
                f"week: {'unknown' if week['used'] is None else str(week['used']) + '%'} used, limit {week['limit']}%"
                + (f", today allows {week['today_allowed']}%" if week["today_allowed"] is not None else "")]
    if name == "task":
        lines = [f"{answer['id']}: {answer['title'] or 'not on a board'}"]
        for field in ("column", "stage", "status", "merge", "deploy", "live_check", "url"):
            lines.append(f"{field}: {answer[field] if answer[field] is not None else 'none'}")
        pr = answer["pr"]
        lines.append(f"pr: #{pr['number']} {pr['state']} {pr['url']}" if pr else "pr: none")
        lines += [f"check {c['name']}: {c['result']}" for c in answer["checks"]]
        review = answer["review"]
        lines.append(f"review: round {review['round']}, {review['verdict'] or 'no verdict'}" if review else "review: none")
        lines += [f"question {q['id']}: {q['line']}" for q in answer["question"]]
        return lines + answer["waits"]
    items = answer["items"]
    if name == "brief" and not answer["brief"]:
        items = [{"id": "-", "line": f"No brief for {answer['project']} yet."}, *items]
    return [f"{i['id']}: {i['line']}" for i in items] or ["none"]


def parser():
    made = argparse.ArgumentParser(prog="kandu", description="Kandu's state, read only: one tool a subcommand.")
    made.add_argument("--local", default=DEFAULT_LOCAL_DIR, help=argparse.SUPPRESS)
    tools = made.add_subparsers(dest="tool", required=True, metavar="TOOL")
    for name, (_, said) in TOOLS.items():
        sub = tools.add_parser(name, help=said, description=said)
        sub.add_argument("--json", action="store_true", help="print JSON instead of text")
        if name == "tasks":
            sub.add_argument("--project", required=True)
            sub.add_argument("--state", help="only the tasks in this column, such as Ready or In review")
            sub.add_argument("--since", help="only the tasks with an event or closed since this time, ISO 8601")
        elif name == "task":
            sub.add_argument("id", help="OWNER/REPO#NUMBER")
        elif name == "changes":
            sub.add_argument("--cursor", help="the cursor the last call gave")
        elif name == "brief":
            sub.add_argument("project")
    return made


def run(argv, install_for=Install, out=sys.stdout, err=sys.stderr):
    args = parser().parse_args(argv)
    try:
        install = install_for(args.local)
    except ConfigError as e:
        print(f"kandu: {len(e.problems)} problem(s) in config; run: python -m kandu.config", file=err)
        return 1
    try:
        answer = redacted(TOOLS[args.tool][0](install, args), install.private_values())
    except ToolError as e:
        print(f"kandu: {e}", file=err)
        return 1
    except GitHubError as e:
        print(f"kandu: {redacted(str(e), install.private_values())}", file=err)
        return 1
    if args.json:
        print(json.dumps(answer, ensure_ascii=False), file=out)
    else:
        print("\n".join(_text(args.tool, answer)), file=out)
    return 0


def main():
    return run(sys.argv[1:])


if __name__ == "__main__":
    sys.exit(main())
