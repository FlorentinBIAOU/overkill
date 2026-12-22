"""Confirm that a visitor calling itself a search engine really is one.

Level N0. The User-Agent is text the client chooses, so it only says which proof
to ask for. Google, Bing and Apple document a two-way DNS check: the address has
a reverse name under their domain, and that name resolves back to the address.
DuckDuckGo documents a list of addresses instead: pass it in `ranges`.

Only .googlebot.com is accepted for Googlebot. Google's general procedure also
lists googleusercontent.com, where a rented Google Cloud machine has a reverse
name that resolves back to it. Other Google robots are not covered.

Pass the address of the connection, or the one your own proxy recorded, never a
header the client wrote. A list you pass is only as fresh as your copy of it.
Cache answers, keep this check out of a path that cannot wait, and do not treat
"undetermined" as an impostor.
"""

import ipaddress
import socket

# robot: (token looked for in the User-Agent, domains of its reverse names)
ROBOTS = {
    "Googlebot": ("googlebot", ("googlebot.com",)),
    "bingbot": ("bingbot", ("search.msn.com",)),
    "Applebot": ("applebot", ("applebot.apple.com",)),
    "DuckDuckBot": ("duckduckbot", ()),
}
INTERNAL = [ipaddress.ip_network(n) for n in (  # not a visitor's own address
    "0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 169.254.0.0/16 172.16.0.0/12 "
    "192.168.0.0/16 ::/127 fc00::/7 fe80::/10").split()]
MAX_NAMES = 5  # whoever owns the address writes its reverse names


class SystemResolver:
    """An empty list means "no such record"; any other failure raises."""

    def reverse(self, address):
        try:
            name, aliases, _ = socket.gethostbyaddr(address)
        except socket.herror as error:
            if error.errno in (1, 4):  # HOST_NOT_FOUND, NO_DATA
                return []
            raise
        return [name, *aliases]

    def forward(self, name):
        try:
            return [answer[4][0] for answer in socket.getaddrinfo(name, None)]
        except socket.gaierror as error:
            if error.errno in (socket.EAI_NONAME, getattr(socket, "EAI_NODATA", -5)):
                return []
            raise


def _address(text):
    try:
        address = ipaddress.ip_address(str(text).strip().split("%")[0])
    except ValueError:
        return None
    return getattr(address, "ipv4_mapped", None) or address


def verify_bot(user_agent, ip, resolver=None, ranges=None):
    """Return {"robot", "verdict", "reason"}.

    verdict: "confirmed", "not_confirmed", "undetermined" or "no_claim".
    ranges: {robot: the JSON document its operator publishes}.
    """
    robot = next((r for r, (token, _) in ROBOTS.items() if token in str(user_agent).lower()), None)

    def answer(verdict, reason):
        return {"robot": robot, "verdict": verdict, "reason": reason}

    if robot is None:
        return answer("no_claim", "the user agent names no robot this function covers")
    address = _address(ip)
    if address is None:
        return answer("undetermined", "the address is not a valid IP address")
    if any(address in network for network in INTERNAL):
        return answer("undetermined", "the address is internal: this is not the visitor's address")
    domains, published = ROBOTS[robot][1], (ranges or {}).get(robot)
    if published is not None:
        prefixes = [p.get("ipv4Prefix") or p.get("ipv6Prefix") for p in published["prefixes"]]
        if any(address in ipaddress.ip_network(prefix) for prefix in prefixes):
            return answer("confirmed", "the address is in the list provided for this robot")
        if not domains:
            return answer("not_confirmed", "the address is not in the list provided for this robot")
    if not domains:
        return answer("undetermined", "no address list was provided for this robot")

    resolver = resolver or SystemResolver()
    try:
        names = resolver.reverse(str(address))
    except OSError:
        return answer("undetermined", "a DNS lookup failed")
    if not names:
        return answer("not_confirmed", "the address has no reverse DNS name")
    under = tuple("." + domain for domain in domains)
    ours = [n for n in (name.lower().rstrip(".") for name in names) if n.endswith(under)]
    if not ours:
        return answer("not_confirmed", "no reverse name of the address is under the operator's domain")
    failed = False
    for name in ours[:MAX_NAMES]:
        try:
            if any(_address(found) == address for found in resolver.forward(name)):
                return answer("confirmed", "the reverse name is under the operator's domain and resolves back to the address")
        except OSError:
            failed = True
    if failed:
        return answer("undetermined", "a DNS lookup failed")
    return answer("not_confirmed", "the reverse name does not resolve back to the address")
