"""
List the links of one message and say what each one shows about where it goes.

Rung N0. It reads plain text and Markdown links, "[text](target)" or "[text][label]"
with its definition, and opens nothing: no request leaves your server. Each host is looked up, with its parent domains, in a set of
lowercase host names that you load from a blocklist. Then two signals are read in
the link itself: text before an "@", and a visible text naming another site. A
Markdown link whose target is not a web page is reported too. The first match
gives the reason.

Not seen: a link shortener, which hides where it goes (put its host in the set to
hold such links), and a second address carried in the path, the query or the
fragment, so a trusted site that forwards elsewhere passes. A letter stuck to the end
of a host is read as part of it, as a browser does: "a.testthanks" is another
name.

"unreadable" is a link to hold, not a safe one. It covers an IP address written as
anything but four plain decimal numbers ("3221225985", "192.0.2.001", IPv6) and a
name with a sign before its last dot, such as an emoji, or far too long for a host. A sign after the last dot, a
curly quote or a dash, is left out of the host.

"no-signal" means nothing here saw anything, not that the link is safe: a page
put online today, under a name of its own, passes. Redirects are not followed:
fetching an address a stranger posted makes your server call whatever they chose
(SSRF).

A shared host in the set blocks every page on it.

Visible text is read as an address when it has "http://", "https://", "www." or a
common ending. Only its site is compared: in "whois.com/whois/orange.fr", the second
name is part of the path. A bare name under a rarer ending, such as "bank.shop", is
not compared. Honest text that names a site other than its target is reported all
the same: a product called "ASP.NET", "our review of orange.fr", a brand that owns
two domains, a newsletter link rewritten for click counting.

In Markdown, a text of more than 500 characters, brackets nested more than once, and
a sign or an escape inside a name, such as "www.ban*k*.example", are not undone: the
target is listed, but the text is not compared with it. A link by reference gives a
report for its text, one for its definition, and one for an address in its text.

A file name such as "README.md" is listed as a link: it looks like a country ending.
Without "http://" or "www.", an address is found only if it is a name:
"192.0.2.1/login" alone is not. HTML is not parsed: an address in it is still found,
but its visible text is not compared with its target. To compare a host with your
own domain, see the entry on lookalike domain names.

The latency given here is for a message of up to a few thousand characters; at
MAX_MESSAGE, reading takes longer.
"""

import re
import unicodedata
from ipaddress import IPv4Address
from itertools import takewhile
from urllib.parse import unquote

MAX_MESSAGE = 20000
# Characters a reader never sees: soft hyphen, zero-width and direction marks, variation selectors.
INVISIBLE = re.compile("[\u00AD\u034F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFE00-\uFE0F\uFEFF]")
# Visible text, where brackets may hold brackets once: no link inside.
TEXT = r"(?:[^\[\]]|\[[^\[\]]{0,500}\](?!\()){0,500}"
# [text](target), [text][label], or a label alone. A label is looked up in the definitions.
MARKDOWN = re.compile(rf"\[({TEXT})\](?:\(\s{{0,5}}<?(?=([^\s)>]{{1,2000}}))\2[^)\n]{{0,200}}\)"
                      r"|\[([^\[\]]{0,500})\](?!\()|(?![\[(:]))")
DEFINITION = re.compile(r"(?:^|[\r\n])[ >]{0,9}\[([^\[\]]{1,500})\]:\s{0,5}<?([^\s>]{1,2000})")
# A target starting with "#" or a single "/" stays on your own site. A browser reads "\" as "/".
OWN_SITE = re.compile(r"#|\.{0,2}/(?![/\\])|(?:mailto|tel):", re.I)
# Not inside an e-mail address, nor in the middle of a name. "_" may open italics or bold.
NAME = r"(?<![^\W_]|@)(?<!(?:[^\W_]|@)_)(?<!(?:[^\W_]|@)__)(?<!\w[.-])(?<!\w--)(?:[^\W_][\w-]{0,62}\.){1,10}"
# An address ends where a sign such as a comma introduces the next one.
REST = r"""(?:(?![^\w/=?&#%:.@+-](?:https?://|www\.))[^\s<>"«»“”])"""
BARE = re.compile(rf"(?:https?://|(?<![^\W_]|[@.-])www\.){REST}+"
                  rf"|{NAME}[^\W\d_]{{2,24}}(?!_*[^\W_]|[@-])(?:[:/?#]{REST}*)?", re.I)
SHOWN = re.compile(r"(?:https?://|www\.)[^\s<>]+|" + NAME
                   + r"(?:com|net|org|fr|be|ch|ca|de|uk|io|co|info|gov|test|example)(?!_*[^\W_]|[@-])", re.I)
# A host and what follows it, even without a dot ("localhost:3000/a") or with an IP address.
PLAIN = re.compile(r"(?<![\w.-])([a-z0-9_.-]+)[:/?#]\S*", re.I)


def in_name(char):
    """True for a letter, an accent or a digit of any script, and for "-", "_" and ":"."""
    return unicodedata.category(char)[0] in "LMN" or char in "-_:"


def to_ascii(label):
    """The form a browser looks up: "ß" is kept, where Python's own "idna" codec writes "ss"."""
    label = unicodedata.normalize("NFKC", "".join(char.lower() for char in label))
    kinds = {unicodedata.bidirectional(char) for char in label}
    badly_encoded = label.startswith("xn--") and to_ascii(label[4:].encode("ascii").decode("punycode")) != label
    if badly_encoded or unicodedata.category(label[:1] or "-")[0] in "MC" or ("L" in kinds and kinds & {"R", "AL"}):
        raise ValueError("no browser accepts this name")
    return label if label.isascii() else "xn--" + label.encode("punycode").decode()


def parse(link):
    """(has_at, host) of a web address, or None. A sign stuck after the host is left out."""
    rest = re.sub(r"^(https?:)?[/\\]*", "", link.strip(), flags=re.I).replace("\\", "/")
    _, at, place = re.split(r"[/?#]", rest, maxsplit=1)[0].rpartition("@")
    # A host has at most 253 characters: past 500, even encoded, it is not read.
    place = unicodedata.normalize("NFKC", INVISIBLE.sub("", unquote(place if len(place) < 500 else "%"))).replace("。", ".")
    signs = "".join(char for char in place if unicodedata.category(char)[0] not in "LMN")
    *parents, last = place.rstrip(signs).split(".")
    # What is still encoded, or was badly encoded, is not guessed.
    clear = not re.search("%|\N{REPLACEMENT CHARACTER}", place) and all(map(in_name, "".join(parents)))
    name, _, port = ".".join([*parents, "".join(takewhile(in_name, last))]).partition(":")
    try:
        host = ".".join(map(to_ascii, name.split(".")))
        if re.search(r"(?:^|\.)(?:[0-9]+|0x[0-9a-f]*)$", host):
            IPv4Address(host)  # raises unless it is four plain decimal numbers
    except ValueError:
        return None
    readable = clear and re.fullmatch(r"([a-z0-9_-]{1,63}\.)*[a-z0-9_-]{1,63}:[0-9]{0,5}", f"{host}:{port}")
    return (at == "@", host) if readable and int(port or 0) < 65536 else None


def elsewhere(address, host):
    """True when the address is readable and belongs to another site than host."""
    # What follows a colon, a port or a word, says nothing about the site.
    _, shown = parse(re.sub(r":(?!//).*", "", address, flags=re.S)) or (False, host)
    a, b = "." + shown.removeprefix("www."), "." + host.removeprefix("www.")
    return not (a.endswith(b) or b.endswith(a))


def shows_another(shown, host):
    """True when the visible text names another site. What follows an address is its path, not a site."""
    shown = PLAIN.sub(lambda m: " " if m[1].strip("_").lower() == host else m[0], shown)
    return any(elsewhere(m, host) and (named := SHOWN.search(m)) and elsewhere(named[0], host) for m in BARE.findall(shown))


def check_link(link, shown, blocked):
    """`decision` is "blocked", "suspect", "no-signal" or "unreadable"."""
    def report(decision, reason, host=None):
        return {"link": link, "host": host, "decision": decision, "reason": reason}

    if re.match(r"(?!https?:)[a-z][a-z0-9+.-]*:(?!\d)", link, re.I):
        return report("suspect", "not-a-web-address")
    has_at, host = parse(link) or (False, None)
    if host is None:
        return report("unreadable", "not-a-readable-address")
    if any(host[m.end():] in blocked for m in re.finditer(r"^|\.", host)):
        return report("blocked", "on-your-blocklist", host)
    if has_at:
        return report("suspect", "text-before-at-sign", host)
    if shows_another(shown, host):
        return report("suspect", "text-shows-another-site", host)
    return report("no-signal", "nothing-matched", host)


def check_message(message, blocked=frozenset()):
    """One report per target or address found. A message over the cap is not read at all: hold it."""
    if len(message) > MAX_MESSAGE:
        return [{"link": "", "host": None, "decision": "unreadable", "reason": "message-too-long"}]
    # Otherwise a decomposed accent or an invisible character cuts a name in two.
    message = unicodedata.normalize("NFKC", INVISIBLE.sub("", message))
    # Of two definitions with the same label, the first counts.
    targets = {label.lower(): target for label, target in reversed(DEFINITION.findall(message))}
    found = [(m[2] or targets.get((m[3] or m[1]).lower(), "#"), m[1]) for m in MARKDOWN.finditer(message)]
    # A closing bracket belongs to the address only if the address opened one.
    found += [(link.rstrip(".,;:!?]}'*_~‘’`|" + ("" if "(" in link else ")")), "")
              for link in BARE.findall(MARKDOWN.sub(lambda m: " " if m[2] else m[0], message))]
    return [check_link(link, shown, blocked) for link, shown in found if not OWN_SITE.match(link)]
