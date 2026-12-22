"""
Decide whether an agent that keeps calling tools should be stopped.

Rung N0. Call check() after each tool call with the steps so far, each one a
tool name, its arguments and what came back. Two rules stop the run. The same
block of steps, one to MAX_PERIOD long, ends the history REPEATS times in a
row, with the same arguments and the same results: a loop. Or the run reaches
max_steps, whatever it was doing: the cap your framework already offers, kept
here as the net under the first rule.

A retry passes because the result is part of the comparison: two identical
failures followed by a success are not three identical steps. Waiting on a job
is different, the answer stays "pending" for a while, so name those tools in
"patience" with the number of identical answers you accept. Same for a tool
that answers "ok" to a repeated action, such as scrolling.

Timestamps, clock times, UUIDs, memory addresses and run durations are blanked
in results before comparing, so "3 failed in 0.42s" matches "3 failed in
0.39s". Any other value that changes on each call, such as a request number in
a format of your own, hides the loop from the first rule: only the cap stops it.
So does an agent that rewords its arguments at each try, or one that inserts a
different step between repeats. "No loop found" never means "making progress".

Pass JSON-like values: what comes from a model or a tool call over JSON.
"""

import json
import re

MAX_STEPS = 50
REPEATS = 3
MAX_PERIOD = 5

# What changes from one run to the next without meaning anything changed.
VOLATILE = re.compile(
    r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}"
    r"|[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:[.,][0-9]+)?)?(?:Z|[+-][0-9]{2}:?[0-9]{2})?"
    r"|(?<![0-9:])[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.,][0-9]+)?(?![0-9:])"
    r"|(?<= at )0x[0-9a-fA-F]+"
    r"|(?<=duration_ms )[0-9]+(?:\.[0-9]+)?"
    r"|(?<=duration_ms: )[0-9]+(?:\.[0-9]+)?"
    r"|(?<= in )[0-9]+(?:\.[0-9]+)? ?m?s(?![a-zA-Z])"
    r"|\([0-9]+(?:\.[0-9]+)?ms\)"
)


def check(steps, max_steps=MAX_STEPS, repeats=REPEATS, patience=None) -> dict:
    """
    Return {"decision": "continue" | "stop", "reason", "cycle", "repeats"}.

    "steps" is the run so far, oldest first: {"tool", "args", "result"}.
    "patience" maps a tool name to the identical repeats it is allowed to reach.
    "cycle" is the length of the block that repeats, None without a loop.
    """
    if not steps:
        return _answer("continue", "there is no step yet")
    patience = patience or {}
    for period in range(1, MAX_PERIOD + 1):
        if len(steps) < period:
            break
        block = steps[-period:]
        try:
            wanted = max(patience.get(step["tool"], repeats) for step in block)
            tail = steps[-period * wanted:]
            if len(tail) < period * wanted:
                continue
            keys = [_key(step) for step in tail]
        except (KeyError, TypeError, ValueError, RecursionError):
            return _answer("stop", "a step cannot be read")
        if keys == keys[-period:] * wanted:
            reason = ("the same call gave the same result again and again" if period == 1
                      else "the same sequence of calls and results keeps coming back")
            return _answer("stop", reason, period, wanted)
    if len(steps) >= max_steps:
        return _answer("stop", "the step cap is reached")
    return _answer("continue", "no repeat long enough at the end of the run")


def _key(step) -> tuple:
    if not isinstance(step["tool"], str):
        raise TypeError("a step needs a tool name")
    result = step.get("result")
    if not isinstance(result, str):
        result = _text(result)
    return step["tool"], _text(step.get("args")), VOLATILE.sub("~", result)


def _text(value) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=False, default=str)


def _answer(decision: str, reason: str, cycle=None, repeats=None) -> dict:
    return {"decision": decision, "reason": reason, "cycle": cycle, "repeats": repeats}
