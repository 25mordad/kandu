"""The parallel test runner passes only when every file ran and passed, and names what failed."""
import contextlib
import io
import tempfile
import unittest
from pathlib import Path

from kandu import mainred
from tests import run

PASSES = "import unittest\nclass T(unittest.TestCase):\n    def test_a(self): pass\n    def test_b(self): pass\n"
FAILS = "import unittest\nclass T(unittest.TestCase):\n    def test_broken(self): self.fail('no')\n"


class RunTest(unittest.TestCase):
    def suite(self, **files):
        with tempfile.TemporaryDirectory() as root, contextlib.redirect_stdout(io.StringIO()) as said:
            (Path(root) / "tests").mkdir()
            for name, text in files.items():
                (Path(root) / "tests" / f"{name}.py").write_text(text, encoding="utf-8")
            code = run.main(["-j", "2"], Path(root))
        return code, said.getvalue()

    def test_every_file_passes_and_the_tests_are_counted(self):
        code, said = self.suite(test_one=PASSES, test_two=PASSES, helper="raise SystemExit(3)")
        self.assertEqual(code, 0, said)
        self.assertIn("Ran 4 tests in 2 files", said)
        self.assertTrue(said.endswith("OK\n"))

    def test_one_failing_file_fails_the_run_and_its_test_is_named(self):
        code, said = self.suite(test_one=PASSES, test_two=FAILS)
        self.assertEqual(code, 1)
        self.assertTrue(said.endswith("FAILED: test_two.py\n"))
        self.assertTrue(any("test_broken" in name for name in mainred.failing_tests(said)), said)

    def test_a_file_that_does_not_load_or_runs_nothing_and_an_empty_suite_fail(self):
        for files in ({"test_one": "import nothing_like_this"}, {"test_one": "x = 1"}, {"test_one": "raise SystemExit(0)"}, {}):
            with self.subTest(files):
                self.assertEqual(self.suite(**files)[0], 1)


if __name__ == "__main__":
    unittest.main()
