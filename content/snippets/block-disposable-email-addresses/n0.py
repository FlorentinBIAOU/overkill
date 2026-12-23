"""
Refuse an address whose domain is on a list of throwaway mail services.

Rung N0. The list is an argument: load the public list
(disposable-email-domains) and say when you fetched it. Nothing here touches
the network, so the answer is only as recent as that list.

A package pinned to a version freezes the list on the day it was published. To
keep it current, download the repository file at regular intervals and read it
with load_list. That refuses an error page but can accept a file cut short: compare
its size with the last copy, and keep that copy when the download fails. Load the
list once at start-up, not at each sign-up.

Three verdicts, kept apart: "disposable", "not_listed" and "not_checked".
"not_listed" does not mean the mailbox exists or will last; a service opened
yesterday, or a private domain pointed at one, gets that answer. Only a
confirmation message shows that a mailbox receives, and a throwaway one does too.

Every parent domain is tried, so an entry covers its subdomains. If your list
holds a shared hosting suffix, all of it is refused: add yours to "allowed".

The alias services in ALIAS_DOMAINS (Apple, Firefox Relay, DuckDuckGo,
addy.io) are never refused, whatever the list says: some public lists hold them.
A person can switch an alias off, but it forwards to a mailbox they keep. That
set is short and hand-written: add the ones you meet. The part before the @ is
never judged, so "+tag" addresses pass through.

A display name, two addresses in one field or a domain written with accents
are not repaired: they come back "not_checked". Send the bare address, and an
internationalised domain in its punycode form.
"""

from __future__ import annotations

import re
from datetime import date

DOMAIN = re.compile(r"(?:[a-z0-9-]{1,63}\.)+[a-z0-9-]*[a-z][a-z0-9-]*")

# Relay domains that forward to a lasting mailbox.
ALIAS_DOMAINS = frozenset({
    "privaterelay.appleid.com", "private.icloud.com", "mozmail.com",
    "duck.com", "anonaddy.me", "anonaddy.com",
})

BLANKS = "\t\n\f\r "
MAX_ADDRESS = 254


def load_list(text: str) -> set[str]:
    """One domain per line. Raises on anything else, such as an error page."""
    domains = set()
    for number, line in enumerate(text.removeprefix(chr(0xFEFF)).split("\n"), 1):
        entry = line.strip(BLANKS).lower()
        if not entry or entry.startswith("#"):
            continue
        if not DOMAIN.fullmatch(entry):
            raise ValueError(f"line {number} of the list is not a domain name")
        domains.add(entry)
    return domains


def check_disposable(address, blocklist, listed_on: str, today: str,
                     allowed=(), max_age_days: int = 30) -> dict:
    """
    `listed_on` is the day the list was fetched, `today` the day of the check,
    both "YYYY-MM-DD". A list older than `max_age_days`, or dated in the
    future, is still applied and the report says `stale`.
    """
    age = (date.fromisoformat(today) - date.fromisoformat(listed_on)).days

    def report(verdict, reason, domain=None, matched=None):
        return {"verdict": verdict, "domain": domain, "matched": matched,
                "reason": reason, "list_age_days": age,
                "stale": age < 0 or age > max_age_days}

    if not isinstance(address, str):
        return report("not_checked", "not a text value")
    written = address.strip(BLANKS)
    if len(written) > MAX_ADDRESS:
        return report("not_checked", "longer than an address can be")
    if written.count("@") != 1:
        return report("not_checked", "not exactly one @")
    local, domain = written.split("@")
    if not local:
        return report("not_checked", "nothing before the @")
    if not domain.isascii():
        return report("not_checked", "the domain is not written in ASCII")
    domain = domain.lower().removesuffix(".")
    if not DOMAIN.fullmatch(domain):
        return report("not_checked", "the part after the @ is not a domain name")

    labels = domain.split(".")
    parents = [".".join(labels[i:]) for i in range(len(labels) - 1)]
    exceptions = {entry.lower() for entry in allowed}
    for parent in parents:
        if parent in exceptions:
            return report("not_listed", "allowed by your exceptions", domain, parent)
    for parent in parents:
        if parent in ALIAS_DOMAINS:
            return report("not_listed", "domain of a known alias service", domain, parent)
    if not blocklist:
        return report("not_checked", "the list is empty", domain)
    for parent in parents:
        if parent in blocklist:
            return report("disposable", "listed as disposable", domain, parent)
    return report("not_listed", "absent from the list", domain)
