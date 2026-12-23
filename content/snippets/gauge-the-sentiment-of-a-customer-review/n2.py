"""
Read the tone of a review with a small model that predicts a star rating,
hosted by you.

Rung N2. nlptown/bert-base-multilingual-uncased-sentiment was fine-tuned on
product reviews in six languages, French and English among them, and answers
"1 star" to "5 stars". It needs no training data of yours. The weights are
downloaded once; the reviews stay on your machine.

It answers on every text, including one that expresses no opinion. A text over
the character limit is not read. The model takes 512 tokens (pieces of words),
and this pipeline does not cut a longer text unless told to: expect an error, not
a shortened review. The limit counts characters, and some alphabets use more
tokens for as many: that error can still come up below it.
"""

from __future__ import annotations

import re

MODEL = "nlptown/bert-base-multilingual-uncased-sentiment"
MAX_CHARS = 1_500


class UnusableAnswer(Exception):
    """The model returned something that is not a star rating."""


def load_classifier():
    """Build it once and keep it: loading the weights is the slow part."""
    from transformers import pipeline

    return pipeline("text-classification", model=MODEL)


def classify(text: str, classifier=None) -> dict:
    """Return label, stars predicted (or None), the model score and a reason."""
    if not (text or "").strip():
        return {"label": "unknown", "stars": None, "score": None, "reason": "no text"}
    if len(text) > MAX_CHARS:
        return {"label": "unknown", "stars": None, "score": None, "reason": "text too long for this model, not read"}
    classifier = classifier or load_classifier()
    answer = classifier(text)
    try:
        best = answer[0]
        stars = int(re.fullmatch(r"([1-5]) stars?", best["label"]).group(1))
        score = float(best["score"])
    except (AttributeError, IndexError, KeyError, TypeError, ValueError):
        raise UnusableAnswer("expected a label from 1 star to 5 stars") from None
    label = "positive" if stars >= 4 else "negative" if stars <= 2 else "mixed"
    return {"label": label, "stars": stars, "score": score, "reason": "stars predicted by the model"}
