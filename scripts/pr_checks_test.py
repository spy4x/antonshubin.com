"""Exercise the GitHub gate with the same Git and Gitleaks as the job."""

import contextlib
import hashlib
import os
from pathlib import Path
import subprocess
import tempfile
import textwrap
import unittest

from pr_checks import mode, scan

CHECKS = Path(__file__).resolve().with_name("pr_checks.py")
FINDING = "ghp_" + hashlib.sha256(b"fixture").hexdigest()[:36] + "\n"


class Browser(unittest.TestCase):
    def test_only_complete_quick_and_full_results_pass(self):
        # ci-workflows.test.ts checks this block against the parsed YAML.
        workflow = (CHECKS.parents[1] / ".github/workflows/browser.yml").read_text()
        script = textwrap.dedent(workflow.split("\n  browser:\n")[1].split("\n        run: |\n")[1])
        for selected, slow in (("quick", "skipped"), ("full", "success")):
            valid = [selected, "success", "success", slow, slow, slow]
            for i, expected in enumerate(valid):
                values = ("", "unknown", "quick", "full") if i == 0 else (
                    "", "failure", "cancelled", "skipped", "success",
                )
                for value in values:
                    results = " ".join(valid[:i] + [value] + valid[i + 1:])
                    with self.subTest(results=results):
                        result = subprocess.run(["bash", "-ec", script], env={"RESULTS": results})
                        self.assertEqual(result.returncode == 0, value == expected)


class Changes(unittest.TestCase):
    def test_ordinary(self):
        for path in (b"docs/a.md", b"routes/tools/new.tsx", b"test/tools/mig.test.ts",
                     b"content/blog/new.md", b"static/img/blog/new/cover.webp",
                     b"routes/index.tsx", b"lib/tools.ts"):
            self.assertEqual(mode(b"M\0README.md\0A\0" + path + b"\0"), "quick", path)

    def test_seed_alone(self):
        self.assertEqual(mode(b"M\0seed-site/auth/login.ts\0"), "quick")
        self.assertEqual(mode(b"A\0seed-site/a\0M\0README.md\0"), "full")

    def test_sensitive_and_unknown(self):
        for path in (b"db/migrations/1.sql", b"routes/pay.tsx", b"routes/sign-in.tsx",
                     b"routes/tools/Payment.tsx", b"docs/auth.md", b"lib/token.ts",
                     b"unknown", b".github/workflows/browser.yml", b"test/a.browser.test.ts",
                     b"routes/tools/login.tsx", b"routes/tools/sign-in.tsx", b"docs/migrate.md"):
            self.assertEqual(mode(b"M\0README.md\0A\0" + path + b"\0"), "full", path)

    def test_empty_malformed_delete_rename_and_unusual_names(self):
        for diff in (b"", b"A\0", b"M\0README.md", b"A\0\0", b"D\0README.md\0",
                     b"R100\0docs/a.md\0docs/b.md\0", b"A\0docs/a\nb.md\0",
                     b"M\0docs/\xff.md\0", b"M\0docs/../a.md\0"):
            self.assertEqual(mode(diff), "full", diff)

    def test_sensitive_tail_of_large_diff(self):
        self.assertEqual(mode(b"M\0README.md\0" * 100000 + b"D\0a\0"), "full")


class Scanner(unittest.TestCase):
    def test_merge_result_selects_checks_and_blocks_merge_only_findings(self):
        for branch, path, expected in (
            ("", "README.md", b"mode=quick\n"),
            ("docs/a", "README.md", b"mode=quick\n"),
            ("docs/snapshot/a", "README.md", b"mode=quick\n"),
            ("docs/a", "unknown", b"mode=full\n"),
            ("snapshot/a", "README.md", b"mode=full\n"),
            ("snapshot/a", "README.md", b""),
        ):
            with (self.subTest(branch=branch, expected=expected),
                  tempfile.TemporaryDirectory() as folder, contextlib.chdir(folder)):
                git("init", "-q")
                git("commit", "--allow-empty", "-m", "base")
                git("checkout", "-qb", "change")
                Path(path).write_text("clean")
                git("add", ".")
                git("commit", "-m", "change")
                git("checkout", "-q", "-")
                git("merge", "--no-ff", "--no-commit", "change")
                if not expected:
                    Path(path).write_text(FINDING)
                git("commit", "-am", "merge")
                result = subprocess.run(
                    ["python3", CHECKS], capture_output=True,
                    env={**os.environ, "GITHUB_HEAD_REF": branch},
                )
                self.assertEqual(result.stdout, expected)
                self.assertEqual(result.returncode == 0, bool(expected))
                self.assertNotIn(FINDING.strip().encode(), result.stderr)

    def test_clean_and_removed_violation(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.chdir(folder):
            git("init", "-q")
            path = Path("settings.txt")
            path.write_text("base")
            git("add", ".")
            git("commit", "-m", "base")
            path.write_text("clean")
            git("commit", "-am", "clean")
            scan("HEAD^..HEAD")
            path.write_text(FINDING)
            git("commit", "-am", "synthetic")
            path.write_text("clean")
            git("commit", "-am", "removed")
            with self.assertRaises(subprocess.CalledProcessError) as error:
                scan("HEAD~2..HEAD")
            self.assertIsNone(error.exception.stdout)
            self.assertIsNone(error.exception.stderr)

    def test_failed_diff_blocks(self):
        with tempfile.TemporaryDirectory() as folder:
            result = subprocess.run(
                ["python3", CHECKS],
                cwd=folder, capture_output=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b"git", result.stderr)
            self.assertEqual(result.stdout, b"")

    def test_tool_failure_blocks(self):
        with self.assertRaises(subprocess.CalledProcessError):
            scan("missing-ref..HEAD")


def git(*args):
    subprocess.run(["git", "-c", "user.name=Test", "-c", "user.email=test@example.com", *args],
                   check=True, capture_output=True)


if __name__ == "__main__":
    unittest.main()
