"""
Swap personal data for numbered tokens before a model call, then put it back.

Rung N0. Deterministic, standard library only. `swap_out` returns the text to
send and a vault; `put_back` takes the answer and the vault. The call in
between is yours: nothing here opens a connection.

It replaces what has a shape (email address, phone number, IBAN, long digit
run such as a card or social security number) and what you already know: pass
the names and addresses of the customer record in `known`. It does not see a
name you did not pass, a postal address, a date of birth, a user name, or what
the text tells about somebody.

Every spelling gets its own token, which is what makes the return exact:
"Claire" and "CLAIRE" are two tokens. Since a value replaced by mistake comes
back too, the patterns are loose on purpose: a false positive costs the model
one word, a miss sends somebody's data out.

Keep one vault per conversation, on your side, and pass it again at each turn
so that tokens stay stable. A vault shared between two people would let one
type "[PERSON_1]" and read the other's name. If the answer is JSON or HTML,
parse or escape it before putting values back.
"""

import re
import unicodedata

PATTERNS = {
    # The lookbehind starts a match only at the beginning of a word: without it,
    # a long run of letters with no @ takes quadratic time.
    "EMAIL": re.compile(r"(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+"),
    "IBAN": re.compile(r"(?<!\w)[A-Za-z]{2}\d{2}(?: ?[A-Z0-9]){11,30}(?!\w)"),
    # 0, 00 or + then eight to fourteen digits, or the North American 3-3-4.
    # A date followed by a time has as many digits: it is left alone.
    "PHONE": re.compile(
        r"(?<![\w+])(?!\d\d([ ./-])\d\d\1(?:19|20)\d\d(?!\d))(?:\+|00|0)(?:[ ./()-]{0,3}\d){8,14}(?!\d)"
        r"|(?<!\w)\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?!\w)"
    ),
    "NUMBER": re.compile(r"(?<!\w)\d(?:[ .-]?\d){11,23}(?!\w)"),
}
# Models escape brackets in Markdown, or change the case: both are read back.
TOKEN = re.compile(r"\\?\[([A-Za-z]+)\\?_(\d+)\\?\]")
# Words of three letters found in names and everywhere else.
SMALL_WORDS = {"des", "les", "del", "der", "den", "van", "von", "the", "mme", "mrs"}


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
    words = re.findall(r"\w+", _fold(value)[0])
    alone = [w for w in words if len(w) > 2 and w.lower() not in SMALL_WORDS] if kind == "PERSON" else []
    for needle in [words] * bool(words) + [[word] for word in alone]:
        yield re.compile(r"(?<!\w)" + r"\W{0,3}".join(needle) + r"(?!\w)", re.IGNORECASE)


def _name(match):
    return f"[{match[1].upper()}_{match[2]}]"


def swap_out(text, known=None, vault=None):
    """`known` maps a value to its kind: {"Claire Fontaine": "PERSON"}. Returns (safe text, vault)."""
    vault = dict(vault or {})
    plain, origin = _fold(text)
    finders = list(PATTERNS.items()) + [(k, n) for v, k in (known or {}).items() for n in _needles(v, k)]
    spans = [(m.start(), m.end(), kind) for kind, finder in finders for m in finder.finditer(plain)]

    # Longest first, so that a name never breaks the email address it sits in.
    covered, kept = bytearray(len(plain)), []
    for start, end, kind in sorted(spans, key=lambda span: span[0] - span[1]):
        if not any(covered[start:end]):
            covered[start:end] = b"\x01" * (end - start)
            kept.append((origin[start], origin[end], kind))

    tokens = {value: token for token, value in vault.items()}
    taken = {_name(m) for m in TOKEN.finditer(text)} | set(vault)  # a token typed by the author is not ours
    out, last, counts = "", 0, {}
    for start, end, kind in sorted(kept):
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
