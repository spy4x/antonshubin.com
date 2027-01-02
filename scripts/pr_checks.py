"""Select root checks for GitHub's PR merge commit."""

import os
import re
import subprocess
import tempfile

ORDINARY = re.compile(
    rb"README\.md|docs/[\w/-]+\.md|content/blog/[\w/-]+\.(?:md|json)"
    rb"|static/img/blog/[\w/-]+\.(?:webp|png|jpg)"
    rb"|routes/(?:tools/[\w-]+|about|index|how-i-work|infrastructure)\.tsx"
    rb"|lib/tools(?:\.test)?\.ts|test/(?:tools/)?[\w-]+\.test\.ts"
)
SENSITIVE = re.compile(
    rb"migrat|pay|billing|checkout|auth|sign[-_]?in|login|session|token|secret|password",
    re.I,
)


def mode(diff):
    """Read NUL-delimited status/path pairs, defaulting to full on ambiguity."""
    fields = diff.split(b"\0")
    if not diff or fields.pop() or len(fields) % 2:
        return "full"
    seed = fields[1].startswith(b"seed-site/")
    for i in range(0, len(fields), 2):
        status, path = fields[i:i + 2]
        if status not in (b"A", b"M") or not re.fullmatch(rb"[\w./\[\]-]+", path):
            return "full"
        if any(part in (b"", b".", b"..") for part in path.split(b"/")):
            return "full"
        if seed != path.startswith(b"seed-site/"):
            return "full"
        if not seed and (not ORDINARY.fullmatch(path) or SENSITIVE.search(path)):
            return "full"
    return "quick"


def scan(revisions):
    """Use built-in rules, ignoring PR-supplied configuration and suppressions."""
    with tempfile.TemporaryDirectory() as empty:
        result = subprocess.run(
            ["gitleaks", "git", "--redact", "--ignore-gitleaks-allow",
             "--no-banner", "--log-level", "error",
             "--gitleaks-ignore-path", empty,
             f"--log-opts=--diff-merges=first-parent {revisions}", "."],
            env={**os.environ, "GITLEAKS_CONFIG_TOML": "[extend]\nuseDefault = true"},
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
        )
        # Gitleaks can exit zero on git log errors. Never print the diagnostics.
        if result.returncode or result.stderr:
            raise subprocess.CalledProcessError(result.returncode or 1, result.args)


if __name__ == "__main__":
    diff = subprocess.check_output(
        ["git", "diff", "--name-status", "-z", "--no-renames", "HEAD^1", "HEAD"]
    )
    # Include every commit unique to the PR and the merge result.
    scan("HEAD^1..HEAD")
    # An hourly snapshot of `trunk` holds work no pull request tested.
    snapshot = os.environ.get("GITHUB_HEAD_REF", "").startswith("snapshot/")
    print("mode=" + ("full" if snapshot else mode(diff)))
