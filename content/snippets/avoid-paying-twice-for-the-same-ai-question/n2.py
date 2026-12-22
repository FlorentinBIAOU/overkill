"""Serve a stored answer when a question resembles one already answered.

Level N2, similarity match. A sentence encoder you host turns the question into
a vector; the closest stored question above `threshold` lends its answer. It
catches rewordings that an exact key misses. It also serves the answer to a
DIFFERENT question whenever the encoder finds the two close enough, and no
threshold separates the two cases for certain.

What the code guarantees:
- comparison stays inside one `scope` and one `context` (model, instructions,
  documents), both matched exactly: only the wording of the question is loose.
  A context value that JSON cannot write (bytes, set, NaN) raises;
- the result carries `matched`, the question whose answer is served, and its
  `score`: show it to the reader. In a scope shared by several people, that
  shows one person's words to another.

The caller's part: `scope` comes from your server session, never from the
request body; `threshold` is measured on your own question pairs, opposite ones
included; `call` raises on a refusal or an answer cut short.

This encoder reads 128 tokens and ignores the rest: two long questions with the
same opening would look identical. Above `MAX_CHARS` nothing is compared. Entries
live in memory, compared one by one: enough to measure, not to operate.
"""

import functools
import json
import math
import time

MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
MAX_CHARS = 120  # a token covers at least one character, so nothing is cut below this


class EncodingFailed(RuntimeError):
    """The encoder could not be run, or returned something unusable."""


@functools.cache
def default_encoder():  # pragma: no cover - loads the weights
    from sentence_transformers import SentenceTransformer
    return SentenceTransformer(MODEL_NAME)


class SimilarAnswerCache:
    def __init__(self, ttl_seconds, threshold, encoder=None, clock=time.time):
        if not ttl_seconds > 0 or not 0 < threshold <= 1:
            raise ValueError("ttl_seconds must be above zero, threshold between 0 and 1")
        self.ttl, self.threshold, self.clock = ttl_seconds, threshold, clock
        self.encoder = encoder
        self.buckets = {}

    def ask(self, scope, context, question, call):
        if not isinstance(scope, str) or not scope.strip():
            raise ValueError("scope is required: say who may read this answer")
        if len(question) > MAX_CHARS:
            return _result(call(context, question), True, "question longer than MAX_CHARS, neither compared nor stored")
        bucket = json.dumps([scope, context], sort_keys=True, allow_nan=False)
        vector = self._unit(question)
        now = self.clock()
        fresh = [e for e in self.buckets.get(bucket, []) if 0 <= now - e["at"] < self.ttl]
        self.buckets[bucket] = fresh
        scored = [(sum(a * b for a, b in zip(vector, e["vector"])), e) for e in fresh]
        score, best = max(scored, key=lambda pair: pair[0], default=(0.0, None))
        if best and score >= self.threshold:
            return _result(best["answer"], False, "a stored question scored at or above the threshold",
                           best["question"], score)
        answer = call(context, question)
        if isinstance(answer, str) and answer.strip():
            fresh.append({"question": question, "vector": vector, "answer": answer, "at": now})
        return _result(answer, True, "no stored question reached the threshold", None, score)

    def _unit(self, question):
        encoder = self.encoder or default_encoder()
        try:
            values = [float(v) for v in encoder.encode([question])[0]]
        except Exception as error:  # noqa: BLE001 - a model failure is not the caller's fault
            raise EncodingFailed(str(error)) from error
        norm = math.sqrt(sum(v * v for v in values))
        if not 0 < norm < math.inf:
            raise EncodingFailed("the encoder returned an empty, null or non-finite vector")
        return [v / norm for v in values]


def _result(answer, paid, source, matched=None, score=0.0):
    return {"answer": answer, "paid": paid, "source": source, "matched": matched, "score": round(score, 3)}
