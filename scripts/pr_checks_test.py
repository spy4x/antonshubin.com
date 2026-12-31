"""Exercise the GitHub gate with the same Git and Gitleaks as the job."""

import contextlib
import hashlib
from pathlib import Path
import subprocess
import tempfile
import unittest

from pr_checks import mode, scan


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
    def test_clean_and_removed_violation(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.chdir(folder):
            def git(*args):
                subprocess.run(["git", *args], check=True, stdout=subprocess.DEVNULL)

            git("init", "-q")
            git("config", "user.name", "Test")
            git("config", "user.email", "test@example.com")
            path = Path("settings.txt")
            path.write_text("base")
            git("add", ".")
            git("commit", "-m", "base")
            path.write_text("clean")
            git("commit", "-am", "clean")
            scan("HEAD^..HEAD")
            path.write_text("ghp_" + hashlib.sha256(b"fixture").hexdigest()[:36] + "\n")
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
                ["python3", str(Path(__file__).with_name("pr_checks.py"))],
                cwd=folder, capture_output=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b"git", result.stderr)
            self.assertEqual(result.stdout, b"")

    def test_tool_failure_blocks(self):
        with self.assertRaises(subprocess.CalledProcessError):
            scan("missing-ref..HEAD")


if __name__ == "__main__":
    unittest.main()
