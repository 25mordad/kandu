"""Runs the whole test suite, several files at a time, each in a process of its own: `python tests/run.py`.

It fails when any file fails, when one runs no test, and when there is none. A file that passes is one count; the output
of one that fails is shown whole, so the names of its failing tests are where a reader of the log looks for them.
"""
import argparse
import os
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SLOWEST = 5  # files whose time is shown at the end


def files(folder):
    """The test files, those that open a browser first and then the largest: a long one started last would end alone."""
    found = [(path, path.read_text(encoding="utf-8")) for path in folder.glob("test_*.py")]
    return [path for path, text in sorted(found, key=lambda f: ("browser()" not in f[1], -len(f[1]), f[0].name))]


def run(path, root):
    """One file's (path, passed, tests run, seconds, output)."""
    start = time.monotonic()
    done = subprocess.run([sys.executable, "-m", "unittest", "discover", "-s", path.parent.name, "-p", path.name],
                          cwd=root, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace")
    ran = re.findall(r"^Ran (\d+) tests? in ", done.stdout, re.MULTILINE)
    count = int(ran[-1]) if ran else 0
    return path, done.returncode == 0 and count > 0, count, time.monotonic() - start, done.stdout


def main(argv=None, root=ROOT):
    parser = argparse.ArgumentParser(description="Runs Kandu's test files in parallel.")
    parser.add_argument("-j", "--jobs", type=int, default=max(1, (os.cpu_count() or 2) // 2),
                        help="how many files run at a time (default: half the cores)")
    args = parser.parse_args(argv)
    if args.jobs < 1:
        parser.error("--jobs must be 1 or more")
    start, results = time.monotonic(), []
    with ThreadPoolExecutor(args.jobs) as pool:
        for future in as_completed([pool.submit(run, path, root) for path in files(root / "tests")]):
            path, passed, count, seconds, output = future.result()
            results.append((seconds, path.name, passed, count))
            if not passed:
                print(f"=== {path.name} failed\n{output}", flush=True)
    failed = sorted(name for _, name, passed, _ in results if not passed)
    for seconds, name, *_ in sorted(results, reverse=True)[:SLOWEST]:
        print(f"{seconds:6.1f} s  {name}")
    print(f"Ran {sum(count for *_, count in results)} tests in {len(results)} files, {args.jobs} at a time, "
          f"in {time.monotonic() - start:.0f} s")
    print(f"FAILED: {', '.join(failed)}" if failed else "OK" if results else "FAILED: no test file")
    return 1 if failed or not results else 0


if __name__ == "__main__":
    sys.exit(main())
