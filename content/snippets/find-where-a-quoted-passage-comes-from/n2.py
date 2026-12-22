"""
Find the sentences closest in meaning to a quote that was reworded.

Rung N2, for what N0 does not find: the idea said again in other words. A
self-hosted multilingual sentence encoder turns the quote and every sentence of
your documents into vectors, and the closest sentences are returned.

They are candidates, never proof. Cosine similarity is defined for any two
texts, so a quote that comes from nowhere also gets candidates, and nothing here
says that a sentence and the quote state the same thing. Read them.

The model reads a limited number of tokens per text, so long sentences are cut
into pieces of sixty words. Every call encodes every sentence again: store the
vectors if the documents do not change.
"""

import functools
import math
import re

# Its card lists French among its languages; licence Apache-2.0.
MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
MAX_SENTENCES = 20_000


class EncodingFailed(RuntimeError):
    """The encoder could not be run, or returned something unusable."""


@functools.cache
def default_encoder():  # pragma: no cover - loads the weights
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(MODEL_NAME)


def sentences(text):
    for sentence in re.split(r"(?<=[.!?…])\s+|\n\s*\n", text):
        words = sentence.split()
        for i in range(0, len(words), 60):
            yield " ".join(words[i:i + 60])


def unit(vector):
    values = [float(v) for v in vector]
    norm = math.hypot(*values)
    return [v / norm for v in values] if norm else values


def closest_sentences(quote, documents, encoder=None, *, limit=3):
    """`documents` are dicts with keys id and text. Best candidates first."""
    found = [(d["id"], s) for d in documents for s in sentences(d["text"])]
    if not quote.strip() or not found:
        return []
    if len(found) > MAX_SENTENCES:
        raise ValueError("too many sentences: search fewer documents at a time")
    encoder = encoder or default_encoder()
    try:
        vectors = [unit(v) for v in encoder.encode([quote] + [s for _, s in found])]
    except Exception as error:  # noqa: BLE001 - a model failure is not the caller's fault
        raise EncodingFailed(str(error)) from error
    if len(vectors) != len(found) + 1:
        raise EncodingFailed("one vector per text was expected")
    if any(len(v) != len(vectors[0]) or not all(map(math.isfinite, v)) for v in vectors):
        raise EncodingFailed("vectors of different sizes, or not finite")
    scored = [
        {"id": doc_id, "sentence": sentence, "similarity": round(sum(a * b for a, b in zip(vectors[0], v)), 4), "status": "candidate"}
        for (doc_id, sentence), v in zip(found, vectors[1:])
    ]
    return sorted(scored, key=lambda c: -c["similarity"])[:limit]
