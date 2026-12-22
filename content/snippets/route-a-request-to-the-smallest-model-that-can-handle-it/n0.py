"""
Pick the smallest model per task, from a table measured on your own examples.

Rung N0. The code that sends a request usually knows which task it is: the
"summarise" button, the "translate" screen, the nightly extraction. So the
choice is made per task, ahead of time, and nothing guesses the difficulty of a
request from its words.

build_table() takes trials: the same requests given to each model, and for each
answer whether you accepted it. Each task gets the model that costs least with its
failures paid for. `error_cost` is what one bad answer costs you, in the unit of
`prices`. When it is low, every task may go to the smallest model: then you need
no routing at all.

A task tried only a few times proves little, so each one borrows twenty examples
at the model's success rate over all tasks. Next to an easy task, the smallest model
can therefore get a task it failed on every one of a few tries: the reason then says
that a model has fewer than twenty examples. A model with fewer than a hundred
examples in total is refused. With few examples and a high `error_cost`, the table
can still cost more than sending everything to the largest model: keep some trials
aside and compare.

route() then reads the table. Before it, `rules` catches the phrases that need no
model at all, and only when the phrase is the whole request, up to a thousand
characters. Keep there only what means the same thing outside its conversation:
"yes" does not. An unmeasured task, or a request longer than anything the chosen
model succeeded on in any task, goes to the largest model.

Pass as `request` all the text the model will read, conversation and attachments
included. The table is as good as the people who accepted the answers, and it
expires when a model, a prompt or the kind of request changes.
"""

import math
import unicodedata

NEEDED = 100  # examples per model, all tasks together
BORROWED = 20  # examples each task borrows, at the model's rate over all tasks
PHRASE = 1000  # characters; a longer request is never a known phrase


def fold(text: str) -> str:
    """Case, accents, punctuation and spacing removed, so that "Horaires ?" is "horaires"."""
    kept = []
    for char in unicodedata.normalize("NFKD", text.lower()):
        kind = unicodedata.category(char)
        if kind[0] != "M" and kind != "Cf":  # accents and zero-width characters vanish
            kept.append(" " if kind[0] in "PZC" else char)
    return " ".join("".join(kept).split())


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
    overall = {}
    for model in prices:
        answers = [a for models in seen.values() for a in models.get(model, {}).values()]
        if len(answers) < NEEDED:
            raise ValueError(f"{model}: {len(answers)} examples, {NEEDED} needed")
        overall[model] = {"rate": (sum(ok for _, ok in answers) + 1) / (len(answers) + 2),
                          "longest": max((length for length, ok in answers if ok), default=0)}
    largest = max(prices, key=prices.get)
    tasks = {task: _decide(models, prices, error_cost, largest, overall) for task, models in seen.items()}
    return {"largest": largest, "tasks": tasks}


def _decide(models: dict, prices: dict, error_cost: float, largest: str, overall: dict) -> dict:
    def count(model):
        answers = models.get(model, {}).values()
        return len(answers), sum(ok for _, ok in answers)

    def cost(model):
        total, passed = count(model)
        rate = (passed + BORROWED * overall[model]["rate"]) / (total + BORROWED)
        return prices[model] + (1 - rate) * error_cost

    # Only a model tried on this task can be chosen instead of the largest.
    best = min((largest, *(m for m in models if m != largest)), key=cost)
    if any(count(model)[0] < BORROWED for model in (largest, *models)):
        reason = "a model has fewer than 20 examples here: judged mostly on its other tasks"
    elif best == largest:
        reason = "no smaller model is cheaper once its failures are paid for"
    else:
        reason = "cheaper than the largest model, its failures paid for"
    return {"to": best, "examples": count(best)[0], "passed": count(best)[1],
            "longest": overall[best]["longest"], "reason": reason}


def route(request: str, task: str, table: dict, rules: dict | None = None) -> dict:
    """{"to": "rule" | a model | None, "reason"}, and "rule" when one matched."""
    asked = fold(request[:PHRASE]) or fold(request)
    if not asked:
        return {"to": None, "reason": "the request holds no text"}
    for phrase, name in (rules or {}).items() if len(request) <= PHRASE else ():
        if fold(phrase) == asked:
            return {"to": "rule", "rule": name, "reason": "the whole request is a known phrase"}
    row, largest = table["tasks"].get(task), table["largest"]
    if row is None:
        return {"to": largest, "reason": "this task was never measured"}
    if row["to"] != largest and len(request) > row["longest"]:
        return {"to": largest, "reason": "longer than any request this model succeeded on"}
    return {"to": row["to"], "reason": row["reason"]}
