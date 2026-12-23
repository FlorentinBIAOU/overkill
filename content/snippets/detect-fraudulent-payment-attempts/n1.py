"""
Score an order with a small model trained on your own past frauds, then weigh
the score against what each mistake costs.

Rung N1. Six numbers per order: the four counts of N0, the amount divided by
the shop's usual amount, and whether the account is new. A logistic regression
gives each a weight, and returns the probability that the order is a fraud.

Frauds are rare, and that sets two traps. A model that flags nothing is right
nearly every time, so accuracy says nothing. And the usual remedy, giving
frauds and honest orders the same total weight, inflates the scores: they are
no longer probabilities, and comparing them with your costs stops making sense.
So no reweighting here. The threshold moves instead, order by order.

An order goes to "verify" when what you expect to lose by letting it through
exceeds what you expect to lose by bothering an honest buyer. Both amounts are
yours, in the smallest unit of your currency. Count the dispute fee in the
loss: with a free order and no fee, there would be nothing to lose.

"not-scored" is not "honest": the order, or one of the two amounts, held a
missing or unusable number. Decide beforehand what happens then.

Training wants at least fifty confirmed frauds, a rule of thumb rather than a
guarantee. A dispute can come months after the order: leave out orders too
recent to have been disputed, or the model learns that they were honest.
Test it on orders later than the ones it learnt from.
"""

import math
from numbers import Real

from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

FEATURES = (
    "cards_on_account",
    "accounts_on_card",
    "declines_on_card",
    "declined_cards_on_ip",
    "amount_ratio",
    "new_account",
)
MIN_FRAUDS = 50


def vector(order: dict):
    """Logarithms, so that forty cards do not weigh ten times as much as four."""
    values = [order.get(name) for name in FEATURES] if isinstance(order, dict) else [None]
    if any(not isinstance(v, Real) or not 0 <= v < 1e12 for v in values):
        return None
    return [math.log1p(v) for v in values]


def train(orders: list, frauds: list):
    """`frauds` holds one true or false per order, in the same order."""
    rows = [vector(order) for order in orders]
    if len(rows) != len(frauds) or None in rows:
        raise ValueError("every order needs a label and six non-negative numbers")
    labels = [bool(fraud) for fraud in frauds]
    if min(sum(labels), len(labels) - sum(labels)) < MIN_FRAUDS:
        raise ValueError("too few frauds, or too few honest orders, to train on")
    model = make_pipeline(StandardScaler(), LogisticRegression(C=1.0, tol=1e-8, max_iter=1000))
    return model.fit(rows, labels)


def amount(value) -> bool:
    """A positive number: not text, not a missing value, not a boolean."""
    return isinstance(value, Real) and not isinstance(value, bool) and 0 < value < 1e15


def decide(model, order: dict, loss_if_fraud: int, cost_of_verifying: int) -> dict:
    """Never raises on an order or an amount: what cannot be scored says so."""
    row = vector(order)
    if row is None or not amount(loss_if_fraud) or not amount(cost_of_verifying):
        return {"status": "not-scored", "probability": None}
    p = float(model.predict_proba([row])[0][1])
    risky = p * loss_if_fraud > (1 - p) * cost_of_verifying
    return {"status": "verify" if risky else "no-signal", "probability": p}
