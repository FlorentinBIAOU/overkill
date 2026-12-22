"""Stop one user's calls at a budget, even when several start at once.

Level N0. Hold the most a call can cost BEFORE making it, then replace the hold
with the billed amount. Check and hold happen in one write transaction, so two
calls cannot both take the last of the budget. Python standard library only.

Amounts are whole numbers of the smallest unit you bill in (millionths of your
currency, say), passed as integers or strings of digits, never as floats, and
returned as strings of digits. Prices are yours: none is written here.

The caller's part:
- `user`, `call` and `cap` come from your server, never from the request body;
- put the period in `user` ("u42:2026-12") if the budget renews;
- hold a maximum, not an average: `worst_case` with the output limit you send;
- settle with 0 only if you know the call was not billed; a hold nobody settles
  stays held;
- if the database raises, do not make the call.
"""

import re
import sqlite3

MAX_AMOUNT = 10**15
PER = 1_000_000  # prices are given per this many tokens


def open_ledger(path):
    db = sqlite3.connect(path, isolation_level=None, timeout=5)
    db.execute("CREATE TABLE IF NOT EXISTS account (user TEXT PRIMARY KEY, committed INTEGER NOT NULL)")
    db.execute("CREATE TABLE IF NOT EXISTS hold (call TEXT PRIMARY KEY, user TEXT NOT NULL,"
               " amount INTEGER NOT NULL, settled INTEGER NOT NULL)")
    return db


def worst_case(input_tokens, max_output_tokens, input_price, output_price):
    """The most one call can be billed, rounded up once, after the sum."""
    total = (_amount(input_tokens) * _amount(input_price)
             + _amount(max_output_tokens) * _amount(output_price))
    return str(-(-total // PER))


def reserve(db, user, call, estimate, cap):
    estimate, cap = _amount(estimate, 1), _amount(cap)
    _name(user), _name(call)
    with db:  # commits, or rolls back if anything raises
        db.execute("BEGIN IMMEDIATE")  # one writer at a time, from the first read on
        if db.execute("SELECT 1 FROM hold WHERE call = ?", (call,)).fetchone():
            return _answer(db, user, cap, False, "this call id was already used, nothing more is held")
        db.execute("INSERT OR IGNORE INTO account VALUES (?, 0)", (user,))
        # One conditional update: the same statement works on a database server.
        took = db.execute("UPDATE account SET committed = committed + ? WHERE user = ? AND committed + ? <= ?",
                          (estimate, user, estimate, cap)).rowcount
        if not took:
            return _answer(db, user, cap, False, "the estimate does not fit in what is left of the cap")
        db.execute("INSERT INTO hold VALUES (?, ?, ?, 0)", (call, user, estimate))
        return _answer(db, user, cap, True, "the estimate is now held")


def settle(db, call, actual):
    actual = _amount(actual)
    _name(call)
    with db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT user, amount, settled FROM hold WHERE call = ?", (call,)).fetchone()
        if row is None:
            return {"settled": False, "reason": "no hold exists for this call id"}
        user, held, settled = row
        if settled:
            return {"settled": False, "reason": "this call was already settled, the first amount stays"}
        db.execute("UPDATE account SET committed = committed - ? + ? WHERE user = ?", (held, actual, user))
        db.execute("UPDATE hold SET amount = ?, settled = 1 WHERE call = ?", (actual, call))
        over = "the billed amount is above the amount that was held"
        return {"settled": True, "reason": over if actual > held else "the hold was replaced by the billed amount"}


def spent_or_held(db, user):
    row = db.execute("SELECT committed FROM account WHERE user = ?", (user,)).fetchone()
    return str(row[0] if row else 0)


def _answer(db, user, cap, allowed, reason):
    return {"allowed": allowed, "remaining": str(cap - int(spent_or_held(db, user))), "reason": reason}


def _amount(value, least=0):
    if isinstance(value, str) and re.fullmatch(r"[0-9]{1,16}", value):
        value = int(value)
    if type(value) is not int or not least <= value <= MAX_AMOUNT:
        raise ValueError(f"expected a whole number from {least} to {MAX_AMOUNT}, got {value!r:.40}")
    return value


def _name(value):
    if not isinstance(value, str) or not 0 < len(value) <= 200:
        raise ValueError("user and call ids are strings of 1 to 200 characters")
