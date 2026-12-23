"""
Read the tone of an unrated review with a naive Bayes classifier trained on your
own rated reviews.

Rung N1. The star ratings you already hold are the labels: nobody has to annotate
anything. The model counts words and pairs of words in the positive, mixed and
negative reviews, so it learns the vocabulary of your trade, and "pas terrible"
is a pair of its own.

It only knows what it was trained on. A review with no known word comes back
"unknown". A label you have no example of is never predicted.
"""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter

MAX_CHARS = 20_000


def features(text: str) -> list[str]:
    """Words and pairs of neighbouring words. A pair never crosses punctuation."""
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) not in ("Mn", "Cf"))
    found = []
    for clause in re.split(r"[.!?;,:\n]+", text):
        words = re.findall(r"[a-z]+", clause)
        found += words + [f"{a} {b}" for a, b in zip(words, words[1:])]
    return found


def train(rated: list[tuple[str, float]], scale: int = 5) -> dict:
    """Fit on (text, stars) pairs. Rows without text or with a rating off the scale are skipped."""
    counts = {label: Counter() for label in ("positive", "mixed", "negative")}
    documents = Counter()
    for text, stars in rated:
        words = features((text or "")[:MAX_CHARS])
        if not words or isinstance(stars, bool) or not isinstance(stars, (int, float)) or not 1 <= stars <= scale:
            continue
        position = (stars - 1) / (scale - 1)
        label = "positive" if position >= 0.75 else "negative" if position <= 0.25 else "mixed"
        counts[label].update(words)
        documents[label] += 1
    if not documents["positive"] or not documents["negative"]:
        raise ValueError("training needs at least one positive and one negative review")
    vocabulary = set().union(*counts.values())
    return {"counts": counts, "documents": documents, "vocabulary": vocabulary}


def predict(model: dict, text: str, min_margin: float = 0.0) -> dict:
    """
    Return label, reason and margin (gap in log-probability to the runner-up).
    min_margin is yours to set on reviews kept aside: below it, the answer is "unknown".
    """
    if len(text or "") > MAX_CHARS:
        return {"label": "unknown", "margin": None, "reason": "text too long to read"}
    words = [w for w in features(text or "") if w in model["vocabulary"]]
    if not words:
        return {"label": "unknown", "margin": None, "reason": "no word seen in training"}
    scores = {}
    for label, seen in model["documents"].items():
        counts = model["counts"][label]
        total = sum(counts.values()) + len(model["vocabulary"])
        scores[label] = math.log(seen / sum(model["documents"].values()))
        scores[label] += sum(math.log((counts[w] + 1) / total) for w in words)
    ranked = sorted(scores, key=scores.get, reverse=True)
    margin = scores[ranked[0]] - scores[ranked[1]]
    if margin < min_margin:
        return {"label": "unknown", "margin": margin, "reason": "two labels too close"}
    return {"label": ranked[0], "margin": margin, "reason": "most probable label"}
