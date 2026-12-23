"""
Match bank operations with ledger entries, and report what cannot be decided.

Rung N0. Amounts are read from text into integer cents, never into a floating
point number. Money in is positive on BOTH sides: turn the debit and credit
columns of the ledger into that sign before calling.

Rows are dicts of strings: `id`, `date` (YYYY-MM-DD), `amount` ("1234.56",
"-1 234,56", "1.234,56"), and optionally `label` (statement), `ref` (ledger)
and `currency` (both sides or neither). A row that cannot be read is listed in
`rejected` (side and row number) and the others go on.

Each operation gets one status:
  matched_by_reference  its label quotes the `ref` of the one entry that fits;
  matched_by_amount     one entry has this amount within the window and no other
                        operation can take it. Nothing says it is the same deal;
  proposed              one group of 2 to 4 entries adds up: confirm it;
  ambiguous             several answers fit: they are listed (20 at most);
  review                the label quotes a reference that does not fit;
  unmatched             looked for, not found;
  not_searched          more than 30 entries to combine, or 2,000,000 groups
                        already tried: NOT looked for.

What this does not do:
  - an amount and a date do not say who paid: an entry missing from the ledger
    lets another one of the same amount take its place;
  - groups are not tried when a single entry already has the amount;
  - several operations paying one entry (instalments) are not searched;
  - bank fees or an exchange difference leave the pair apart: exact cents only;
  - a quoted `ref` reserves its entry: no other operation takes it;
  - a ledger whose signs are reversed matches nothing, and is not diagnosed;
  - a `ref` under four letters or digits is ignored, and so is one the label
    writes differently (F20260142 for F-2026-0142);
  - a cheque cashed later than the window is reported, not matched.
"""

import re
from collections import Counter
from datetime import date
from itertools import combinations
from math import comb

# "12,500" is refused: two decimals at most. A dot or comma between thousands is
# read only when the other one follows as the decimal mark.
AMOUNT = re.compile(r"([+−-]?)([0-9]{1,3}(?:\.[0-9]{3})+(?=,)|[0-9]{1,3}(?:,[0-9]{3})+(?=\.)"
                    r"|[0-9]{1,3}(?:[ '][0-9]{3})+|[0-9]+)(?:[.,]([0-9]{1,2}))?")
SPACES = re.compile("[\xa0\N{THIN SPACE}\N{NARROW NO-BREAK SPACE}\t\r\n]")


def cents(text):
    found = isinstance(text, str) and AMOUNT.fullmatch(SPACES.sub(" ", text).strip(" "))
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
            continue
        kept[key] = {"id": key, "day": day, "amount": amount, "label": row.get("label"),
                     "ref": row.get("ref"), "currency": str(row.get("currency") or "").strip().upper()}
    return list(kept.values())


def reconcile(statement, ledger, *, window_days=5):
    """Pair `statement` operations with `ledger` entries; see the module docstring."""
    rejected = []
    operations, entries = read(statement, "statement", rejected), read(ledger, "ledger", rejected)
    refs, by_day = {}, {}
    for e in entries:
        if len("".join(words(e["ref"]))) >= 4:
            refs.setdefault(tuple(words(e["ref"])), []).append(e["id"])
        by_day.setdefault(e["day"], []).append(e)
    for op in operations:
        w = words(op["label"])
        op["cited"] = {i for n in {len(r) for r in refs} for at in range(len(w) - n + 1)
                       for i in refs.get(tuple(w[at:at + n]), ())}
    # A quoted entry is left to the operations that quote it.
    quoted = set().union(*(op["cited"] for op in operations))
    budget, tried = 2_000_000, []
    for op in operations:
        cited, amount, day = op["cited"], op["amount"], op["day"]
        near = [e for d in range(day - window_days, day + window_days + 1) for e in by_day.get(d, ())
                if e["currency"] == op["currency"] and (e["id"] in cited or e["id"] not in quoted)]
        same = {e["id"] for e in near if e["amount"] == amount}
        found = [[i] for i in sorted(same) if not cited or (i in cited and cited <= same)]
        searched = True
        if not found:
            pool = [e for e in near if 0 < e["amount"] * amount and abs(e["amount"]) < abs(amount)]
            tries = sum(comb(len(pool), k) for k in (2, 3, 4))
            searched = len(pool) <= 30 and tries <= budget
            if searched:
                budget -= tries
                found = [[e["id"] for e in group] for k in (2, 3, 4) for group in combinations(pool, k)
                         if sum(e["amount"] for e in group) == amount and cited <= {e["id"] for e in group}]
        tried.append((op, found, searched))
    claims = Counter(i for _, found, _ in tried for i in {i for group in found for i in group})
    done, taken = [], set()
    for op, found, searched in tried:
        alone = len(found) == 1 and all(claims[i] == 1 for i in found[0])
        status = ("proposed" if alone else "ambiguous") if found else (
            "not_searched" if not searched else "review" if op["cited"] else "unmatched")
        if alone and len(found[0]) == 1:
            status = "matched_by_reference" if op["cited"] else "matched_by_amount"
            taken.add(found[0][0])
        done.append({"id": op["id"], "status": status, "entries": found[:20]})

    return {"operations": done, "open_entries": [e["id"] for e in entries if e["id"] not in taken], "rejected": rejected}
