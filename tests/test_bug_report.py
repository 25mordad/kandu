"""A bug in Kandu is reported on the public repo's Issues tab; `kandu.bug_report` prepares one and sends nothing (#226)."""
import io
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from kandu import bug_report

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = "acme-org/kandu"
TEMPLATE = ROOT / ".github" / "ISSUE_TEMPLATE" / "bug_report.md"
BODY = "The dashboard shows a blank page after an update.\nI ran the doctor; it found nothing.\n"


class Base(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.install = root / "install"
        self.install.mkdir()
        subprocess.run(["git", "init", "-q"], cwd=self.install, check=True)
        self.local = root / "local"
        self.local.mkdir()
        shutil.copy(ROOT / "config.example" / "kandu.example.yaml", self.local / "kandu.yaml")
        shutil.copy(ROOT / "config.example" / "projects.example.yaml", self.local / "projects.yaml")
        (self.local / "private-words.txt").write_text("# my words\nZebracorn\n", encoding="utf-8")

    def remote(self, url, name="upstream"):
        subprocess.run(["git", "remote", "add", name, url], cwd=self.install, check=True)

    def run_command(self, title, body):
        out = []
        with mock.patch("sys.stdin", io.StringIO(body)), \
                mock.patch("subprocess.run", wraps=subprocess.run) as run:
            code = bug_report.main(["--title", title], local_dir=self.local, install_dir=self.install,
                                   out=out.append)
        self.commands = [call.args[0] for call in run.call_args_list]
        return code, "\n".join(out)


class PrintsTest(Base):
    def test_it_prints_the_text_and_the_repo(self):
        self.remote(f"https://github.com/{PUBLIC}.git")
        code, out = self.run_command("Blank dashboard after update", BODY)
        self.assertEqual(0, code, out)
        self.assertIn(PUBLIC, out)
        self.assertIn(f"https://github.com/{PUBLIC}/issues/new", out)
        self.assertIn("Blank dashboard after update", out)
        self.assertIn("I ran the doctor; it found nothing.", out)
        self.assertIn("Nothing was sent", out)

    def test_an_ssh_remote_names_the_same_repo(self):
        self.remote(f"git@github.com:{PUBLIC}.git")
        code, out = self.run_command("Blank dashboard", BODY)
        self.assertEqual(0, code, out)
        self.assertIn(f"https://github.com/{PUBLIC}/issues/new", out)

    def test_it_never_calls_github_and_changes_nothing(self):
        self.remote(f"https://github.com/{PUBLIC}.git")
        before = sorted(p.name for p in self.local.iterdir())
        code, _ = self.run_command("Blank dashboard", BODY)
        self.assertEqual(0, code)
        self.assertFalse([c for c in self.commands if c and Path(str(c[0])).name in ("gh", "curl")], self.commands)
        self.assertFalse([c for c in self.commands if c[:1] == ["git"] and c[1:2] != ["remote"]], self.commands)
        self.assertEqual(before, sorted(p.name for p in self.local.iterdir()))

    def test_the_remote_named_in_the_config_is_used(self):
        path = self.local / "kandu.yaml"
        text = path.read_text(encoding="utf-8")
        self.assertIn("  remote: upstream", text)
        path.write_text(text.replace("  remote: upstream", "  remote: public", 1), encoding="utf-8")
        self.remote("https://github.com/other-org/other.git")
        self.remote(f"https://github.com/{PUBLIC}.git", name="public")
        code, out = self.run_command("Blank dashboard", BODY)
        self.assertEqual(0, code, out)
        self.assertIn(PUBLIC, out)
        self.assertNotIn("other-org", out)


class RefusesTest(Base):
    def test_a_private_word_in_the_body_names_its_line(self):
        self.remote(f"https://github.com/{PUBLIC}.git")
        code, out = self.run_command("Blank dashboard", "First line is fine.\nIt broke on zebracorn's box.\n")
        self.assertEqual(1, code)
        self.assertIn("body line 2", out)
        self.assertNotIn("body line 1", out)
        self.assertNotIn("issues/new", out)

    def test_a_private_word_in_the_title_names_the_title(self):
        self.remote(f"https://github.com/{PUBLIC}.git")
        code, out = self.run_command("Broken on ZEBRACORN", BODY)
        self.assertEqual(1, code)
        self.assertIn("title", out)
        self.assertNotIn("issues/new", out)

    def test_a_term_of_the_setup_is_private_too(self):
        (self.local / ".env").write_text("API_TOKEN=s3cr3t-moonbase-value\n", encoding="utf-8")
        self.remote(f"https://github.com/{PUBLIC}.git")
        code, out = self.run_command("Blank dashboard", "The log showed s3cr3t-moonbase-value.\n")
        self.assertEqual(1, code)
        self.assertIn("body line 1", out)

    def test_no_upstream_remote(self):
        code, out = self.run_command("Blank dashboard", BODY)
        self.assertEqual(1, code)
        self.assertIn("no git remote named 'upstream'", out)
        self.assertNotIn("issues/new", out)

    def test_a_remote_not_on_github(self):
        self.remote(f"https://gitlab.com/{PUBLIC}.git")
        code, out = self.run_command("Blank dashboard", BODY)
        self.assertEqual(1, code)
        self.assertIn("not on GitHub", out)
        self.assertNotIn("issues/new", out)

    def test_a_missing_config(self):
        self.remote(f"https://github.com/{PUBLIC}.git")
        shutil.rmtree(self.local)
        code, out = self.run_command("Blank dashboard", BODY)
        self.assertEqual(1, code)
        self.assertIn("refused: config problem:", out)
        self.assertIn("kandu.yaml", out)
        self.assertNotIn("issues/new", out)

    def test_an_empty_title_or_body(self):
        self.remote(f"https://github.com/{PUBLIC}.git")
        self.assertEqual(1, self.run_command("  ", BODY)[0])
        self.assertEqual(1, self.run_command("Blank dashboard", "\n  \n")[0])


class DocsTest(unittest.TestCase):
    def test_the_template_asks_for_what_a_worker_needs_and_says_it_is_public(self):
        text = TEMPLATE.read_text(encoding="utf-8")
        self.assertTrue(text.startswith("---\n"))
        for heading in ("## What happened", "## Cause", "## What was tried", "## Prompt"):
            self.assertIn(heading, text)
        self.assertIn("public", text.lower())

    def test_the_readme_says_where_a_bug_goes(self):
        text = (ROOT / "README.md").read_text(encoding="utf-8")
        self.assertIn("## Reporting a bug in Kandu", text)
        self.assertIn("https://github.com/25mordad/kandu/issues", text)
        self.assertIn("kandu.bug_report", text)


if __name__ == "__main__":
    unittest.main()
