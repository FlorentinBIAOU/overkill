"""
Fetch a web address for an agent only if you listed its host and it is public.

Rung N0. The host is compared with your list as a whole name: text that merely
starts with an approved name is refused. An accented name is compared in the form
DNS stores, "xn--...", so "straße" and "strasse" stay two different names. The name
is then resolved once, every address found must be public, and the connection goes
to those same addresses, so a DNS answer that changes afterwards has no effect. The
client never follows a redirect by itself: each one goes through the same checks.

The refusals you will meet first. A subdomain is another host: list "www." too,
and the host that downloads redirect to. An internal service is refused even when
listed. So is a site reached through 64:ff9b:: addresses, on IPv6-only networks.
Only GET over https on port 443 is handled, with no credentials and no proxy. A
name with an invisible character or a capital "ẞ" is accepted only in its "xn--"
form. A long page can pass MAX_BYTES and comes back as "failed": raise it if needed.

Not seen: what the agent writes into an approved address, which leaves with the
request; what an approved site does with it, such as relaying to another site;
an internal service that answers on a public address, if you list it. The text
that comes back is untrusted. And a command the agent runs does not go through
this function at all: there, let traffic out through a filtering proxy only.

"refuse" means a rule said no. "failed" means no rule did, and no usable answer
came. Log the reason and send the agent the decision only, because the reasons
tell which internal names exist. The timeout covers each network step, not the whole
exchange.
"""

import http.client
import re
import socket
import ssl
from ipaddress import ip_address, ip_network
from unicodedata import category, normalize
from urllib.parse import quote, urljoin

MAX_BYTES = 1_000_000
MAX_REDIRECTS = 3
TIMEOUT = 10
# Host, optional port 443, then the path and query, then a fragment that is not sent.
ADDRESS = re.compile(r"(?i)https://([^\s\x00-\x1f\\/?#@:%\[\]]+)(?::443)?([/?][^\s\x00-\x1f\\#]*)?(?:#[^\s\x00-\x1f]*)?")
HOST_NAME = re.compile(r"([a-z0-9_-]+\.)+[a-z][a-z0-9-]*")
# With control and space characters, what URL libraries drop or read in different ways inside a name.
INVISIBLE = re.compile("[\u034f\u115f\u1160\u17b4\u17b5\u180b-\u180f\u1e9e\u3164\ufe00-\ufe0f\uffa0\U000e0100-\U000e01ef]")
# IANA special-purpose blocks, multicast, and 168.63.129.16, which serves Azure machines.
NOT_PUBLIC = [ip_network(block) for block in (
    "0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 168.63.129.16/32 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 "
    "192.0.2.0/24 192.88.99.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/4 "
    "240.0.0.0/4 2001::/23 2001:db8::/32 2002::/16 3fff::/20").split()]
IPV6_INTERNET = ip_network("2000::/3")


def fetch_allowed(url, allowed_hosts, resolve=None, send=None) -> dict:
    """
    Return {"decision": "allow" | "refuse" | "failed", "reason", "url", "status", "body"}.

    "allowed_hosts" comes from your configuration, never from the agent. "url" in
    the result is the address the decision is about, after any redirect.
    """
    allowed = {_ascii(name) for name in allowed_hosts}
    if isinstance(allowed_hosts, str) or not all(HOST_NAME.fullmatch(name) for name in allowed):
        raise ValueError("allowed_hosts must be a list of full host names, such as api.example.com")

    def end(decision, reason, status=None, body=None):
        return {"decision": decision, "reason": reason, "url": url, "status": status, "body": body}

    for _ in range(MAX_REDIRECTS + 1):
        parts = ADDRESS.fullmatch(url) if isinstance(url, str) else None
        if not parts:
            return end("refuse", "this is not a plain https address")
        host = _ascii(parts[1])
        if host not in allowed:
            return end("refuse", "the host is not on the list")
        target = quote("/" + (parts[2] or "").removeprefix("/"), "%/:@!$&'()*+,;=~?[]", errors="replace")
        try:
            addresses = (resolve or system_resolve)(host)
            if not addresses or not all(is_public(address) for address in addresses):
                return end("refuse", "the host does not lead only to public addresses")
            status, location, body = (send or https_get)(host, target, addresses)
            if len(body) > MAX_BYTES:
                return end("failed", f"the answer is larger than {MAX_BYTES} bytes")
            if status not in (301, 302, 303, 307, 308) or not location:
                return end("allow", "the host is on the list and public", status, body)
            url = urljoin(url, location.replace(" ", "%20"))
        except (OSError, ValueError, http.client.HTTPException):
            return end("failed", "the host was not found or did not answer properly")
    return end("refuse", f"there are more than {MAX_REDIRECTS} redirects")


def is_public(address) -> bool:
    try:
        ip = ip_address(address)
    except ValueError:
        return False
    return (ip.version == 4 or ip in IPV6_INTERNET) and not any(ip in block for block in NOT_PUBLIC)


def system_resolve(host):
    return [found[4][0] for found in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)]


def https_get(host, target, addresses):
    """Connect to the checked addresses; the certificate is still checked for the name."""
    for rank, address in enumerate(addresses, 1):
        try:
            raw = socket.create_connection((address, 443), TIMEOUT)
            break
        except OSError:
            if rank == len(addresses):
                raise
    connection = http.client.HTTPSConnection(host)
    with ssl.create_default_context().wrap_socket(raw, server_hostname=host) as connection.sock:
        connection.request("GET", target, headers={"user-agent": "agent-fetch", "connection": "close"})
        answer = connection.getresponse()
        body = answer.read(MAX_BYTES + 1)
        if answer.length and len(body) <= MAX_BYTES:
            raise http.client.IncompleteRead(body)
        return answer.status, answer.getheader("location"), body


def _ascii(name):
    """The name as DNS stores it. Python's "idna" codec turns "ß" into "ss", another domain."""
    if INVISIBLE.search(name) or any(category(c)[0] in "CZ" for c in name):
        return ""
    folded = "".join(c if c in "ßς" else normalize("NFKC", c).casefold() for c in name)
    labels = normalize("NFKC", folded).replace("。", ".").removesuffix(".").split(".")
    return ".".join(name if name.isascii() else "xn--" + name.encode("punycode").decode() for name in labels)
