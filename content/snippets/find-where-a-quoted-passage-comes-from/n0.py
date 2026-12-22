"""
Find which of your documents a quoted passage comes from.

Rung N0. No model: the quote is aligned word by word with each document
(Sellers, 1980). Accents count, and so do number separators: "côté" is not
"cote", "1,5" is not "15". Some signs count as words: currencies, % ‰ + ± × ÷ =
≠ ≈ < > ≤ ≥, # right after a letter, and a minus touching its number or its
currency; not "<<", "->", "=>", "====", nor < > around an address or a tag. Case,
spacing, ligatures, words hyphenated across a line break and every other sign,
punctuation included, are ignored. So is a ">" opening a line, the mark of a
quoted email, unless the text itself starts with "> 5": a document that wraps
just before "> 5" loses that sign.

A match with no difference is "found". Otherwise it is "altered" and every
differing word is listed; a quote may differ by three words in ten at most, and
below four words it must match exactly. An ellipsis at either end is ignored; a
quote with one inside is not searched, and the report says so.

What it does not do: read the meaning. A fragment lifted from a sentence saying
the opposite is "found", and only "context" shows it. The same idea said in
other words is not found. One match per document, and only from the documents
with the fewest differences: a more distant version elsewhere is not reported.
Libraries such as RapidFuzz return a score and positions, not the changed words.
"""

import re
import sys
import unicodedata
from itertools import groupby

# The re module has no name for combining marks (M) or currency signs (Sc).
MARKS, MONEY = ("".join(c for c in map(chr, range(sys.maxunicode + 1)) if unicodedata.category(c).startswith(kind)) for kind in ("M", "Sc"))
# A sign that changes the meaning is a word too. "<<", "->" and "=>" are typography.
SIGN = rf"(?<!<)<(?![<>]|-(?!\d))|(?:(?<=[^\s<>=-])|(?<=[^\s<>=-] ))>(?!>)|^>(?= ?-?\d)(?!.*\n ?>)|!?(?<!=)={{1,2}}(?![=>])|\++|[≤≥≠≈±×÷%‰{MONEY}]|(?<=[^\W\d_])#"
WORD = re.compile(rf"(?<![\w{MARKS}])[-‑–−](?=[{MONEY}]?\d)(?:\d+(?:[.,]\d+)*)?|\d+(?:[.,]\d+)*|[^\W\d_](?:[^\W\d_]|[{MARKS}])*|{SIGN}")
UNREADABLE = str.maketrans({"ﬀ": "ff", "ﬁ": "fi", "ﬂ": "fl", "ﬃ": "ffi", "ﬄ": "ffl", "\xad": "", "\N{ZERO WIDTH SPACE}": "", "\N{ZERO WIDTH NO-BREAK SPACE}": ""})
MAX_QUOTE_WORDS = 120
MAX_DOCUMENT_WORDS = 100_000


def read(text):
    """The cleaned text, its words as compared, and where each one stands."""
    text = unicodedata.normalize("NFC", text).translate(UNREADABLE)
    text = re.sub(r"<([^\s<>]*)>", r" \1 ", text)  # <https://example.org> and <b> hold no comparison
    text = re.sub(r"[^\S\n]+", " ", text).strip()
    text = re.sub(r"(?<=[^\W\d_])- ?\n ?(?=[a-zà-öø-ÿ])", "", text)
    found = list(WORD.finditer(text))
    return text, [re.sub("^[‑–−]", "-", m[0].lower()) for m in found], [m.span() for m in found]


def align(quote, words, limit):
    """
    Sellers: the closest run of `words` to `quote`, or (None, []). Each cell is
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
        return None, []
    pairs, trail = [], best[1]
    while trail:
        trail, quoted, j = trail
        pairs.append((quoted, j))
    return best[0], pairs[::-1]


def match(quote, limit, document):
    """The report line for one document, or None."""
    text, words, spans = read(document["text"])
    edits, pairs = align(quote, words, limit)
    if edits is None:
        return None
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
    text, words, spans = read(quote)
    report = {"matches": [], "reason": "", "searched": 0, "empty": [], "too_large": []}
    if not words:
        return {**report, "reason": "the quote holds no word"}
    if re.search(r"…|(?:\.\s?){3}", text[spans[0][0]:spans[-1][1]]):
        return {**report, "reason": "the quote has an ellipsis inside: search each part on its own"}
    if len(words) > MAX_QUOTE_WORDS:
        return {**report, "reason": "quote longer than 120 words: search it in parts"}
    matches = []
    for document in documents:
        count = len(read(document["text"])[1])
        if 0 < count <= MAX_DOCUMENT_WORDS:
            report["searched"] += 1
            matches.append(match(words, len(words) * 3 // 10 if len(words) >= 4 else 0, document))
        else:
            report["too_large" if count else "empty"].append(document["id"])
    fewest = min((m["edits"] for m in matches if m), default=0)
    report["matches"] = [m for m in matches if m and m["edits"] == fewest]
    if not report["matches"]:
        report["reason"] = "no document was searched" if not report["searched"] else "a quote of fewer than four words is only searched word for word" if len(words) < 4 else "no passage within the tolerance"
    return report
