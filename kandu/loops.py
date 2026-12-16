"""Loops among blockers (DESIGN §5): a task that waits, directly or through others, on itself waits for good.

Code refuses any blocker that would close one: the queen's `block_on`, a new task's `## Blocked by` and an approved
split all pass `refuse_loop`. One already among open tasks (`loops_among`) is named by the doctor, and each cycle asks
the user to drop one blocker of it (`offer`).
"""
from collections import deque

from .github import GitHubError, task_blockers


class LoopRefused(Exception):
    """Why a blocker may not be added: it would close a loop, or an issue on the way could not be read."""


def _pair(key):
    repo, _, number = key.partition("#")
    return repo, int(number)


def refuse_loop(github, head, blockers, target, tail=None):
    """Raises LoopRefused when one of `blockers`, which `head` would wait on, leads back to `target` by the blockers
    of open tasks: their `## Blocked by` and GitHub's "blocked by" relationships, across repos. The refusal names
    the loop as `head -> blocker -> ... -> tail`; `tail` is `target` unless given. A closed issue waits on nothing,
    so the chain stops there. An issue that cannot be read is refused too, naming it and the chain that led to it,
    rather than risk a loop. `target` None follows every chain only to read it: a task not made yet has no key."""
    wanted = target.lower() if target else None
    paths, todo = {}, deque()
    for key in blockers:
        if key.lower() not in paths:
            paths[key.lower()] = [key]
            todo.append(key)
    while todo:
        key = todo.popleft()
        path = paths[key.lower()]
        if key.lower() == wanted:
            raise LoopRefused(f"it would close a loop: {' -> '.join([head, *path[:-1], tail or target])}")
        try:
            if not github.issue_is_open(*_pair(key)):
                continue
            text = github.issue_text(*_pair(key))
        except GitHubError:
            raise LoopRefused(f"{key} could not be read, so it may close a loop: {' -> '.join([head, *path])}") \
                from None
        for repo, number in task_blockers(text["body"], key.partition("#")[0], text.get("blocked_by")):
            other = f"{repo}#{number}"
            if other.lower() not in paths:
                paths[other.lower()] = [*path, other]
                todo.append(other)


def loops_among(items):
    """Loops among the open board `items` (status not Done), as lists of their tasks' keys in the order they wait:
    `[a, b, a]` when `a` waits on `b` and `b` on `a`. Every task in a loop is in at least one loop named."""
    keys = {f"{i.repo}#{i.number}".lower(): f"{i.repo}#{i.number}" for i in items if i.status != "Done"}
    waits = {key.lower(): [f"{r}#{n}".lower() for r, n in task_blockers(i.body, i.repo, i.blocked_by)
                           if f"{r}#{n}".lower() in keys]
             for i in items if i.status != "Done" for key in [f"{i.repo}#{i.number}"]}
    found, seen = [], set()
    for start in keys:
        if start in seen:
            continue
        paths, todo = {start: [start]}, deque([start])
        while todo:
            key = todo.popleft()
            if start in waits[key]:
                loop = paths[key] + [start]
                found.append([keys[k] for k in loop])
                seen.update(loop)
                break
            for other in waits[key]:
                if other not in paths:
                    paths[other] = [*paths[key], other]
                    todo.append(other)
    return found


def offer(loop):
    """The (task, blocker) of a loop from `loops_among` that the user is asked to drop: what its oldest task, the one
    with the lowest number, waits on. An older task names a newer one less often than the other way round, so that
    blocker is the likeliest to be the mistake."""
    tasks = loop[:-1]
    at = min(range(len(tasks)), key=lambda i: (_pair(tasks[i])[1], tasks[i]))
    return loop[at], loop[at + 1]
