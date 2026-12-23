"""
Pair the sentences of two documents that are closest in meaning, for a human to read.

Rung N2, for what N0 does not find: a passage reworded throughout, or translated.
A self-hosted multilingual sentence encoder turns every sentence into a vector.
A pair is kept when each sentence is the other's closest one, and the pairs are
returned from the most similar down.

They are candidates, never evidence of copying. Cosine similarity is defined for
any two sentences: two texts written separately on the same subject get pairs
too, and nothing here tells them from a rewording. That is why there is no
threshold and every pair is marked "candidate".

Sentences under five words are skipped. The model reads a limited number of tokens
per text, so long sentences are cut into pieces of sixty words. Every call encodes
everything again: store the vectors if you compare the same documents often.

The JavaScript file loads a conversion of the model: languages and licence are on
the card of the original model, and the card of the conversion gives neither.
"""

import functools
import re

import numpy as np

# Its card lists French among its languages; licence Apache-2.0.
MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
MAX_SENTENCES = 2_000  # per document: every sentence is compared with every other


class EncodingFailed(RuntimeError):
    """The encoder could not be run, or returned something unusable."""


@functools.cache
def default_encoder():  # pragma: no cover - loads the weights
    from sentence_transformers import SentenceTransformer

    return SentenceTransformer(MODEL_NAME)


def sentences(text):
    pieces = []
    for sentence in re.split(r"(?<=[.!?…])\s+|\n[^\S\n]*\n", text):
        words = sentence.split()
        if len(words) >= 5:
            pieces += [" ".join(words[i:i + 60]) for i in range(0, len(words), 60)]
    return pieces


def encode(encoder, texts):
    try:
        vectors = np.asarray(encoder.encode(texts), dtype=float)
    except Exception as error:  # noqa: BLE001 - a model failure is not the caller's fault
        raise EncodingFailed(str(error)) from error
    if vectors.ndim != 2 or len(vectors) != len(texts) or not np.isfinite(vectors).all():
        raise EncodingFailed("one finite vector per sentence was expected")
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    return vectors / np.where(norms == 0, 1, norms)


def candidate_pairs(text, other, encoder=None, *, limit=10):
    """Pairs of sentences to read, the most similar first."""
    here, there = sentences(text), sentences(other)
    if not here or not there:
        return []
    if max(len(here), len(there)) > MAX_SENTENCES:
        raise ValueError("more than 2,000 sentences: compare the documents in parts")
    vectors = encode(encoder or default_encoder(), here + there)
    similarity = vectors[:len(here)] @ vectors[len(here):].T
    closest, back = similarity.argmax(axis=1), similarity.argmax(axis=0)
    pairs = [
        {"here": here[i], "there": there[j], "similarity": round(float(similarity[i, j]), 4), "status": "candidate"}
        for i, j in enumerate(closest) if back[j] == i
    ]
    return sorted(pairs, key=lambda pair: -pair["similarity"])[:limit]
