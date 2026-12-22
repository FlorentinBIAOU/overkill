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

Before comparing, results lose what VOLATILE lists: the run times that the
tools named there print in their usual summary, a time such as 22:04:03 opening a
log line that carries a level or a failure, the address of a Python object. So
"3 failed in 0.42s" matches "3 failed in 0.39s". This errs both ways. Any other
value that changes on each call, such as a request number or a date inside the
text, hides the loop: only the cap stops it, until you add its pattern to
"volatile". And when one of the listed values is the only sign of progress, as in
"10:00:00 INFO row imported", the run is stopped by mistake: remove the pattern,
or name the tool in "patience".

An agent that rewords its arguments at each try, or inserts a different step
between repeats, is not seen either. "No loop found" never means "making progress".

Pass JSON-like values: what comes from a model or a tool call over JSON.
"""

import json
import re

MAX_STEPS = 50
REPEATS = 3
MAX_PERIOD = 5

STAMP = r"(?:[0-9]{4}[-/][0-9]{2}[-/][0-9]{2}[T ])?[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.,][0-9]+)?(?:Z|[+-][0-9]{2}:?[0-9]{2})?"
RUN_TIME = r"(?:[0-9]+[.][0-9]+ ?(?:seconds?|m?s)|[0-9]+ ?ms)"
# What changes from one run to the next without meaning anything changed. Text
# in a capturing group is kept, the rest of the match is blanked. Lines are matched
# one by one: "^" and "$" are the ends of a line.
VOLATILE = [
    # log line
    rf'^(\[?){STAMP}(?=.*\b(?:DEBUG|INFO|WARN|WARNING|ERROR|FATAL|[Ee]rror|[Ff]ailed|[Rr]efused|[Dd]enied|timed out)\b)',
    # wget
    rf'^(--){STAMP}(?=--)',
    # Python object
    r'( at )0x[0-9a-fA-F]+(?=>)',
    # node --test
    r'(duration_ms"?:? ?)[0-9.]+',
    # unittest
    rf'^(Ran [0-9]+ tests? in ){RUN_TIME}',
    # pytest
    r'([0-9] (?:passed|failed|skipped|deselected|xfailed|xpassed|warnings?|errors?) in )[0-9.]+s(?: \([0-9:]+\))?',
    # go test, Jest, Vitest
    rf'^( *(?:[✓✔✕×✖❯]|ok|PASS|FAIL|--- [A-Z]+:)(?:[ \t].*)?)[ \t]\(?{RUN_TIME}\)?$',
    # Mocha
    r'^( *[0-9]+ passing )\([0-9]+(?:ms|s|m)\)',
    # Jest, Vitest, PHPUnit
    rf'^( *(?:Time:|Duration) +)(?:{RUN_TIME}|[0-9:]+[.][0-9]+)(?:, estimated [0-9]+ s| \((?:transform|import|setup|collect|tests|environment|prepare|worker) .*\))?',
    # Vitest
    r'^( *Start at +)[0-9:]+$',
    # Maven
    rf'(Time elapsed: |Total time: +)[0-9.:]+ (?:s|min)|(Finished at: ){STAMP}',
    # RSpec, Cargo, Vite
    rf'^([^\w\n]{{0,4}}(?:Finished|Done|built)(?: .*)? in |.*; finished in )(?:[0-9]+ minutes? )?{RUN_TIME}(?: \(files took .*\))?',
    # Gradle, npm
    r'^((?:BUILD [A-Z]+|up to date.*|added .*) in )(?:[0-9]+m )?[0-9]+m?s',
    # curl
    r'((?:timed out|port [0-9]+) after )[0-9]+ (?:ms|milliseconds)',
    # shell
    r'^((?:real|user|sys)\s)[0-9]+m[0-9.]+s',
]


def check(steps, max_steps=MAX_STEPS, repeats=REPEATS, patience=None, volatile=VOLATILE) -> dict:
    """
    Return {"decision": "continue" | "stop", "reason", "cycle", "repeats"}.

    "steps" is the run so far, oldest first: {"tool", "args", "result"}.
    "patience" maps a tool name to the identical repeats it is allowed to reach.
    "volatile" lists the regular expressions of what to blank in results.
    "cycle" is the length of the block that repeats, None without a loop.
    """
    if not steps:
        return _answer("continue", "there is no step yet")
    patience = patience or {}
    pattern = re.compile("|".join(volatile), re.MULTILINE)
    for period in range(1, MAX_PERIOD + 1):
        if len(steps) < period:
            break
        block = steps[-period:]
        try:
            wanted = max(patience.get(step["tool"], repeats) for step in block)
            tail = steps[-period * wanted:]
            if len(tail) < period * wanted:
                continue
            keys = [_key(step, pattern) for step in tail]
        except (KeyError, TypeError, ValueError, RecursionError):
            return _answer("stop", "a step cannot be read")
        if keys == keys[-period:] * wanted:
            reason = ("the same call keeps giving the same result, apart from the values listed as volatile" if period == 1
                      else "the same calls and results keep coming back, apart from the values listed as volatile")
            return _answer("stop", reason, period, wanted)
    if len(steps) >= max_steps:
        return _answer("stop", "the step cap is reached")
    return _answer("continue", "no repeat long enough at the end of the run")


def _key(step, pattern) -> tuple:
    if not isinstance(step["tool"], str):
        raise TypeError("a step needs a tool name")
    result = _text(_blank(step.get("result"), pattern))
    return step["tool"], _text(step.get("args")), _blank(result, pattern)


def _blank(value, pattern):
    """Blank each text inside the value, where a line still starts and ends as printed."""
    if isinstance(value, str):
        return pattern.sub(lambda found: "".join(found.groups("")), value)
    if isinstance(value, dict):
        return {name: _blank(item, pattern) for name, item in value.items()}
    return [_blank(item, pattern) for item in value] if isinstance(value, list) else value


def _text(value) -> str:
    return json.dumps(value, sort_keys=True, ensure_ascii=False, default=str)


def _answer(decision: str, reason: str, cycle=None, repeats=None) -> dict:
    return {"decision": decision, "reason": reason, "cycle": cycle, "repeats": repeats}
