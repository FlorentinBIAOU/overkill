"""
Decide whether a change may skip human review: review is the default.

Rung N0. It reads what `git diff --raw --numstat -z --no-renames --no-relative
--ignore-submodules=none base...head` prints. A change may skip only when every
file is a text document (.md, .markdown, .rst, .adoc, .txt), matches a pattern
your team wrote, is a plain file (no symlink, submodule or executable bit), and
the lines added and removed stay under the limit. Size never lets a change
through, it only holds one back: one line in an access check goes to review.
Touching a test does not count as proof either.

A few names are kept for review whatever your patterns say, because these text
files steer a build, a robot or an assistant: CI folders, CODEOWNERS, CLAUDE.md,
AGENTS.md, requirements files, CMakeLists.txt, licence files. That list is not
complete. In a pattern, * stays inside one folder, ** crosses folders, and a
pattern without / matches the file name at any depth.

Only names, file types and line counts are read, never the text: a swapped
install command, account number or link in a listed document passes unseen, and
so does a document that your tests or your build execute. "nothing-checked"
means git printed nothing, which a failed command also does: skip on "can-skip"
only. Run this script and its patterns from the base branch, never from the
change under review. It approves and merges nothing.
"""
import re
import unicodedata

TEXT = (".md", ".markdown", ".rst", ".adoc", ".txt")
GUARDED_FOLDERS = {".github", ".gitlab", ".circleci", ".claude", ".cursor", "requirements"}
GUARDED_NAMES = re.compile(
    r"(codeowners|claude\.md|agents\.md|gemini\.md|skill\.md|copilot-instructions\.md"
    r"|.*requirements.*\.txt|constraints.*\.txt|cmakelists\.txt|robots\.txt|llms.*\.txt"
    r"|licen[cs]e.*)")
COUNTS = re.compile(r"(\d+|-)\t(\d+|-)\t(.+)", re.S)


def pattern_to_regex(pattern):
    pattern = unicodedata.normalize("NFC", pattern)
    anywhere = "/" not in pattern
    parts = re.split(r"(\*\*/|\*\*|\*|\?)", pattern.lstrip("/"))
    wild = {"**/": "(?:.*/)?", "**": ".*", "*": "[^/]*", "?": "[^/]"}
    body = "".join(wild.get(part, re.escape(part)) for part in parts)
    return re.compile(("(?:.*/)?" if anywhere else "") + body)


def read_diff(output):
    """(status, old mode, new mode, path, added, deleted) per file, or None."""
    if output and not output.endswith("\0"):
        return None
    records = iter(output.split("\0")[:-1])
    files, counts = [], {}
    for record in records:
        if record.startswith(":"):
            fields = record[1:].split(" ")
            path = next(records, "")
            if len(fields) != 5 or fields[4][:1] in ("R", "C") or not path:
                return None
            files.append((fields[4], fields[0], fields[1], path))
        else:
            found = COUNTS.fullmatch(record)
            if not found:
                return None
            counts[found[3]] = (found[1], found[2])
    if sorted(f[3] for f in files) != sorted(counts):
        return None
    return [f + counts[f[3]] for f in files]


def why_review(status, old_mode, new_mode, path, added, skippable):
    path = unicodedata.normalize("NFC", path)
    *folders, name = path.lower().split("/")
    if GUARDED_FOLDERS.intersection(folders) or GUARDED_NAMES.fullmatch(name):
        return "guarded-name"
    if status not in ("A", "M", "D"):
        return "unexpected-status"
    if not {old_mode, new_mode} <= {"000000", "100644"}:
        return "not-a-plain-file"
    if not name.endswith(TEXT):
        return "not-a-text-document"
    if not any(regex.fullmatch(path) for regex in skippable):
        return "not-in-the-skip-list"
    if added == "-":
        return "lines-not-counted"
    return None


def decide(diff_output, skip_patterns, max_lines=200):
    if isinstance(diff_output, bytes):
        diff_output = diff_output.decode("utf-8", "replace")
    files = read_diff(diff_output)
    if files is None:
        return {"decision": "review", "files": 0, "lines": 0,
                "reasons": [{"path": None, "reason": "input-not-understood"}]}
    skippable = [pattern_to_regex(p) for p in skip_patterns]
    reasons, lines = [], 0
    for status, old_mode, new_mode, path, added, deleted in files:
        lines += sum(int(n) for n in (added, deleted) if n != "-")
        reason = why_review(status, old_mode, new_mode, path, added, skippable)
        if reason:
            reasons.append({"path": path, "reason": reason})
    if lines > max_lines:
        reasons.append({"path": None, "reason": "over-the-line-limit"})
    decision = "review" if reasons else "can-skip" if files else "nothing-checked"
    return {"decision": decision, "files": len(files), "lines": lines, "reasons": reasons}
