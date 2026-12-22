"""
List the links of one message and say what each one shows about where it goes.

Rung N0. It reads plain text and Markdown links and opens nothing: no request
leaves your server. Each host is looked up, with its parent domains, in a set of
lowercase host names that you load from a blocklist. Then two signals are read in
the link itself: text before an "@", and a visible text naming another site. A
Markdown link whose target is not a web page is reported too. The first match
gives the reason.

Not seen: a link shortener, which hides where it goes (put its host in the set to
hold such links), a number written instead of a name, and a second address carried
in the query or the fragment, so a trusted site that forwards elsewhere passes.

"no-signal" means nothing here saw anything, not that the link is safe: a page
put online today, under a name of its own, passes. Redirects are not followed:
fetching an address a stranger posted makes your server call whatever they chose
(SSRF).

A shared host in the set blocks every page on it. Visible text is read as an
address when it has "http://", "https://", "www." or a common ending, so a
product called "ASP.NET" linking elsewhere is reported. So is a newsletter link
rewritten for click counting. A file name such as "README.md" is listed as a link: it
looks like a country ending. Without "http://" or "www.", an address is found
only if it is a name: "192.0.2.1/login" alone is not. HTML is not parsed: an
address in it is still found, but its visible text is not compared with its
target. To compare a host with your own domain, see the entry on lookalike
domain names.
"""

import re
import unicodedata
from urllib.parse import unquote, urlsplit

MAX_MESSAGE = 20000
# Characters a reader never sees: soft hyphen, zero-width ones, byte order mark.
INVISIBLE = dict.fromkeys([0xAD, 0x200B, 0x200C, 0x200D, 0x2060, 0xFEFF])
MARKDOWN = re.compile(r"\[([^\[\]]{0,500})\]\(\s{0,5}<?([^\s)>]{1,2000})[^)\n]{0,200}\)")
NAME = r"(?<![\w@./-])(?:[^\W_][\w-]{0,62}\.){1,10}"
BARE = re.compile(r"""(?:https?://|(?<![\w@.-])www\.)[^\s<>"«»“”]+|""" + NAME
                  + r"""[^\W\d_]{2,24}(?![\w@-])(?:[:/?#][^\s<>"«»“”]*)?""", re.I)
SHOWN = re.compile(r"(?:https?://|www\.)[^\s<>]+|" + NAME
                   + r"(?:com|net|org|fr|be|ch|ca|de|uk|io|co|info|gov|test|example)(?![\w@-])", re.I)


def parse(link):
    """(has_at, host) of a web address as a browser reads it, or None."""
    rest = re.sub(r"^(https?:)?[/\\]*", "", link.strip(), flags=re.I).replace("\\", "/")
    try:
        parts = urlsplit("http://" + rest)
        parts.port  # raises on a port no browser accepts
        host = unquote(parts.hostname or "").rstrip(".").encode("idna").decode()
    except ValueError:
        return None
    if not re.fullmatch(r"[a-z0-9_.-]+|[0-9a-f.]*:[0-9a-f:.]*", host):
        return None
    return ("@" in parts.netloc, host)


def elsewhere(address, host):
    """True when the address is readable and belongs to another site than host."""
    parsed = parse(address)
    if parsed is None:
        return False
    a, b = "." + parsed[1].removeprefix("www."), "." + host.removeprefix("www.")
    return not (a.endswith(b) or b.endswith(a))


def check_link(link, shown, blocked):
    """`decision` is "blocked", "suspect", "no-signal" or "unreadable"."""
    def report(decision, reason, host=None):
        return {"link": link, "host": host, "decision": decision, "reason": reason}

    if re.match(r"(?!https?:)[a-z][a-z0-9+.-]*:(?!\d)", link, re.I):
        return report("suspect", "not-a-web-address")
    parsed = parse(link)
    if parsed is None:
        return report("unreadable", "not-a-readable-address")
    has_at, host = parsed
    labels = host.split(".")
    if any(".".join(labels[i:]) in blocked for i in range(len(labels))):
        return report("blocked", "on-your-blocklist", host)
    if has_at:
        return report("suspect", "text-before-at-sign", host)
    if any(elsewhere(address.rstrip(".,;:!?)"), host) for address in SHOWN.findall(shown)):
        return report("suspect", "text-shows-another-site", host)
    return report("no-signal", "nothing-matched", host)


def check_message(message, blocked=frozenset()):
    """One report per link found. A message over the cap is not read at all: hold it."""
    if len(message) > MAX_MESSAGE:
        return [{"link": "", "host": None, "decision": "unreadable", "reason": "message-too-long"}]
    # Otherwise a decomposed accent or an invisible character cuts a name in two.
    message = unicodedata.normalize("NFKC", message.translate(INVISIBLE))
    # A target starting with "#" or a single "/" stays on your own site.
    found = [(m[2], m[1]) for m in MARKDOWN.finditer(message)
             if not re.match(r"#|\.{0,2}/(?!/)|(mailto|tel):", m[2], re.I)]
    for m in BARE.finditer(MARKDOWN.sub(" ", message)):
        link = m[0].rstrip(".,;:!?]}'*_")
        # A closing bracket belongs to the address only if the address opened one.
        found.append((link if "(" in link else link.rstrip(")"), ""))
    return [check_link(link, shown, blocked) for link, shown in found]
