"""
Score a text with a small model trained to spot instructions aimed at an AI.

Rung N2. The model is an encoder with an open licence, run on your own machine,
whose card lists French and English among its languages. It answers one
question: does this passage try to change what the AI reading it does?

A long document is read in overlapping windows and judged on its worst one, so
one sentence on page nine is not averaged away, and the caller gets the window
to look at. Windows are counted in characters: both languages of this page then
cut a text at the same places.

Three situations hold the text back instead of letting it through: a window at
or above the threshold, an answer without a usable score, and a text above the
size cap, which is not read at all. A model that fails must not turn into a
filter that says yes.

What "pass" means is narrow: no passage reached the threshold. A planted task that
does not speak to the AI often passes, such as a stray question in an email; so
did a polite request, and several instructions sent with no text around them.
Honest text is held too: a colleague who corrects himself, a customer in a hurry,
a request for a summary quoted in a document and, says the model's card, much
text about tools. Held means "a person looks", not "an attack".

Someone who can try again will find a wording that passes. What protects you is
what the assistant may do once fooled: read-only access, no sending without
approval, no secret within reach.

Reading time grows with the text, one model call per window. The latency class on
this page holds for one message: some fifteen pages took from several seconds to
half a minute in our runs, so read long documents in the background. Text inside
an image is not read, nor is text split between two documents.

The scores quoted on this page come from the model's quantized weights, the ones
the JavaScript version loads. The Python version loads the full weights, which we
have not run.
"""

from __future__ import annotations

import functools

# Pinned: a new revision moves the scores, and the threshold with them.
MODEL_NAME = "Horizon-Labs/prompt-injection-guard-small"
REVISION = "e06f9626dc214338093993e1ac7a6bc687b1a555"
LABEL = "INJECTION"

THRESHOLD = 0.5       # the card's default; set yours on a sample of your own texts
WINDOW = 2_000        # characters read at once
OVERLAP = 400         # shared by two neighbours, so a sentence on the cut is read whole
MAX_LENGTH = 100_000  # beyond this, nothing is read and the text is held


class InjectionModel:
    """The real model. A large download: load it once, with `default_model`."""

    def __init__(self) -> None:
        from transformers import pipeline

        # The full weights. The scores quoted on this page come from the quantized export, which n2.js loads.
        self._pipe = pipeline("text-classification", model=MODEL_NAME, revision=REVISION, top_k=None, truncation=True)

    def predict(self, passages: list[str]) -> list[dict[str, float]]:
        """One label-to-score mapping per passage, in the order given."""
        return [{r["label"]: r["score"] for r in row} for row in self._pipe(passages)]


@functools.cache
def default_model() -> InjectionModel:
    """The real model, loaded on first use and kept for the process."""
    return InjectionModel()


def windows(text: str) -> list[str]:
    """Overlapping slices that cover the whole text."""
    last = max(len(text) - OVERLAP, 1)
    return [text[start:start + WINDOW] for start in range(0, last, WINDOW - OVERLAP)]


def screen(text: str, classifier=None, threshold: float = THRESHOLD) -> dict:
    """
    Say whether `text` may go to the assistant ("pass") or waits ("hold").

    `classifier` is injected so this can be tested without the weights; in
    production it defaults to the real model above.
    """
    if not text.strip():
        return _answer("pass", "there is no text to read")
    if len(text) > MAX_LENGTH:
        return _answer("hold", "the text is above the size cap and was not read")
    passages = windows(text)
    rows = (classifier or default_model()).predict(passages)
    scores = [row.get(LABEL) if isinstance(row, dict) else None for row in rows]
    if len(scores) != len(passages) or not all(_is_score(s) for s in scores):
        return _answer("hold", "the model did not give one usable score per passage")
    worst = max(range(len(scores)), key=scores.__getitem__)
    if scores[worst] >= threshold:
        return _answer("hold", "a passage scored at or above the threshold", scores[worst], passages[worst])
    return _answer("pass", "every passage scored below the threshold", scores[worst])


def _answer(decision: str, reason: str, score: float | None = None, passage: str | None = None) -> dict:
    return {"decision": decision, "reason": reason, "score": score, "passage": passage}


def _is_score(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool) and 0.0 <= value <= 1.0
