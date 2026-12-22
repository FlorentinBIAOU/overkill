"""
Set a decoy page, forbid it in robots.txt, and report who requests it anyway.

Rung N0. Standard library only. Three pieces, in this order:

1. In robots.txt, "Disallow: /the-decoy/" under "User-agent: *" and under every
   named group: a crawler that finds its own name ignores the "*" group. Publish
   it a day before the link, since crawlers may keep an old copy that long.
2. In your pages, the link in `DECOY_LINK`. It is not displayed, so neither a
   screen reader nor the keyboard reaches it. A browser that applies neither shows
   it, which is why its text says not to follow it. Keep the decoy out of your
   sitemap.
3. On your access log ("combined" format of nginx and Apache), `report`.

It reports and does nothing else: no block, no slowdown, no fake content. An entry
in the report is a request, not a proof. A person who reads robots.txt and types
the address is in it, and so is every visitor of another site that loads your
decoy address as an image. One address can also be shared by many people.

The address is the one your server wrote first on the line. Behind a proxy,
configure the server to log the client's address, and trust a forwarded header
only when your own proxy set it: a client can write that header. A request line
that carries a full URL instead of a path is not matched.

An address with an accent can be written as it is or percent-encoded, in
robots.txt, in the call and in the log: the three are brought to one spelling.
"""

import ipaddress
import re
from string import punctuation
from urllib.parse import quote

LINE = re.compile(
    r'^(\S+) \S+ \S+ \[([^\]]*)\] "([^"\\]*(?:\\.[^"\\]*)*)" \d{3} (?:\d+|-)'
    r'(?: "[^"\\]*(?:\\.[^"\\]*)*" "([^"\\]*(?:\\.[^"\\]*)*)")?'
)
MAXIMUM_LINE = 16_384
# For your pages, with your own address. The inline style holds if a rule of yours shows `hidden`.
DECOY_LINK = ('<a href="/members-archive/" rel="nofollow" hidden style="display:none">'
              'Trap for automated programs, do not follow</a>')
BOM = chr(0xFEFF)
INTERNAL = [ipaddress.ip_network(n) for n in (
    "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16", "127.0.0.0/8",
    "169.254.0.0/16", "100.64.0.0/10", "::1/128", "fc00::/7", "fe80::/10",
)]


def open_groups(robots_txt: str, decoy: str) -> list[str]:
    """The crawler names that this robots.txt does not forbid to request the decoy."""
    groups, names, in_rules = {"*": {"allow": 0, "disallow": 0}}, [], True
    for line in robots_txt.removeprefix(BOM).splitlines():
        key, _, value = line.split("#")[0].partition(":")
        key, value = key.strip().lower(), value.strip()
        if key == "user-agent":
            names, in_rules = [] if in_rules else names, False
            names.append(value.lower())
            groups.setdefault(value.lower(), {"allow": 0, "disallow": 0})
        elif key in ("allow", "disallow"):
            in_rules, value = True, _one_spelling(value)
            if value and _matches(value, _one_spelling(decoy)):
                for name in names:
                    groups[name][key] = max(groups[name][key], len(value))
    # The longest rule wins, and Allow wins a tie (RFC 9309).
    return [name for name, rule in groups.items() if rule["disallow"] <= rule["allow"]]


def _one_spelling(path: str) -> str:
    # RFC 9309, 2.2.2: "é" and "%C3%A9" are the same address. nginx logs a raw "é" as "\xC3\xA9".
    def spell(found):
        char = chr(int(found[1], 16))
        return char if "!" <= char <= "~" and char not in "/?#%*$" else "%" + found[1].upper()
    return re.sub(r"(?:%|\\x)([0-9A-Fa-f]{2})", spell, quote(path, safe=punctuation, errors="replace"))


def _matches(rule: str, path: str) -> bool:
    anchored = rule.endswith("$")
    body = ".*".join(re.escape(part) for part in rule.removesuffix("$").split("*"))
    return re.match(body + ("$" if anchored else ""), path) is not None


def report(log_lines, robots_txt: str, decoy: str) -> dict:
    """
    Who requested the decoy. Raises ValueError when the rules do not forbid it,
    because the report would then name crawlers that did nothing wrong.
    """
    if not decoy.startswith("/") or decoy == "/" or "?" in decoy or "#" in decoy:
        raise ValueError("the decoy must be a path below the root, such as /members-archive/")
    if unguarded := open_groups(robots_txt, decoy):
        raise ValueError("robots.txt does not forbid the decoy to: " + ", ".join(unguarded))

    decoy, seen, readers = _one_spelling(decoy), {}, set()
    visitors, skipped, unreadable = [], [], 0
    for line in log_lines:
        line = line.removeprefix(BOM)
        if not line.strip():
            continue
        found = LINE.match(line) if len(line) <= MAXIMUM_LINE else None
        if not found:
            unreadable += 1
            continue
        address, when, request, agent = found.groups()
        path = _one_spelling((request.split() + ["", ""])[1].split("?")[0])
        if path == "/robots.txt":
            readers.add(address)
        if not path.startswith(decoy):
            continue
        visitor = seen.setdefault(address, {"address": address, "hits": 0, "first": when, "agent": agent})
        visitor["hits"] += 1

    for address, visitor in seen.items():
        if _is_internal(address):
            skipped.append(visitor | {"reason": "internal network address"})
        else:
            visitors.append(visitor | {"read_rules": address in readers})
    return {"visitors": visitors, "skipped": skipped, "unreadable": unreadable}


def _is_internal(address: str) -> bool:
    try:
        parsed = ipaddress.ip_address(address.removeprefix("::ffff:"))
    except ValueError:
        return False  # a host name: nothing to compare, so it stays in the report
    return any(parsed in network for network in INTERNAL)
