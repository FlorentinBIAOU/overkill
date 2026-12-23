"""
Swap personal data for numbered tokens before a model call, then put it back.

Rung N0. Deterministic, standard library only. `swap_out` returns the text to
send and a vault; `put_back` takes the answer and the vault. The call in
between is yours: nothing here opens a connection. A message takes a fraction of
a millisecond, an email of several pages a few milliseconds in Python.

It replaces what has a shape (email address, phone number, IBAN, any run of
nine digits or more, spaced or not, which covers cards and the social security
numbers of France and the United States) and what you already know: pass the
names and addresses of the customer record in `known`.

A phone number with no country code has eight digits in some forty countries. It
is seen when grouped as people write it there: "90 12 34 56", "20 123 456",
"412 34 567", "34 10 1234", "8123 4567". Some writings are too ambiguous and go
out in clear: eight digits stuck together ("90123456") or grouped otherwise
("99 123456", "2222-1234"), those that read as a year or an amount
("2012 3456", "20 123 000"), and any shorter number. Write the country code
("+228 90123456") or pass the number in `known`. Conversely, a list such as
"12 15 09 18" becomes a token, unless "scores", "marks" or "sizes" announces it.

Two values that touch, or have only a "/" or a "-" between them, are both
replaced, sometimes under one token. What reads as a date or a dated reference
("2026-0417") is left alone, even inside a phone number ("030 12 10 1985").
Part of the data also stays in clear in "06 12 34 56 78 or 79", in
"claire/paul@example.org", in a number written with commas, tabs or
double spaces, or cut by a line break, in an IBAN whose letters are in lower case, and when a known value is
stuck to another word ("Claire FontainePaul") or a known address to a figure.

Each word of a person's name is also looked for on its own, with two limits: a
single letter never is, and a word such as "Van" or "Le", which is an ordinary
one too, only with a capital. It does not see a name you did not pass or that is
misspelled, a postal address, a date of birth, a user name
("cfontaine84"), or what the text tells about somebody.

Every spelling gets its own token, which is what makes the return exact:
"Claire" and "CLAIRE" are two tokens. Since a value replaced by mistake comes
back too, the patterns are loose on purpose: an amount of nine digits or a range
such as "10 000-20 000" becomes a token. That costs the model one word; a miss
sends somebody's data out.

Keep one vault per conversation, on your side, and pass it again at each turn
so that tokens stay stable. A vault shared between two people would let one
type "[PERSON_1]" and read the other's name. If the answer is JSON or HTML,
parse or escape it before putting values back.
"""

import re
import unicodedata

# Two values often touch, or stand with only a "/" or a "-" between them. A run of digits
# therefore has no maximum length: a limit would cut the second number in half.
# TIGHT is a space, a dot, a hyphen or one of the longer dashes from ‐ to ―; WIDE adds the slash and the brackets.
TIGHT, WIDE = r"[ .‐-―-]", r"[ ./()‐-―-]{0,3}"
# 01/02/2026, 2026-02-01, 01/02/26, 02/2026 or invoice 2026-0417: two in a row have as many digits as a number.
DATE = (r"(?<!\d)(?:(?:[0-2]?\d|3[01])[ ./-](?:[0-2]?\d|3[01])[ ./-](?:19|20)\d\d|(?:19|20)\d\d[./-][01]\d[./-]\d\d|(?<!\d/)(?:(?:[0-2]?\d|3[01])/(?:[0-2]?\d|3[01])/\d\d|[01]?\d/(?:19|20)\d\d)(?![ ./]\d)"
        r"|(?<![\d)][ ./-])(?<!\d\))(?:19|20)\d\d-\d{4}(?![ .-]?\d))(?!\d)")
# The two shapes whose end is known, French 2-2-2-2-2 and North American 3-3-4: the next number starts after them.
SHAPE = rf"(?<!\d)(?:0[1-9](?:{TIGHT}?\d\d){{4}}|(?:1{TIGHT})?\(?\d{{3}}\)?{TIGHT}\d{{3}}{TIGHT}\d{{4}})(?!\d)"
NEW = f"{DATE}|{SHAPE}"
# A digit, or the A or B of a French social security number from Corsica, as in 1 85 05 2A 006 084.
DIGIT = rf"(?:\d|(?<=2)[ABab](?={TIGHT}?\d))"
# Eight digits, the whole number in some forty countries, grouped as libphonenumber groups them: 90 12 34 56, 34 10 1234,
# 20 123 456, 412 34 567, 8123 4567. An amount, a time or a year has as many digits: what is written around them tells.
MONEY = r"(?:[€$£%]|(?:EUR|USD|GBP|FCFA|CFA|XOF|XAF|GNF|TND|DT|F|euros?|francs?|dollars?|dinars?|pounds?)\b)"
GROUPS = "|".join(rf"\d\d{s}(?:\d\d{s}(?:\d\d{s}\d\d|\d{{4}})|\d{{3}}{s}\d{{3}})|\d{{3}}{s}\d\d{s}\d{{3}}" for s in (" ", r"\.", "[‐-―-]"))
SHORT = rf"(?<!\d)(?!{DATE})(?:{GROUPS}|(?!19|20)[1-9]\d{{3}} \d{{4}})(?!\d|:\d|,\d\d?(?![ .]?\d)| ?h[\d ]| ?{MONEY})(?!{TIGHT}?(?!{NEW}){DIGIT})"
# Left alone: an amount after its currency or in round thousands, a list announced by its word, match scores (21-19 18-21).
PLAIN = rf"(?:{MONEY} ?\d\d[ .]\d{{3}}[ .]\d{{3}}|(?<!\d)\d\d[ .]\d{{3}}[ .]000|(?:[Ss]cores?|[Nn]otes?|[Mm]arks|[Tt]ailles?|[Ss]izes?)[ :]{{1,3}}\d\d(?: \d\d){{3}}|(?<!\d)(?:\d|[1-9]\d)-\d\d?(?: \d\d?-\d\d?)+)(?![ .-]?\d)"
TAIL = rf"(?:{WIDE}(?!{NEW}|{SHORT}){DIGIT})*"
IBAN, IBAN_END = r"(?<![A-Za-z0-9])[A-Za-z]{2}\d\d(?:[ .-]?[A-Z0-9]){11}", r"[A-Z0-9]*(?:(?![A-Za-z0-9])|(?<=\d)(?=[A-Za-z]))"
# A known value ends where letters give way to something else, or figures do: "Claire06 12…" is a name, then a number.
EDGE = r"(?:(?<![^\W\d_])|(?![^\W\d_]))(?:(?<!\d)|(?!\d))"
PATTERNS = [
    # The lookbehind starts a match only at the beginning of a word: without it, a long run
    # of letters with no @ takes quadratic time. The outer + takes addresses joined by a sign.
    ("EMAIL", re.compile(r"(?<![\w.+'&-])[\w.+'&-]+(?:@[\w-]+(?:\.[\w-]+)+(?:[.+'&-][\w.+'&-]*(?=@))?)+")),
    ("IBAN", re.compile(rf"(?<![A-Za-z0-9])[A-Za-z]{{2}}\d\d(?:(?:[ .-]?(?!{IBAN})[A-Z0-9]){{11,30}}|(?:[ .-]?[A-Z0-9]){{11,30}}){IBAN_END}")),
    ("IBAN", re.compile(rf"(?<=[A-Za-z0-9])[A-Z]{{2}}\d\d(?:[ .-]?[A-Z0-9]){{11,30}}{IBAN_END}")),  # stuck to what comes before
    # Read from left to right: a date is stepped over, then a phone starts with 0, 00, + or a "(415)", or has a known shape.
    # A run stops where a new number or a date starts, then, if that left it too short, goes on. Digits left behind join it.
    ("NUMBER", re.compile(rf"(?P<DATE>{DATE}|{PLAIN})|(?P<PHONE>(?:{SHAPE}|{SHORT}|(?:\+|(?<!\d)(?!000)0|\((?=\d{{3}}\)[ .-]?\d{{3}}))(?:{WIDE}(?!{NEW}){DIGIT}){{8}}"
                          rf"|(?:\+|(?<!\d)(?!000)00)(?:{WIDE}{DIGIT}){{8,}}|(?<!\d)(?!000)0(?:{WIDE}(?!{DATE}){DIGIT}){{8,}}){TAIL})"
                          rf"|(?<!\d)\d(?:(?:{TIGHT}?(?!{NEW}){DIGIT}){{8,}}|(?:{TIGHT}?(?!{DATE}){DIGIT}){{8,}}){TAIL}")),
]
# Models escape brackets in Markdown, or change the case: both are read back.
TOKEN = re.compile(r"\\?\[([A-Za-z]+)\\?_(\d+)\\?\]")
TITLES = {"mme", "mlle", "mr", "mrs", "ms", "dr"}
# Words found in names and everywhere else: on their own, they need a capital.
SMALL_WORDS = set("al an as au da de del den der des di do du el en et go he in it la le les lo ma me my no of on or sa se si so su te the to tu un van von we".split())


def _fold(text):
    """The text without accents or invisible characters, and where each character came from."""
    plain, origin = "", []
    for index, char in enumerate(text):
        kept = [c for c in unicodedata.normalize("NFKD", char) if unicodedata.category(c) not in ("Mn", "Cf")]
        plain += "".join(kept)
        origin += [index] * len(kept)
    return plain, origin + [len(text)]


def _needles(value, kind):
    """The whole value, whatever separates its words; for a person, each word on its own too."""
    if not re.fullmatch("[A-Za-z]+", kind):  # put_back would not read the token back
        raise ValueError(f"kind {kind!r}: letters A to Z only")
    kind, words = kind.upper(), re.findall(r"\w+", _fold(value)[0])
    needles = [(r"\W{0,4}".join(words), re.IGNORECASE)] if words else []
    for word in words if kind == "PERSON" else []:
        if word.lower() in SMALL_WORDS:
            needles.append((f"(?:{word.capitalize()}|{word.upper()})", 0))
        elif len(word) > 1 and word.lower() not in TITLES:
            needles.append((word, re.IGNORECASE))
    return [(kind, re.compile(EDGE + needle + EDGE, flags)) for needle, flags in needles]


def _name(match):
    return f"[{match[1].upper()}_{match[2]}]"


def swap_out(text, known=None, vault=None):
    """`known` maps a value to its kind, letters A to Z: {"Claire Fontaine": "PERSON"}. Returns (safe text, vault)."""
    vault = dict(vault or {})
    plain, origin = _fold(text)
    finders = PATTERNS + [pair for value, kind in (known or {}).items() for pair in _needles(value, kind)]
    # A date is recognised only to be left alone.
    spans = [(m.start(), m.end(), m.lastgroup or kind) for kind, finder in finders for m in finder.finditer(plain) if m.lastgroup != "DATE"]

    # Two matches that overlap become one, over both and named after the longer: dropping one would leave its end in clear.
    kept = [(0, 0, "")]
    for start, end, kind in sorted(spans, key=lambda span: (span[0], -span[1])):
        first, last, name = kept[-1]
        if start < last:
            kept[-1] = (first, max(end, last), kind if end - start > last - first else name)
        else:
            kept.append((start, end, kind))

    tokens = {value: token for token, value in vault.items()}
    taken = {_name(m) for m in TOKEN.finditer(text)} | set(vault)  # a token typed by the author is not ours
    out, last, counts = "", 0, {}
    for start, end, kind in [(origin[first], origin[end], name) for first, end, name in kept[1:]]:
        value = text[start:end]
        while value not in tokens:
            counts[kind] = counts.get(kind, 0) + 1
            token = f"[{kind}_{counts[kind]}]"
            if token not in taken:
                tokens[value], vault[token] = token, value
        out += text[last:start] + tokens[value]
        last = end
    return out + text[last:], vault


def put_back(answer, vault):
    """Returns the text, the tokens the answer dropped, and those the vault never issued."""
    seen = {_name(m) for m in TOKEN.finditer(answer)}
    text = TOKEN.sub(lambda m: vault.get(_name(m), m[0]), answer)
    return {"text": text, "missing": [t for t in vault if t not in seen], "unknown": sorted(seen - set(vault))}
