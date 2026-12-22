"""
Find credentials left in source code: published formats, then variable names,
over every commit.

Rung N0. Deterministic, standard library only, nothing leaves the machine.

Two rules. A key whose issuer gave it a recognisable shape (AWS, GitHub,
Stripe live, Slack, Google, a PEM private key, a password inside a URL) is found
wherever it is. A value with no such shape is found only when the name in front
of it says what it is: password, pass, secret, token, API key, Bearer. There is no
entropy threshold: a password chosen by a person is less random than many
harmless strings. That second rule reads one line at a time, in .env, YAML,
docker-compose, Dockerfile, shell and source code.

It does not report a value shorter than six characters, one holding a space or a
quote, one that calls a variable ("${...}"), an unquoted one with a bracket or no
digit in it, or a call argument with no digit. Nor does it see a name that goes on after the word (DB_PASSWORD_PROD), a value
separated from its name by a space only ("--password value", "ENV NAME value"),
glued to a short option ("mysql -pvalue"), set between XML tags, or held in a
field of its own (Kubernetes: "name: DB_PASSWORD", then "value: ...").

Deleting a key in a new commit does not remove it from the repository, so
`scan_history` reads the output of HISTORY_COMMAND, not the files of today.
Commit messages are not read. Decode that output with errors="replace", so one
old Latin-1 file does not stop the scan; past MAX_CHARS it raises, and you scan
by commit range. A dedicated tool (Gitleaks,
detect-secrets) knows far more formats than this: what is here is the
mechanism, in a size you can read and adjust.

An empty result means these rules saw nothing, not that there is nothing. A key
that was pushed is to be revoked: removing the line is not enough.
"""

import re

HISTORY_COMMAND = (
    "git -c core.quotePath=false log -p -m --all --no-color --no-ext-diff "
    "--no-textconv --text --src-prefix=a/ --dst-prefix=b/"
)
MAX_CHARS = 20_000_000

FORMATS = [(rule, re.compile(pattern)) for rule, pattern in (
    ("aws-access-key-id", r"(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}(?![A-Z0-9])"),
    ("github-token", r"gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,}"),
    ("stripe-live-key", r"[sr]k_live_[A-Za-z0-9]{24,}"),
    ("slack-token", r"xox[baprs]-[A-Za-z0-9-]{10,}"),
    ("google-api-key", r"AIza[A-Za-z0-9_-]{35}"),
    ("private-key", r"-----BEGIN [A-Z ]{0,30}PRIVATE KEY-----"),
    ("password-in-url", r"""://[^/\s:@'"]{0,80}:([^/\s@'"]{3,200})@"""),
)]

NAME = r"(?:password|passwd|pwd|(?<![a-z])pass|secret|token|api[_-]?key|access[_-]?key|mot_?de_?passe|mdp)(?:[_-]?key)?"
QUOTE, STOP, BRACKETS = "[\"'`]", r"\s\"'`", r"(){}\[\]"


def _with_digit(stop):
    # Without a quoted name = "value" to rely on, a digit is what sets a password apart from a variable name.
    return rf"(?=[^{stop}0-9]{{0,200}}[0-9])([^{stop}]{{6,200}})"


NAMED = [re.compile(pattern, re.IGNORECASE) for pattern in (
    # A quoted value: password = "…", "api_key": "…", 'secret' => '…'
    NAME + rf"{QUOTE}?\]?\s*(?::\s*[A-Za-z]{{1,20}}\s*=|=>|:=|={{1,3}}|:)\s*{QUOTE}([^{STOP}]{{6,200}}){QUOTE}",
    # The first two arguments of a call: define('DB_PASSWORD', '…')
    rf"\(\s*{QUOTE}[A-Za-z0-9_.-]{{0,60}}?{NAME}{QUOTE}\s*,\s*{QUOTE}{_with_digit(STOP)}{QUOTE}",
    # A whole line, name = value or name: value, with an optional comment after it.
    rf"^\s*(?:-\s+|export\s+)?[A-Za-z0-9_.-]{{0,60}}?{NAME}\s*[:=]\s*{_with_digit(STOP + BRACKETS)}(?:\s*$|\s+(?:#|//))",
    # NAME=value anywhere: Dockerfile, command line, connection string. Not f(token=t1, …).
    rf"{NAME}=(?!=){_with_digit(STOP + BRACKETS + ';')}(?<!,)(?=[\s;\"'`]|$)",
    r"(?<![a-z])Bearer\s+(?=[^\s0-9]{0,200}[0-9])([A-Za-z0-9._~+/=-]{20,200})",
)]
# A reference to a value kept elsewhere is not the value.
REFERENCE = re.compile(r".*\$\{.*\}.*|\$[A-Z_][A-Z0-9_]*|\{\{.*\}\}|<.*>")


def scan_line(line):
    """(rule, value) for each credential these rules see in one line."""
    # Byte order mark, and the NULs or replacement marks of a UTF-16 file read as bytes.
    line = line.translate({0: None, 0xFEFF: None, 0xFFFD: None})
    found = [(rule, m.group(m.lastindex or 0)) for rule, p in FORMATS for m in p.finditer(line)]
    for pattern in NAMED:
        for m in pattern.finditer(line):
            value = m.group(1)
            if not any(value in seen or seen in value for _, seen in found):
                found.append(("named-value", value))
    return [(rule, value) for rule, value in found if not REFERENCE.fullmatch(value)]


def _report(line, number, **where):
    # The report quotes three characters, so that it does not leak the value again.
    return [{**where, "line": number, "rule": rule, "starts_with": value[:3]}
            for rule, value in scan_line(line)]


def _lines(text):
    if len(text) > MAX_CHARS:
        raise ValueError("input too large: scan it in several parts")
    return text.split("\n")


def scan(text):
    """Scan the content of one file."""
    return [hit for number, line in enumerate(_lines(text), 1) for hit in _report(line, number)]


def scan_history(log):
    """Scan the lines added by each commit, from the output of HISTORY_COMMAND."""
    hits, commit, path, number, in_hunk = [], None, None, 0, False
    for line in _lines(log):
        if line.startswith(("commit ", "diff ")):
            commit = line.split()[1] if line.startswith("commit ") else commit
            in_hunk = False
        elif line.startswith("@@ "):
            number, in_hunk = int(line.split("+")[1].split()[0].split(",")[0]), True
        elif not in_hunk:
            path = line[6:].rstrip("\t\r") if line.startswith("+++ b/") else path
        elif line.startswith("+"):
            hits += _report(line[1:].rstrip("\r"), number, commit=commit, path=path)
            number += 1
        elif line.startswith(" "):
            number += 1
    return hits
