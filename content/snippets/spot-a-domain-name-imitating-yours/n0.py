"""
Say whether a host name imitates one of yours, from the two names alone.

Rung N0. Feed it what turns up in a mail log, a support ticket or a list of new
certificates: a bare host, a URL or an e-mail address. A name is compared after
both sides are folded the same way: punycode is decoded, accents are dropped, a
short table turns lookalike characters into the Latin letter they pass for, and
hyphens are removed. Then come four signals, strongest first: your name under
another ending or in front of another domain, the same reading once folded, one
letter added, dropped, changed or swapped, and your name inside a longer one.

Give it one address at a time. In "Name <address>" the sender writes the name, so
only the address is read. A text that holds two addresses, or that reads as a link
as well as an e-mail address, is "unreadable": a person has to look.

Under five letters only the first two apply, and your name as a whole word
between hyphens: one letter of difference would catch half the short names. From
five letters on, your name is also found inside an ordinary word ("marin" in
"sous-marine"). Two changes at once usually raise nothing: another letter plus an
added word ("banqve-dupont-securite"), two other letters, a name cut by a dot,
shortened or turned round.

The table is short, not the full Unicode list of confusables. In a long name a
single unlisted character is still one change away; two of them are not.

Give your domains as registered ("shop.example", not "www.shop.example"), all of
them: one you forget is reported as an imitation. "no-signal" means these two
names do not look alike, not that the address is safe. An honest neighbour one
letter away is reported like a fraud, and nothing here looks up who owns it.
"""

import re
import unicodedata

MAX_INPUT, MAX_HOST, MAX_LABEL, MIN_FUZZY = 2048, 253, 63, 5
# Cyrillic, then Greek, then dotless i, alpha, script g, zero and one.
LOOKALIKES = str.maketrans("аеорсхуіјѕԁԛԝһӏοανικρıɑɡ01", "aeopcxyijsdqwhloavikpiagol")
# Characters a reader never sees: soft hyphen, zero-width ones, byte order mark.
IGNORED = dict.fromkeys([0xAD, 0x200B, 0x200C, 0x200D, 0x2060, 0xFEFF])
# "Name <address>". A name holding "/", "?" or "#" must be set apart by a space.
NAMED = re.compile(r"^(?:[^/?#\\>]*|(?![a-z0-9+.-]+:[/\\])[^>]*[ \t](?=<[^<>]*@))<([^<>]*)>$")
# Two addresses in one text: a list, a stray "<", or "site.example/x@other.example".
TWO = re.compile(r"^[^/?#\\]*[,;]|[ \t]<|^(?=[^@]*@)[^\s<>]*[\s<>]"
                 r"|^(?![a-z0-9+.-]+://)[^/?#\\]*[/?#\\].*@[^@/?#\\.]+\.[^@/?#\\]+$")
SIGNALS = ["same-name", "same-once-folded", "one-change-away", "contains-your-name"]


def decode_label(label):
    """One label in readable form, or None when it cannot be part of a host name."""
    if not 0 < len(label) <= MAX_LABEL:
        return None
    if label.startswith("xn--"):
        try:
            label = label[4:].encode("ascii").decode("punycode")
        except UnicodeError:
            return None
    # A registry takes a name in its plain lowercase form only, punycode or not.
    ok = label == unicodedata.normalize("NFKC", label).lower() and all(
        c in "-_" or unicodedata.category(c)[0] in "LMN" for c in label)
    return label if label and ok else None


def host_of(text):
    """The host in a bare name, a URL or an e-mail address, or None."""
    if not isinstance(text, str) or len(text) > MAX_INPUT:
        return None
    text = unicodedata.normalize("NFKC", text.translate(IGNORED)).strip().lower()
    text = NAMED.sub(r"\1", text)
    if TWO.search(text):
        return None
    # Only a leading scheme: a "://" further on belongs to a path or a query.
    text = re.split(r"[/?#\\]", re.sub(r"^[a-z0-9+.-]+://", "", text))[0]
    # What precedes the last "@" is a user name, however much it looks like a site.
    host = text.rsplit("@", 1)[-1].split(":", 1)[0].replace("。", ".").rstrip(".")
    labels = [decode_label(part) for part in host.split(".")]
    if len(host) > MAX_HOST or len(labels) < 2 or None in labels:
        return None
    return ".".join(labels)


def fold(label):
    plain = "".join(c for c in unicodedata.normalize("NFD", label)
                    if not unicodedata.category(c).startswith("M"))
    plain = plain.translate(LOOKALIKES).replace("rn", "m").replace("vv", "w")
    return plain.replace("-", "").replace("_", "")


def one_change(a, b):
    """One letter added, dropped, changed, or swapped with the next one."""
    if a == b or abs(len(a) - len(b)) > 1:
        return False
    i = 0
    while i < min(len(a), len(b)) and a[i] == b[i]:
        i += 1
    swapped = a[i:i + 2] == b[i:i + 2][::-1] and a[i + 2:] == b[i + 2:]
    return a[i + 1:] == b[i + 1:] or a[i:] == b[i + 1:] or a[i + 1:] == b[i:] or swapped


def compare(label, name):
    """The signal one label of the host gives about one of your names, or None."""
    if label == name:
        return "same-name"
    seen, mine = fold(label), fold(name)
    if seen == mine:
        return "same-once-folded"
    long_enough = len(mine) >= MIN_FUZZY
    if long_enough and one_change(seen, mine):
        return "one-change-away"
    inside = mine in seen if long_enough else mine in [fold(word) for word in label.split("-")]
    return "contains-your-name" if inside else None


def check_domain(address, own_domains):
    """
    `decision` is "yours", "suspect", "no-signal" or "unreadable"; `reason` says
    what was seen, and `of` which of your domains it concerns.
    """
    owned = [] if isinstance(own_domains, str) else [host_of(own) for own in own_domains]
    if not owned or any(own is None or own.startswith("www.") for own in owned):
        raise ValueError("own_domains is a list of registered domains, without www")
    host = host_of(address)
    if host is None:
        return _report(None, "unreadable", "not-a-host-name")
    for own in owned:
        if host == own or host.endswith("." + own):
            return _report(host, "yours", "your-domain", own)
    found = [(signal, own) for own in owned for label in host.split(".")[:-1]
             if (signal := compare(label, own.split(".")[0]))]
    if not found:
        return _report(host, "no-signal", "nothing-matched")
    strongest, own = min(found, key=lambda pair: SIGNALS.index(pair[0]))
    return _report(host, "suspect", strongest, own)


def _report(host, decision, reason, of=None):
    return {"host": host, "decision": decision, "reason": reason, "of": of}
