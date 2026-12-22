"""
Pick the smallest model per task, from a table measured on your own examples.

Rung N0. The code that sends a request usually knows which task it is: the
"summarise" button, the "translate" screen, the nightly extraction. So the
choice is made per task, ahead of time, and nothing guesses the difficulty of a
request from its words.

build_table() takes trials: the same requests given to each model, and for each
answer whether you accepted it. A smaller model gets the task when it costs less
than the largest one with its failures paid for. `error_cost` is what one bad
answer costs you, in the unit of `prices`. The estimate is pessimistic for the
smaller model and optimistic for the largest (95% Wilson interval), so a handful
of examples is not enough, and the dearer a mistake, the more examples it takes.

route() then reads the table. Before it, `rules` catches the phrases that need no
model at all, and only when the phrase is the whole request. Keep there only what
means the same thing outside its conversation: "yes" does not. An unmeasured task,
or a request longer than anything the chosen model succeeded on, goes to the
largest model.

Pass as `request` all the text the model will read, conversation and attachments
included. The table is as good as the people who accepted the answers, and it
expires when a model, a prompt or the kind of request changes.
"""

import math
import unicodedata


def fold(text: str) -> str:
    """Case, accents, punctuation and spacing removed, so that "Horaires ?" is "horaires"."""
    kept = []
    for char in unicodedata.normalize("NFKD", text.lower()):
        kind = unicodedata.category(char)
        if kind[0] != "M" and kind != "Cf":  # accents and zero-width characters vanish
            kept.append(" " if kind[0] in "PZC" else char)
    return " ".join("".join(kept).split())


def wilson(passed: int, total: int) -> tuple[float, float]:
    """The range the true pass rate plausibly lies in, given this many examples."""
    z = 1.96
    centre = passed + z * z / 2
    spread = z * math.sqrt(passed * (total - passed) / total + z * z / 4)
    return (centre - spread) / (total + z * z), (centre + spread) / (total + z * z)


def build_table(trials: list[dict], prices: dict[str, float], error_cost: float) -> dict:
    """trials: {"task", "model", "request", "passed"}. Returns the largest model, and one row per task."""
    if len(prices) < 2 or not all(0 < p < math.inf for p in (*prices.values(), error_cost)):
        raise ValueError("prices needs two models, and every amount must be positive")
    seen: dict = {}
    for trial in trials:
        if trial["model"] not in prices or not isinstance(trial["passed"], bool):
            raise ValueError("each trial needs a priced model, and True or False in passed")
        answers = seen.setdefault(trial["task"], {}).setdefault(trial["model"], {})
        # One request tried ten times is one example, passed if it always passed.
        key = fold(trial["request"])
        length, passed = answers.get(key, (0, True))
        answers[key] = (max(length, len(trial["request"])), passed and trial["passed"])
    largest = max(prices, key=prices.get)
    tasks = {task: _decide(models, prices, error_cost, largest) for task, models in seen.items()}
    return {"largest": largest, "tasks": tasks}


def _decide(models: dict, prices: dict, error_cost: float, largest: str) -> dict:
    def rate(model, side):
        answers = models.get(model, {}).values()
        return wilson(sum(ok for _, ok in answers), len(answers))[side] if answers else 1.0

    best, best_cost = largest, prices[largest] + (1 - rate(largest, 1)) * error_cost
    for model in models:
        cost = prices[model] + (1 - rate(model, 0)) * error_cost
        if model != largest and cost < best_cost:
            best, best_cost = model, cost
    answers = models.get(best, {}).values()
    return {
        "to": best,
        "examples": len(answers),
        "passed": sum(ok for _, ok in answers),
        "longest": max((length for length, ok in answers if ok), default=0),
        "reason": "no smaller model is proven cheaper once its failures are paid for"
        if best == largest else "cheaper than the largest model, its failures paid for",
    }


def route(request: str, task: str, table: dict, rules: dict | None = None) -> dict:
    """{"to": "rule" | a model | None, "reason"}, and "rule" when one matched."""
    asked = fold(request)
    if not asked:
        return {"to": None, "reason": "the request holds no text"}
    for phrase, name in (rules or {}).items():
        if fold(phrase) == asked:
            return {"to": "rule", "rule": name, "reason": "the whole request is a known phrase"}
    row, largest = table["tasks"].get(task), table["largest"]
    if row is None:
        return {"to": largest, "reason": "this task was never measured"}
    if row["to"] != largest and len(request) > row["longest"]:
        return {"to": largest, "reason": "longer than any request this model succeeded on"}
    return {"to": row["to"], "reason": row["reason"]}
