"""
Products bought together, counted from your own orders.

Rung N0. Standard library, deterministic, built offline for the whole
catalogue: viewing a product is then a lookup, not a computation.

For a viewed product A and a companion B:
  together    orders holding both
  support     together / all orders
  confidence  together / orders holding A
  lift        confidence / share of all orders holding B; 1 means chance
A companion needs `min_together` orders and a lift of `min_lift`, and is ranked
by `together`. The first rule drops pairs seen too few times, the second the
carrier bag that sits in every basket. Both defaults are starting points,
not constants of nature: read the reasons on your own catalogue.

Pass every order, single-product ones included: they are the evidence that a
product is often bought alone. A product repeated in one order counts once.
Orders over `max_products` distinct products are left out and listed.

`catalogue` maps each id to {"group": parent product, "available": bool}, both
optional. Nothing outside it is suggested, nor anything unavailable, nor
another reference of the viewed product's group; one suggestion per group.
Ids are compared after NFC and trimming, case kept. Variants are counted
separately: their orders are not pooled under the parent product.

What it cannot see: a purchase made in a later order, a season (the whole
period is the yardstick for lift), and whether two things work together.
"""

import unicodedata
from collections import Counter, defaultdict
from itertools import combinations

BLANKS = " \t\r\n\xa0\N{NARROW NO-BREAK SPACE}\N{ZERO WIDTH NO-BREAK SPACE}"


def clean_id(value) -> str:
    if not isinstance(value, str):
        raise TypeError("product ids must be strings")
    return unicodedata.normalize("NFC", value).strip(BLANKS)


def read_catalogue(catalogue: dict) -> dict:
    products = {}
    for raw, entry in catalogue.items():
        key = clean_id(raw)
        if not key or key in products:
            raise ValueError("blank or duplicate product id in the catalogue")
        available = entry.get("available", True)
        if not isinstance(available, bool):
            raise TypeError("available must be true or false")
        group = clean_id(entry.get("group") or "")
        # A product without a group is a group of its own.
        products[key] = (("group", group) if group else ("id", key), available)
    return products


def count(baskets, max_products: int):
    alone, pairs, skipped, orders = Counter(), defaultdict(Counter), [], 0
    for index, basket in enumerate(baskets):
        if isinstance(basket, str):
            raise TypeError("an order is a list of product ids, not a string")
        items = {clean_id(item) for item in basket} - {""}
        if not items or len(items) > max_products:
            skipped.append({"basket": index, "why": "too many products" if items else "no product"})
            continue
        orders += 1
        alone.update(items)
        for a, b in combinations(items, 2):
            pairs[a][b] += 1
            pairs[b][a] += 1
    return alone, pairs, skipped, orders


def build_table(baskets, catalogue, *, k=3, min_together=5, min_lift=1.5, max_products=200):
    """`{"orders": n, "skipped": [...], "products": {id: row}}`; row has suggestions or a reason."""
    if k < 1 or min_together < 1:
        raise ValueError("k and min_together start at 1")
    products = read_catalogue(catalogue)
    alone, pairs, skipped, orders = count(baskets, max_products)

    def row(a):
        seen = alone[a]
        if seen < min_together:
            return [], "fewer orders than min_together hold this product"
        kept = [(b, n) for b, n in pairs.get(a, {}).items() if n >= min_together]
        if not kept:
            return [], "no other product shares min_together orders with it"
        kept = [(b, n) for b, n in kept if n * orders >= min_lift * seen * alone[b]]
        if not kept:
            return [], "no companion reaches min_lift"
        chosen, groups = [], {products[a][0]}
        for b, n in sorted(kept, key=lambda p: (-p[1], alone[p[0]], p[0])):
            group, available = products.get(b, (None, False))
            if not available or group in groups:
                continue
            groups.add(group)
            figures = {"support": n / orders, "confidence": n / seen, "lift": n * orders / (seen * alone[b])}
            chosen.append({"id": b, "together": n} | {key: round3(value) for key, value in figures.items()})
        if not chosen:
            return [], "every companion left is unavailable, unlisted or of the same group"
        return chosen[:k], None

    table = {}
    for a in products:
        suggestions, reason = row(a)
        table[a] = {"orders": alone[a], "suggestions": suggestions, "reason": reason}
    return {"orders": orders, "skipped": skipped, "products": table}


def round3(value: float) -> float:
    return int(value * 1000 + 0.5) / 1000


def for_product(report: dict, viewed: str) -> dict:
    """What to show on the page of `viewed`."""
    missing = {"orders": 0, "suggestions": [], "reason": "not in the catalogue"}
    return report["products"].get(clean_id(viewed), missing)
