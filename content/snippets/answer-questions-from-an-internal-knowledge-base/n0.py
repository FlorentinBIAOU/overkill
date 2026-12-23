"""
Find the passages of an in-house knowledge base that a question is about, among
the documents the person asking is allowed to read.

Rung N0, and the first half of rung N3: the model only knows the passages it is
given. The ranking is BM25, which your database may already have (FTS5 in
SQLite; ts_rank in PostgreSQL ignores how rare a word is). In production keep the index there:
what this file shows is what goes around it.

- Rights come before ranking. A document says which groups may read it, and a
  passage the reader may not open is neither ranked, counted nor mentioned.
  `groups` must come from the session your server holds, never from the
  request. A document that names no group is not indexed, and is listed.
- Rights are those of the day the index was built: rebuild it when somebody's
  access changes.
- The passage comes back word for word, with its document and its date. It is
  the closest one, not an answer. No score comes with it: on real questions,
  none we tried reliably told a right page from a wrong one.
- `searched` is the number of passages looked at. No passage with `searched`
  above zero means nothing matched; zero means nothing was looked at.

What it does not do: tell which of two versions of a rule is in force (the
date is all you get), join two passages, or know that "holiday" and "annual
leave" are one thing. Only a final s or x is dropped, for plurals: "can I
telework?" does not find the page that says "teleworking". A document is cut
every 1200 characters or so, at the end of a line or of a sentence: the
exception to a rule may land in the next passage.

Every passage is read at each question. On about fifteen thousand of them, a
short question keeps to the latency shown on this page; one of a thousand
characters takes several times longer.
"""

import math
import re
import unicodedata
from collections import Counter

MAX_PASSAGE = 1200  # characters; a single longer sentence is kept whole
MAX_TERMS = 100  # a longer question is searched on its first hundred different words
K1, B = 1.2, 0.75  # the usual BM25 constants
INVISIBLE = "[\u00ad\u200b-\u200d\ufeff]"  # soft hyphen, zero-width characters

# French and English words that say nothing of the subject.
STOP_WORDS = frozenset("""
about afin ai ainsi all alors am an and any apres are as at au aucun aux avec avez avoir avons be been but
by ca can car ce ceci cela ces cet cette combien comment could dans de depuis des did do does dois doit don
donc du elle elles en entre es est et etait etre faire fait faut for from get had has have how if il ils in
into is it its je just la le les leur leurs lui ma mais may me mes moi mon my ne need no nos not notre nous
of on ont or ou our par pas peut peux please pour pourquoi puis qu quand que quel quelle quelles quels qui
quoi sa sans se ses should si so some son sont sous sur ta te tes that the their them then there these they
this to toi ton tous tout toute tu un une us vers vos votre vous want was we were what when where which who
whose why will with would you your
""".split())


def terms(text: str) -> list[str]:
    """The words that carry the subject, without accent or plural."""
    kept = []
    for word in re.findall(r"[^\W_]+", unicodedata.normalize("NFC", re.sub(INVISIBLE, "", text))):
        plain = "".join(c for c in unicodedata.normalize("NFD", word.lower()) if not unicodedata.combining(c))
        # "IT" in capitals is a department, "it" is a pronoun.
        noise = plain in STOP_WORDS and not word.isupper()
        if not noise and (len(plain) > 1 or plain in "0123456789"):
            kept.append(re.sub(r"(?<=...)[sx]$", "", plain))
    return kept


def split(text: str) -> list[str]:
    """Pack whole lines and sentences into passages of at most MAX_PASSAGE characters."""
    passages: list[str] = []
    for unit in re.split(r"(?<=[.!?]\s)|(?<=\n)", re.sub(r"\r\n?", "\n", text.replace("\ufeff", ""))):
        if passages and len(passages[-1]) + len(unit) <= MAX_PASSAGE:
            passages[-1] += unit
        else:
            passages.append(unit)
    return [passage.strip() for passage in passages if passage.strip()]


def build_index(documents: list[dict]) -> dict:
    """Documents have keys id, title, text, readers (a list of groups) and, if known, updated."""
    rows, not_indexed = [], []
    for document in documents:
        readers, passages = document.get("readers"), split(document.get("text") or "")
        if not isinstance(readers, list) or not readers:
            not_indexed.append({"id": document["id"], "reason": "no list of groups allowed to read it"})
            continue
        if not passages:
            not_indexed.append({"id": document["id"], "reason": "no text in it"})
        for text in passages:
            counts = Counter(terms(f"{document['title']}\n{text}"))
            rows.append({**document, "text": text, "counts": counts, "length": sum(counts.values())})
    return {"rows": rows, "not_indexed": not_indexed}


def find(question: str, index: dict, groups: list[str], limit: int = 3) -> dict:
    """The best passages first, among those one of `groups` may read."""
    if not isinstance(groups, list):  # a bare string would be read letter by letter
        raise TypeError("groups must be a list of group names")
    asked = list(dict.fromkeys(terms(question)))[:MAX_TERMS]
    rows = [row for row in index["rows"] if set(row["readers"]) & set(groups)] if asked else []
    # Counted on readable passages only: the order must not betray a hidden document.
    holding = {term: sum(term in row["counts"] for row in rows) for term in asked}
    average = sum(row["length"] for row in rows) / (len(rows) or 1)
    scored = []
    for row in rows:
        score = 0.0
        for term in asked:
            if count := row["counts"].get(term):
                rarity = math.log(1 + (len(rows) - holding[term] + 0.5) / (holding[term] + 0.5))
                score += rarity * count * (K1 + 1) / (count + K1 * (1 - B + B * row["length"] / average))
        if score:
            scored.append((round(score, 9), row))
    scored.sort(key=lambda pair: -pair[0])  # stable: equal scores keep the order of the index
    passages = [
        {key: row.get(key) for key in ("id", "title", "updated", "readers", "text")}
        for _, row in scored[:max(limit, 0)]
    ]
    return {"searched": len(rows), "passages": passages}
