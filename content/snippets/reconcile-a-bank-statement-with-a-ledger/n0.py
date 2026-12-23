"""
Match bank operations with ledger entries, and report what cannot be decided.

Rung N0. Amounts are read from text into integer cents, never into a floating
point number. Money in is positive on BOTH sides: turn the debit and credit
columns of the ledger into that sign before calling.

Rows are dicts of strings: `id`, `date` (YYYY-MM-DD), `amount` ("1234.56",
"-1 234,56", "1.234,56"), and optionally `label` (statement), `ref` (ledger)
and `currency` (both sides or neither). A row that cannot be read is listed in
`rejected` (side and row number) and the others go on.

Each operation gets one status, the `entries` that fit it, and its `rivals`: the
other operations that could use one of those entries. Twenty of each at most.
  matched_by_reference  its label quotes the `ref` of the one entry that fits;
  matched_by_amount     one free entry has this amount within the window. Nothing
                        says it is the same deal;
  proposed              one group of 2 to 4 entries adds up: confirm it;
  contested             one answer fits, but a rival could use part of it;
  ambiguous             several answers fit: they are listed;
  review                the label quotes a reference, and nothing that fits holds
                        every entry it quotes;
  unmatched             no free entry within the window has this amount, and no group
                        of 2 to 4 of its sign adds up to it. Free: in the same
                        currency, and not quoted by another operation;
  not_searched          more than 30 entries to combine, or 2,000,000 groups
                        already tried: NOT looked for.

An exact amount outranks a group. A matched operation can therefore have rivals:
they hold the same entry in a group, and are listed as contested or ambiguous.
Read those pairs first. Two operations of the same amount never outrank each other.

What this does not do:
  - an amount and a date do not say who paid: an entry missing from the ledger
    lets another one of the same amount take its place;
  - the window is 5 days either side unless you pass another: an invoice paid at
    30 days is out of it, and so is a cheque cashed late. Reported, not matched;
  - a group never mixes signs: a transfer net of a credit note (1000.00 and
    -100.00 paid as 900.00) or of a card fee is not looked for, and comes out
    `unmatched`, or `review` when it quotes them;
  - groups are not tried when a single entry already has the amount;
  - several operations paying one entry (instalments) are not searched;
  - bank fees or an exchange difference leave the pair apart: exact cents only;
  - a quoted `ref` reserves its entry: no other operation takes it;
  - a ledger whose signs are reversed matches nothing, and is not diagnosed;
  - a `ref` under four letters or digits is ignored, and so is one the label
    writes differently (F20260142 for F-2026-0142).
"""

import re
from datetime import date
from itertools import combinations
from math import comb

# "12,500" is refused: two decimals at most. A dot or comma between thousands is
# read only when the other one follows as the decimal mark.
AMOUNT = re.compile(r"([+−-]?)([0-9]{1,3}(?:\.[0-9]{3})+(?=,)|[0-9]{1,3}(?:,[0-9]{3})+(?=\.)"
                    r"|[0-9]{1,3}(?:[ '][0-9]{3})+|[0-9]+)(?:[.,]([0-9]{1,2}))?")


def cents(text):
    found = isinstance(text, str) and AMOUNT.fullmatch(re.sub("[\xa0\N{THIN SPACE}\N{NARROW NO-BREAK SPACE}\t\r\n]", " ", text).strip(" "))
    if not found:
        return None
    sign, units, part = found.groups(default="")
    units = re.sub("[^0-9]", "", units)
    value = int(units) * 100 + int(part.ljust(2, "0")) if len(units) <= 12 else None
    return -value if sign not in ("", "+") and value else value


def words(text):
    return re.findall("[0-9A-Z]+", text.upper()) if isinstance(text, str) else []


def day_number(text):
    try:  # 2026-02-30 is not a date
        return re.fullmatch("20[0-9]{2}-[0-9]{2}-[0-9]{2}", str(text)) and date.fromisoformat(text).toordinal()
    except ValueError:
        return None


def read(rows, side, rejected):
    kept = {}
    for index, row in enumerate(rows):
        row = row if isinstance(row, dict) else {}
        key, day, amount = row.get("id"), day_number(row.get("date")), cents(row.get("amount"))
        if not isinstance(key, str) or not key or key in kept or not day or amount is None:
            rejected.append({"side": side, "row": index})
        else:
            kept[key] = {"id": key, "day": day, "amount": amount, "label": row.get("label"),
                         "ref": row.get("ref"), "currency": str(row.get("currency") or "").strip().upper()}
    return list(kept.values())


def reconcile(statement, ledger, *, window_days=5):
    """Pair `statement` operations with `ledger` entries; see the module docstring."""
    rejected, refs, by_day, claims, taken = [], {}, {}, {}, set()
    operations, entries = read(statement, "statement", rejected), read(ledger, "ledger", rejected)
    for e in entries:
        if len("".join(words(e["ref"]))) >= 4:
            refs.setdefault(tuple(words(e["ref"])), []).append(e["id"])
        by_day.setdefault(e["day"], []).append(e)
    for op in operations:
        w = words(op["label"])
        op["cited"] = frozenset(i for n in {len(r) for r in refs} for at in range(len(w) - n + 1)
                                for i in refs.get(tuple(w[at:at + n]), ()))
    # A quoted entry is left to the operations that quote it.
    quoted = set().union(*(op["cited"] for op in operations))
    budget, tried, done, known = 2_000_000, [], [], {}  # known: identical operations share one search
    for op in operations:
        key = cited, amount, day, currency = op["cited"], op["amount"], op["day"], op["currency"]
        found, searched = known.get(key), True
        if not found:
            near = [e for d in range(day - window_days, day + window_days + 1) for e in by_day.get(d, ())
                    if e["currency"] == currency and (e["id"] in cited or e["id"] not in quoted)]
            same = {e["id"] for e in near if e["amount"] == amount}
            found = known[key] = [[i] for i in sorted(same) if not cited or (i in cited and cited <= same)]
        if not found:
            pool = [e for e in near if 0 < e["amount"] * amount and abs(e["amount"]) < abs(amount)]
            tries = sum(comb(len(pool), k) for k in (2, 3, 4))
            searched = len(pool) <= 30 and tries <= budget
            if searched:
                budget -= tries
                found = [[e["id"] for e in group] for k in (2, 3, 4) for group in combinations(pool, k)
                         if sum(e["amount"] for e in group) == amount and cited <= {e["id"] for e in group}]
        tried.append((op, found, searched))
    for op, found, _ in tried:  # claims: the operations that could use each entry
        for i in {i for group in found for i in group}:
            claims.setdefault(i, []).append(op)
    for op, found, searched in tried:
        rivals = dict.fromkeys(o["id"] for group in found[:20] for i in group for o in claims[i][:21] if o is not op)
        # An exact amount outranks a group: only another operation of the same amount disputes it.
        exact = len(found) == 1 and len(found[0]) == 1 and sum(o["amount"] == op["amount"] for o in claims[found[0][0]]) == 1
        status = ("ambiguous" if len(found) > 1 else "contested" if rivals else "proposed") if found else (
            "not_searched" if not searched else "review" if op["cited"] else "unmatched")
        if exact:
            status = "matched_by_reference" if op["cited"] else "matched_by_amount"
            taken.add(found[0][0])
        done.append({"id": op["id"], "status": status, "entries": [[*group] for group in found[:20]], "rivals": list(rivals)[:20]})

    return {"operations": done, "open_entries": [e["id"] for e in entries if e["id"] not in taken], "rejected": rejected}
