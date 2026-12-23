"""
Find the passages of a suspected repository that follow your code, names aside.

Rung N0. Searching for your lines word for word stops at the first renamed
variable. This file compares the shape of the code instead. It reads each file
as a list of tokens (words, numbers, strings, signs), drops comments, commas
and semicolons, and replaces every name with its order of first use, so
"total = total + price" and "sum = sum + cost" read the same, while
"a = b + c" does not. Forty tokens in a row that agree make a passage, and a
passage is extended as far as both sides go on agreeing.

It is the idea behind Moss, the code comparison service from Stanford. Moss
keeps only some of the fingerprints, a selection called winnowing, to hold
large collections in little memory. Two repositories do not need it: every
fingerprint is kept here.

A passage says that two pieces of code follow each other, not who copied whom,
nor that anyone did. Both may come from the same library, the same generator or
the same tutorial: hand that code over as "known" and it stops counting. Then
read the passages, and compare the dates and the licences.

What it misses: a function shorter than forty tokens, code that was rewritten
rather than renamed, and code translated into another language. Files are read
with a regular expression, not a parser, and only for the extensions listed
below; the others come back in "skipped". For more languages or a large
repository, jscpd with --ignore-identifiers and --ignore-literals does the same
job from the command line.
"""

import re

K = 40              # tokens in a row that must agree
MIN_SIGNS = 6       # different signs and keywords among them: a table of data has fewer
MAX_CHARS = 5_000_000

KEYWORDS = set(
    "and as assert async await break case catch class const continue def default del delete do elif "
    "else enum except export extends False false finally final for from func function global if "
    "implements import in instanceof interface is lambda let new nil None nonlocal not null of or "
    "package pass private protected public raise return static struct super switch this throw "
    "throws True true try type typeof var void while with yield".split()
)
# In order: a string, a number, a word, a sign. What matches outside a group is dropped.
TOKEN = (
    r"|(\"(?:\\[\s\S]|[^\"\\\n])*\"?|'(?:\\[\s\S]|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\])*`?)"
    r"|([0-9][\w.]*)|((?:[^\W\d]|\$)[\w$]*)"
    r"|(=>|[=!<>]==?|&&|\|\||[-!#%&()*+./:<=>?@\[\\\]^{|}~])"
)
HASH = re.compile(r"#[^\n]*|\"{3}[\s\S]*?(?:\"{3}|\Z)|'{3}[\s\S]*?(?:'{3}|\Z)" + TOKEN)
SLASH = re.compile(r"//[^\n]*|/\*[\s\S]*?(?:\*/|\Z)" + TOKEN)
READERS = {"py": HASH, **dict.fromkeys("js mjs cjs jsx ts tsx java go".split(), SLASH)}


def tokenize(path: str, text: str) -> list:
    """Return (text, line, is_name) for each token; a name is what a copier can change."""
    tokens, line, last = [], 1, 0
    for m in READERS[extension(path)].finditer(text):
        line, last = line + text.count("\n", last, m.start()), m.start()
        string, number, word, sign = m.groups()
        if m.lastindex:
            token = '""' if string else "0" if number else word or sign
            tokens.append((token, line, bool(word) and word not in KEYWORDS))
    return tokens


def fingerprints(tokens: list) -> list:
    """One fingerprint per run of K tokens, or None when the run has too little structure."""
    prints = []
    for start in range(len(tokens) - K + 1):
        run, order = tokens[start:start + K], {}
        signs = {text for text, _, is_name in run if not is_name} - {'""', "0"}
        if len(signs) < MIN_SIGNS:
            prints.append(None)
            continue
        shape = [str(order.setdefault(text, len(order))) + "n" if is_name else text for text, _, is_name in run]
        prints.append(" ".join(shape))
    return prints


def find_reuse(mine: dict, suspect: dict, known: dict | None = None) -> dict:
    """
    Each argument maps a path to the text of that file.

    Return {"passages": [{"mine", "suspect", "tokens"}], "skipped": [paths]},
    longest passage first, each place written "path:first line-last line".
    """
    groups = (mine, suspect, known or {})
    if any(sum(map(len, files.values())) > MAX_CHARS for files in groups):
        raise ValueError(f"more than {MAX_CHARS} characters on one side: compare one folder at a time")
    skipped = [path for files in groups for path in files if extension(path) not in READERS]
    tokens = [{p: tokenize(p, files[p]) for p in files if extension(p) in READERS} for files in groups]
    ours, theirs, shared = ({p: [*fingerprints(t), None] for p, t in files.items()} for files in tokens)

    ignored = {None}.union(*shared.values())
    places = {}
    for path, prints in ours.items():
        for at, value in enumerate(prints):
            places.setdefault(value, (path, at))

    runs = []  # [path, start] on your side, [path, start] on the other, fingerprints in a row
    for path, prints in theirs.items():
        run = None
        for at, value in enumerate(prints):
            if value in ignored:
                run = None
            elif run and ours[run[0]][run[1] + run[4]] == value:
                run[4] += 1
            elif value in places:
                run = [*places[value], path, at, 1]
                runs.append(run)
            else:
                run = None

    passages = [
        {"mine": place(tokens[0], path, start, size), "suspect": place(tokens[1], other, at, size), "tokens": size + K - 1}
        for path, start, other, at, size in sorted(runs, key=lambda run: -run[4])
    ]
    return {"passages": passages, "skipped": skipped}


def extension(path: str) -> str:
    return path.rpartition(".")[2].lower()


def place(files: dict, path: str, start: int, size: int) -> str:
    return f"{path}:{files[path][start][1]}-{files[path][start + size + K - 2][1]}"
