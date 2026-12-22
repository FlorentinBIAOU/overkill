"""
Find which of your documents a quoted passage comes from.

Rung N0. No model: the quote is aligned word by word with each document
(Sellers, 1980). Case, punctuation, apostrophes, spacing, ligatures and words
hyphenated across a line break are ignored; accents and number separators are
not: "côté" is not "cote", "1,5" is not "15". A quote cut with "..." or "[…]" is
not searched: the report says so, and each part is to be searched on its own.

A match with no difference is "found". Otherwise it is "altered" and every
differing word is listed; a quote may differ by three words in ten at most, and
below four words it must match exactly.

What it does not do: read the meaning. A fragment lifted from a sentence saying
the opposite is "found", and only "context" shows it. The same idea said in
other words is not found. One match per document. Libraries such as RapidFuzz
do approximate matching too, and return a score and positions rather than the
list of changed words.
"""

import re
import unicodedata
from itertools import groupby

WORD = re.compile(r"(?<!\w)-\d+(?:[.,]\d+)*|\d+(?:[.,]\d+)*|(?:[^\W\d_]|[\N{COMBINING GRAVE ACCENT}-\N{COMBINING LATIN SMALL LETTER X}])+|[%€$£]")
CUT = re.compile(r"…|\.{3}")
UNREADABLE = str.maketrans({"ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl", "\xad": "", "\N{ZERO WIDTH SPACE}": "", "\N{ZERO WIDTH NO-BREAK SPACE}": "", "\N{MINUS SIGN}": "-"})
MAX_QUOTE_WORDS = 120
MAX_DOCUMENT_WORDS = 100_000


def read(text):
    """The cleaned text, its words as compared, and where each one stands."""
    text = unicodedata.normalize("NFC", text).translate(UNREADABLE)
    text = re.sub(r"(?<=[^\W\d_])-[ \t]*\r?\n[ \t]*(?=[a-zà-öø-ÿ])", "", text)
    found = list(WORD.finditer(text))
    return text, [m[0].lower() for m in found], [m.span() for m in found]


def align(quote, words, limit):
    """
    Sellers: the closest run of `words` to `quote`, or None. Each cell is
    (edits, trail of quoted word and source index).
    """
    column = [(0, None)]
    for wanted in quote:
        column.append((len(column), (column[-1][1], wanted, None)))
    best = column[-1] if len(quote) <= limit else None
    for j, word in enumerate(words):
        new = [(0, None)]
        for i, wanted in enumerate(quote, 1):
            (before, diagonal), (left, across), (above, down) = column[i - 1], column[i], new[-1]
            steps = ((before + (wanted != word), (diagonal, wanted, j)), (left + 1, (across, "", j)), (above + 1, (down, wanted, None)))
            new.append(min(steps, key=lambda step: step[0]))
        column = new
        # The first exact run; failing that, the last of the closest ones.
        if column[-1][0] <= limit and (best is None or column[-1][0] < best[0] or column[-1][0] == best[0] > 0):
            best = column[-1]
            if not best[0]:
                break
    if best is None:
        return None
    pairs, trail = [], best[1]
    while trail:
        trail, quoted, j = trail
        pairs.append((quoted, j))
    return best[0], pairs[::-1]


def match(quote, limit, document):
    """The report line for one document, or None."""
    text, words, spans = read(document["text"])
    found = align(quote, words, limit)
    if found is None:
        return None
    edits, pairs = found
    differences = []
    for same, group in groupby(pairs, lambda p: p[1] is not None and p[0] == words[p[1]]):
        group = list(group)
        if not same:
            differences.append({"quoted": " ".join(q for q, _ in group if q), "source": " ".join(words[j] for _, j in group if j is not None)})
    used = [j for _, j in pairs if j is not None]
    begin, stop = spans[used[0]][0], spans[used[-1]][1]
    return {"id": document["id"], "status": "altered" if edits else "found", "edits": edits, "passage": text[begin:stop], "context": text[max(0, begin - 200):stop + 200], "differences": differences}


def find_source(quote, documents):
    """`documents` are dicts with keys id and text."""
    tokens = read(quote)[1]
    report = {"matches": [], "reason": "", "searched": 0, "empty": [], "too_large": []}
    if not tokens:
        return {**report, "reason": "the quote holds no word"}
    if CUT.search(quote):
        return {**report, "reason": "the quote is cut with an ellipsis: search each part on its own"}
    if len(tokens) > MAX_QUOTE_WORDS:
        return {**report, "reason": "quote longer than 120 words: search it in parts"}
    limit = len(tokens) * 3 // 10 if len(tokens) >= 4 else 0
    matches = []
    for document in documents:
        count = len(read(document["text"])[1])
        if 0 < count <= MAX_DOCUMENT_WORDS:
            report["searched"] += 1
            matches.append(match(tokens, limit, document))
        else:
            report["too_large" if count else "empty"].append(document["id"])
    fewest = min((m["edits"] for m in matches if m), default=0)
    report["matches"] = [m for m in matches if m and m["edits"] == fewest]
    if not report["matches"]:
        short = "a quote of fewer than four words is only searched word for word"
        report["reason"] = "no document was searched" if not report["searched"] else short if len(tokens) < 4 else "no passage within the tolerance"
    return report
