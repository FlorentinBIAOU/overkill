"""
Guess from the words of a request which model is worth calling.

Rung N1. For the open box, where the task says nothing: one question in it is
trivial, the next is hard. For each model, a linear classifier on TF-IDF learns
from your trials which requests it answered acceptably, then estimates its chance
on the new one. The request goes where the price plus the expected cost of a bad
answer is lowest, `error_cost` being in the unit of `prices`.

It needs graded trials, as the table of N0 does: train() refuses fewer than
`min_trials` distinct requests per model, because below a few hundred the words
teach little that the length of the request did not already say. A request made
mostly of words absent from the trials goes to the largest model: there the
estimate would be the average success rate, not an opinion on the request.

Pass as `request` all the text the model will read. A smaller model is set aside
when that text is longer than anything it succeeded on. Reading takes longer as
the request grows.

What it reads is words, not difficulty. Two requests with the same words get the
same model, whatever their order says. And whoever writes the request can steer
it, by adding words that the trials tie to one model.
"""

import math

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression


def train(trials: list[dict], prices: dict[str, float], min_trials: int = 300) -> dict:
    """trials: {"model", "request", "passed"}; every priced model needs its own."""
    trained = {}
    for model in prices:
        # One request tried ten times is one example, passed if it always passed.
        answers: dict = {}
        for trial in trials:
            if trial["model"] == model:
                if not isinstance(trial["passed"], bool):
                    raise ValueError("passed must be True or False")
                answers[trial["request"]] = answers.get(trial["request"], True) and trial["passed"]
        if len(answers) < max(min_trials, 1):
            raise ValueError(f"{model}: {len(answers)} distinct requests, {min_trials} needed")
        words = TfidfVectorizer(strip_accents="unicode", sublinear_tf=True)
        rows, labels = words.fit_transform(answers), list(answers.values())
        # No class weights: they would shift the probabilities the costs rely on.
        fitted = LogisticRegression(max_iter=1000, tol=1e-8).fit(rows, labels) if len(set(labels)) == 2 else None
        # A model that never failed, or never passed, is not certain to go on.
        trained[model] = {"words": words, "fitted": fitted, "average": (sum(labels) + 1) / (len(labels) + 2),
                          "longest": max((len(r) for r, ok in answers.items() if ok), default=0)}
    return trained


def chance(part: dict, request: str) -> float:
    """The estimated chance that this model's answer would be accepted."""
    if part["fitted"] is None:
        return part["average"]
    return float(part["fitted"].predict_proba(part["words"].transform([request]))[0, 1])


def unknown_share(part: dict, request: str) -> float:
    """The share of the request's words that no trial contained; 1.0 without any word."""
    words = set(part["words"].build_analyzer()(request))
    return sum(w not in part["words"].vocabulary_ for w in words) / len(words) if words else 1.0


def route(trained: dict, request: str, prices: dict[str, float], error_cost: float) -> dict:
    """{"to", "reason", "chances"}: the model, and what each one's chance was."""
    if not all(0 < p < math.inf for p in (*prices.values(), error_cost)):
        raise ValueError("every amount must be positive")
    largest = max(prices, key=prices.get)
    able = [m for m in prices if m == largest or len(request) <= trained[m]["longest"]]
    if able == [largest]:
        return {"to": largest, "chances": {}, "reason": "longer than any request a smaller model succeeded on"}
    if unknown_share(trained[largest], request) > 0.5:
        return {"to": largest, "chances": {}, "reason": "more than half of its words appear in no trial"}
    chances = {model: chance(trained[model], request) for model in able}
    best = min(able, key=lambda model: prices[model] + (1 - chances[model]) * error_cost)
    return {"to": best, "chances": chances, "reason": "lowest price once the expected failures are paid for"}
