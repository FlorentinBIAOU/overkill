"""
Warn before an item runs out: reorder point and safety stock.

Rung N0. Standard library only.

reorder point = average daily sales x lead time + safety stock, with the safety
stock of the textbook formula for variable demand and variable lead time:
z x sqrt(lead x sd_sales^2 + (rate x sd_lead)^2). It assumes both are roughly
normal and independent; z = 1.65 aims at about 95 % of replenishment cycles
without a shortage under those assumptions, not on your shelf.

days: one entry per calendar day, oldest first, ending yesterday:
{"day": "2026-11-30", "sold": 3, "left": 12} (left = stock at closing). That the
last day really is yesterday is not checked. Only the last 56 entries are read.
Add "skip": True to a day that says nothing about ordinary demand: a promotion,
a holiday, a one-off closure. A day closed every week can be left at zero sales
or marked "skip": marked so three weeks out of four or more, it counts as a day
without sales, since lead times run through it. If the shelf is empty on that
day, mark it: unmarked, it would be read as a shortage. Marked inside a long
closure too, those days lower the average a little.
lead_days: calendar days, closed ones included, taken by past deliveries (one
value if that is all you have; then its variation counts as zero). If you only
order on fixed days, add the wait to each value.
on_order: [{"qty": 24, "due_in_days": 3}], in calendar days, today being the
first. A late order (negative) is counted apart and not trusted.

rate and cover_days are averages over calendar days, open or not. Only the wait
for an open order is added up day by day, with the usual sales of each weekday.

One very large sale among small ones inflates the safety stock, and so the
reorder point: mark that day "skip" if it will not come back.

A day with nothing sold and nothing left is not a day with no demand: it is
ignored. A day that sold out during the day is kept, although demand was
probably higher. A recorded stock that is simply wrong is believed: only a
sudden stop in sales is flagged. The result is a number of days, never a date,
and a status that says when the data is not enough. One unreadable line stops
the whole item, a negative sale (a return) included: « bad_line » counts from 1.
"""

import math
from collections import Counter
from datetime import date
from statistics import fmean, stdev

WINDOW = 56
MIN_DAYS = 28
HAIR = 1e-12  # sales by weight: 7 / 0.7 has to give 10 days, whatever the last binary digit says


def _number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and -1e12 < value < 1e12


def _read(line):
    """(day number, sold, left, skip), or None when the line cannot be trusted."""
    try:
        day, sold, left = date.fromisoformat(line["day"]), line["sold"], line["left"]
    except (TypeError, KeyError, ValueError):
        return None
    if not (str(day) == line["day"] and _number(sold) and _number(left) and sold >= 0 and left >= 0):
        return None
    return day.toordinal(), sold, left, line.get("skip") is True


def check_stock(days, stock, lead_days, on_order=(), z=1.65):
    if not (_number(z) and z >= 0):
        raise ValueError("z must be a number, zero or more")
    if not all(_number(v) and v >= 0 for v in lead_days):
        raise ValueError("lead_days must be numbers of days, zero or more")
    if not all(_number(o.get("qty")) and o["qty"] > 0 and _number(o.get("due_in_days")) for o in on_order):
        raise ValueError("each open order needs a positive qty and a due_in_days")
    out = {"status": "", "reason": "", "bad_line": None, "usable_days": 0, "rate": None, "reorder_point": None,
           "cover_days": None, "late_orders": sum(o["due_in_days"] < 0 for o in on_order)}

    def say(status, reason, line=None):
        return {**out, "status": status, "reason": reason, "bad_line": line}

    if not _number(stock):
        return say("bad_data", "stock is missing or is not a number")
    if stock < 0:
        return say("bad_data", "recorded stock is negative: count the shelf")
    if stock == 0:
        return say("out_of_stock", "nothing left on the shelf")
    lines = [_read(line) for line in days[-WINDOW:]]
    first = len(days) - len(lines) + 1
    if None in lines:
        return say("bad_data", "a history line is not a day with its sales and closing stock", first + lines.index(None))
    gap = next((i for i in range(1, len(lines)) if lines[i][0] - lines[i - 1][0] != 1), None)
    if gap:
        return say("bad_data", "a day is missing from the history or out of order", first + gap)
    kept = [(day, sold) for day, sold, left, skip in lines if not skip and (sold > 0 or left > 0)]
    sales = [sold for _, sold in kept]
    out["usable_days"] = len(sales)
    if len(sales) < MIN_DAYS:
        return say("not_enough_data", "fewer than 28 usable days of sales")
    if not any(sales):
        return say("not_enough_data", "no sale on any usable day")
    quiet = next(i for i, sold in enumerate(reversed(sales)) if sold > 0)
    before = sales[: len(sales) - quiet]
    # Would this many days without a sale be a fluke for this item? Under 1 %: say so.
    if quiet >= 3 and (before.count(0) / len(before)) ** quiet < 0.01:
        return say("check_shelf", "no sale lately on an item that usually sells: count the shelf")
    if not lead_days:
        return say("not_enough_data", "no supplier lead time given")
    # Skipped with no sale on the same weekday, three weeks out of four: closed every week, so a day at zero.
    shut = Counter(day % 7 for day, sold, _, skip in lines if skip and sold == 0)
    kept += [(day, 0) for day, _, _, skip in lines if skip and shut[day % 7] >= 0.75 * len(lines) / 7]
    sales = [sold for _, sold in kept]
    rate, lead = fmean(sales), fmean(lead_days)
    spread = stdev(lead_days) if len(lead_days) > 1 else 0.0
    safety = z * math.sqrt(lead * stdev(sales) ** 2 + (rate * spread) ** 2)
    point = math.ceil((rate * lead + safety) * (1 - HAIR))
    out.update(rate=math.floor((rate * 100 + 0.5) * (1 + HAIR)) / 100, reorder_point=point,
               cover_days=math.floor(stock / rate * 10 * (1 + HAIR)) / 10)
    coming = sorted((o["due_in_days"], o["qty"]) for o in on_order if o["due_in_days"] >= 0)
    if (stock + sum(qty for _, qty in coming)) * (1 - HAIR) <= point:
        return say("order_now", "stock and open orders are at or below the reorder point")
    today, available = lines[-1][0] + 1, stock
    usual = [fmean([sold for day, sold in kept if (day - today - i) % 7 == 0] or sales) for i in range(7)]
    for due, qty in coming:
        weeks, rest = divmod(math.ceil(due), 7)
        if available < (weeks * sum(usual) + sum(usual[:rest])) * (1 - HAIR):
            return say("short_before_delivery", "stock runs out before an open order arrives, at the usual weekday sales")
        available += qty
    return say("ok", "above the reorder point at the average rate")
