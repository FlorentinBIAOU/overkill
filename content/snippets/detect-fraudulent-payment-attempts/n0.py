"""
Count recent payment attempts before charging a card, and ask for a check
when a count is unusual.

Rung N0. Four counts over the last hour, no dependency, no training data:
different cards on one account, different accounts on one card, declines on
one card, different declined cards on one network address. Nothing here
refuses a payment. "verify" means a step more: 3-D Secure, or a human look.
Some cards do not support 3-D Secure: decide beforehand what happens then.

"no-signal" is not "honest". A stolen card that works first time leaves
nothing to count. Neither does a script that changes card, account and
address on every try, or one that waits more than an hour between tries.

The limits are starting points, not measurements. Run them over your own past
orders before turning them on. A phone operator, an office or a campus puts
many buyers behind one address, which is why only declined cards count there.
Staff keying in phone orders under one email will trip the first rule, and a
household with three accounts on one card the second. Pass `rules` to change a
limit. Raising the last one spares buyers who share an address, and flags later
somebody who opens a new account for each card.

What to pass in. "card" is the fingerprint your payment provider gives for a
card, never its number, and not a one-off payment id: that one changes on
every try and hides a card that comes back. The same card used through a phone
wallet may carry a second fingerprint. "ip" is the address your own
server saw, not one the browser can write. "at" and "now" are in seconds.
"declined" is false until the bank has answered.

The time taken grows with the list: pass the last hour only. With thousands of
attempts an hour, let your database do the counting.

"incomplete" means nothing unusual was counted, but part of the data could not
be read. "missing" lists what is unreadable on this order, "skipped" counts the
past attempts that could not be used at all, and "partial" those that lacked a
usable card, email or address.

Declines of one card at the same instant count once, since payment notices
often arrive twice. Dots inside a Gmail name are kept, so they make two accounts.
"""

import re
import unicodedata

WINDOW = 3600  # seconds
DECADE = 315_360_000  # seconds

# (rule, group attempts by, count different, only declined ones, limit)
RULES = (
    ("cards-per-account", "email", "card", False, 4),
    ("accounts-per-card", "card", "email", False, 3),
    ("declines-per-card", "card", "at", True, 4),
    ("declined-cards-per-ip", "ip", "card", True, 5),
)

BLANK = re.compile("[\\s\\x00-\\x1f\\x7f-\\x9f\N{ZERO WIDTH SPACE}-\N{ZERO WIDTH JOINER}\N{ZERO WIDTH NO-BREAK SPACE}]+")
CARD_NUMBER = re.compile(r"[0-9]([.-]?[0-9]){13,18}")
EMAIL = re.compile(r"([^@+<>,;]+)(?:\+[^@<>,;]*)?@([^@<>,;]+)")
# Your own proxy or a home network: every buyer would share it.
PRIVATE = re.compile(
    r"(0|10|127|169\.254|192\.168|172\.(1[6-9]|2[0-9]|3[01])|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7]))\."
)


def clean(value) -> str:
    return BLANK.sub("", unicodedata.normalize("NFKC", value)) if isinstance(value, str) else ""


def card_key(value):
    """Fourteen to nineteen digits look like a card number: not used, nor returned."""
    text = clean(value)
    return None if not text or CARD_NUMBER.fullmatch(text) else text


def email_key(value):
    """Same mailbox, same key: "Awa+promo@shop.example" is "awa@shop.example"."""
    found = EMAIL.fullmatch(clean(value).lower())
    return f"{found[1]}@{found[2]}" if found else None


def ip_key(value):
    """An IPv4 address, or the /64 network of an IPv6 one: one line often holds a whole /64."""
    text = re.sub(r"^::ffff:(?=[0-9]+\.)", "", clean(value).lower())
    if re.fullmatch(r"[0-9]{1,3}(\.[0-9]{1,3}){3}", text):
        return None if PRIVATE.match(text) else text
    if not re.fullmatch(r"[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,8}", text):
        return None
    head, gap, tail = text.partition("::")
    left, right = ([g for g in side.split(":") if g] for side in (head, tail))
    groups = left + ["0"] * (8 - len(left) - len(right) if gap else 0) + right
    network = ":".join(f"{int(g, 16):x}" for g in groups[:4])
    # Public addresses start with 2 or 3; the others are local or reserved.
    return network if len(groups) == 8 and re.match(r"[23][0-9a-f]{3}:", network) else None


def keys(attempt: dict) -> dict:
    return {
        "card": card_key(attempt.get("card")),
        "email": email_key(attempt.get("email")),
        "ip": ip_key(attempt.get("ip")),
    }


def usable(attempt, now: float) -> bool:
    """A date absurdly far away is refused: seconds mixed with milliseconds, for one."""
    if not isinstance(attempt, dict) or not isinstance(attempt.get("declined"), bool):
        return False
    at = attempt.get("at")
    return type(at) in (int, float) and now - DECADE < at < now + WINDOW


def check(order: dict, attempts: list, now: float, rules=RULES) -> dict:
    """`order` is about to be paid; `attempts` are the earlier ones, declined or not."""
    current = keys(order if isinstance(order, dict) else {})
    good = [a for a in attempts if usable(a, now)]
    recent = [{**a, **keys(a)} for a in good if a["at"] > now - WINDOW]
    signals = []
    for rule, group, counted, only_declined, limit in rules:
        if current[group] is None:
            continue
        same = [a for a in recent if a[group] == current[group] and (a["declined"] or not only_declined)]
        found = {a[counted] for a in same} | (set() if only_declined else {current[counted]})
        count = len(found - {None})
        if count >= limit:
            signals.append({"rule": rule, "count": count, "limit": limit})
    missing = [name for name, value in current.items() if value is None]
    partial = sum(None in (a["card"], a["email"], a["ip"]) for a in recent)
    skipped = len(attempts) - len(good)
    status = "incomplete" if missing or partial or skipped else "no-signal"
    return {
        "status": "verify" if signals else status,
        "signals": signals,
        "missing": missing,
        "read": len(recent),
        "partial": partial,
        "skipped": skipped,
    }
