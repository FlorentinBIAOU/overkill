"""
Show the passages a document shares with others, and where they are.

Rung N0. No model. Every run of four words of the other documents goes into an
index; the document is then read from start to end, and each run found in the
index is followed as far as it goes on both sides. Up to three words in a row may
be changed, added or removed, if three identical words come next. A passage is
reported from ten identical words up ("min_words"); "longest_left_out" gives the
length of the longest shared run below that, so that a near miss shows. A change
in the first four words makes the passage start after it.

Words are compared without case, punctuation, signs, line breaks or hyphens:
straight and curly apostrophes, non-breaking spaces, ligatures and words
hyphenated by a PDF make no difference. A changed accent is a changed word.

What a passage says: the same words are in both texts. Not who wrote them first,
and not whether it was allowed, so there is no rate and no verdict. Two counts
help you read it. "quoted" is how many of its words stand between quotation marks
on each side; an indented quote with no marks counts zero. "documents" is how many
of the other documents hold most of it: a legal notice found everywhere has a high
count. With only two documents, pass your template as a third one. Two filled-in
copies of one form match through their labels.

What it does not find: text reworded throughout, translated, or whose letters were
swapped for lookalikes; languages written without spaces; a two-column PDF whose
lines were extracted across the page, which breaks the passages into pieces, some
too short to show. A passage repeated in the same document is shown at one place.
Positions are offsets into the text you gave, in the string units of the
programming language.

Existing tools: WCopyfind does this on Windows from a window. Python's difflib
only aligns blocks that come in the same order, so it misses a moved paragraph.
"""

import re
import sys
import unicodedata

SEED, RESUME, GAP, MIN_WORDS = 4, 3, 3, 10
MAX_PLACES = 50  # per run of four words and per document: keeps repetitive texts fast
MAX_DOCUMENT_WORDS = 100_000
JUMPS = sorted(((x, y) for x in range(GAP + 1) for y in range(GAP + 1) if x + y), key=sum)

# The re module has no name for combining marks. HIDDEN: soft hyphen, zero-width characters.
MARKS = "".join(c for c in map(chr, range(sys.maxunicode + 1)) if unicodedata.category(c).startswith("M"))
HIDDEN = "\xad\N{ZERO WIDTH SPACE}-\N{ZERO WIDTH JOINER}\N{WORD JOINER}\N{ZERO WIDTH NO-BREAK SPACE}"
LETTER, CHARS = rf"(?:[^\W\d_]|[{MARKS}])", rf"(?:[^\W_]|[{MARKS}{HIDDEN}])*"
BREAK = r"[ \t\r\xa0]*\n[ \t\r\xa0]*"
WORD = re.compile(rf"[^\W_]{CHARS}(?:(?:(?<=\d)[.,](?=\d)|(?:(?<={LETTER})[-‐‑](?:{BREAK})?|(?<=\xad){BREAK})(?={LETTER})){CHARS})*")
QUOTED = re.compile(r"«[^«»]*»|“[^“”]*”|„[^„“”]*[“”]|‘[^‘’]*(?:’(?=[^\W_])[^‘’]*)*’|(?<![^\W_])\"(?![ \t\r\n\xa0])[^\"]*(?<![ \t\r\n\xa0])\"(?![^\W_])")


def read(text):
    """The words as compared, where each one stands, and whether it is quoted."""
    masked = QUOTED.sub(lambda m: "\0" * len(m[0]), text)
    found = list(WORD.finditer(text))
    words = [re.sub(rf"[-‐‑\s{HIDDEN}]", "", unicodedata.normalize("NFKC", m[0])).lower() for m in found]
    return {"text": text, "words": words, "spans": [m.span() for m in found], "quoted": [masked[m.start()] == "\0" for m in found]}


def runs(words):
    return [" ".join(words[i:i + SEED]) for i in range(len(words) - SEED + 1)]


def follow(a, b, i, j):
    """Pairs of identical words from a[i] and b[j] on, stepping over small changes."""
    pairs = []
    while True:
        while i < len(a) and j < len(b) and a[i] == b[j]:
            pairs.append((i, j))
            i, j = i + 1, j + 1
        for x, y in JUMPS:
            ahead = a[i + x:i + x + RESUME]
            if len(ahead) == RESUME and ahead == b[j + y:j + y + RESUME]:
                break
        else:
            return pairs
        i, j = i + x, j + y


def side(doc, used):
    start, end = doc["spans"][used[0]][0], doc["spans"][used[-1]][1]
    return {"start": start, "end": end, "text": doc["text"][start:end], "quoted": sum(doc["quoted"][i] for i in used)}


def passage(here, there, other_id, pairs):
    changes = [
        {"here": " ".join(here["words"][i + 1:i2]), "there": " ".join(there["words"][j + 1:j2])}
        for (i, j), (i2, j2) in zip(pairs, pairs[1:]) if (i2, j2) != (i + 1, j + 1)
    ]
    return {"id": other_id, "words": len(pairs), "changes": changes, "here": side(here, [i for i, _ in pairs]), "there": side(there, [j for _, j in pairs])}


def shared_passages(text, others, *, min_words=MIN_WORDS):
    """The others are dicts with keys id and text. Passages come in the order of the text."""
    if min_words < SEED:
        raise ValueError("min_words must be at least 4")
    here = read(text)
    words = here["words"]
    report = {"passages": [], "reason": "", "compared": [], "too_short": [], "too_large": [], "longest_left_out": 0}
    if len(words) < min_words:
        return {**report, "reason": "the document has fewer words than min_words"}
    if len(words) > MAX_DOCUMENT_WORDS:
        return {**report, "reason": "the document has more than 100,000 words"}
    holders, found = [0] * len(words), []
    for other in others:
        there = read(other["text"])
        size = len(there["words"])
        status = "too_short" if size < min_words else "too_large" if size > MAX_DOCUMENT_WORDS else "compared"
        report[status].append(other["id"])
        index, done = {}, 0
        for j, run in enumerate(runs(there["words"]) if status == "compared" else []):
            index.setdefault(run, []).append(j)
        for i, run in enumerate(runs(words)):
            if i < done or run not in index:
                continue
            pairs = max((follow(words, there["words"], i, j) for j in index[run][:MAX_PLACES]), key=len)
            if len(pairs) < min_words:
                report["longest_left_out"] = max(report["longest_left_out"], len(pairs))
                continue
            done = pairs[-1][0] + 1
            found.append((i, done, passage(here, there, other["id"], pairs)))
            holders[i:done] = [n + 1 for n in holders[i:done]]
    for i, done, item in sorted(found, key=lambda f: f[0]):
        report["passages"].append({**item, "documents": sorted(holders[i:done])[(done - i) // 2]})
    report["reason"] = "" if found else "no shared passage of min_words words" if report["compared"] else "no other document was compared"
    return report
