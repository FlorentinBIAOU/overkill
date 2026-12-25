"""Prepare one message per recipient from a template and a table. Nothing is sent.

Level N0. Deterministic, standard library only. A template tool fills the holes;
the work is in deciding which rows must not go out. Every row ends up either in
`ready` or in `held` with one reason, the first one met. Reasons name the column,
never the value, so the report can be logged.

A fallback applies to an empty cell, never to a missing column: a misspelled
column would otherwise send the fallback to everybody. A cell with no letter or
digit ("-", "?"), or holding only an export marker ("NULL", "NaN") or an error
that Excel, LibreOffice or Google Sheets writes in English or French ("#N/A",
"#VALUE!", "#NOM?", "Err:502"), whatever the case, counts as empty. That list is
closed: "#ORD_1042" is a value, and so is an error in another language, which
goes out as it is. Every row sharing an address is held. Names are not recased:
the ones listed in `names` are flagged when written all in capitals or all in
lower case, and held when they contain a "?". Every value must be text: format
amounts and dates yourself.

A value is held as wrongly decoded when it carries the usual traces of UTF-8
read as Windows-1252 or as an old Mac or DOS encoding. Other damage goes out as
it is: a letter simply lost, or "René" turned into "RenÈ".

In the HTML part values are escaped, and a field that starts a quoted or bare
href or src must be an http(s) link. Further inside a link, in an href, a src or
after "https://" in any part, the value is percent-encoded, except "/" and "@",
and the "+" of a number in a tel: or sms: link: hand it over raw. A piece of
address with its own "?" or "&" has to be a whole link in its own column. That
does not cover a field placed inside a script, a style, an event handler or
another unquoted attribute: keep fields out of those places. Read the table with
your own reader, then hand each ready message to your mail library.
"""

import html as html_lib
import re
import unicodedata
from collections import Counter
from urllib.parse import quote

FIELD = re.compile(r"\{\{([^{}]*)\}\}")
# Read on the template text just before a field: does the field open a link, sit in a phone number, or further inside a link?
PLACES = {"opens": re.compile(r"""(?:href|src)\s*=\s*["']?\s*\Z""", re.I),
          "phone": re.compile(r"""(?:href|src)\s*=\s*["']?\s*(?:tel|sms):[^\s"'<>?&]*\Z""", re.I),
          "inside": re.compile(r"""(?:(?:href|src)\s*=\s*(?:"[^"]*|'[^']*|[^\s"'>]+)|https?://[^\s"'<>]*)\Z""", re.I)}
KEPT = {"inside": "/@", "phone": "/@+"}  # not percent-encoded in a link; a phone number needs its "+"
ADDRESS = re.compile(r'[^\s@,;<>()\[\]:\\".]+(?:\.[^\s@,;<>()\[\]:\\".]+)*@(?:[^\s@,;<>()\[\]:\\".]+\.)+[^\s@,;<>()\[\]:\\".]{2,}')
# A closed list: the errors Excel, LibreOffice and Google Sheets write in English and French. "#ORD_1042" is a value.
MARKER = re.compile(r"#(?:null|nul|div/0|value|valeur|ref|réf|num|nombre|error|erreur|spill|propagation|epars|calc|name|nom|field|champ|blocked|bloqué|connect|connexion|busy|occupé|unknown"
                    r"|inconnu|external|python|timeout)\s?!|#(?:name|nom|addin|macro)\s?\?|#(?:getting_data|chargement_donnees|fmt)|loading\.\.\."
                    r"|#?n/[ad]|err\s?:\s?[0-9]{3}|null|undefined|\((null|vide|blank)\)", re.I)
TAIL = "[\x80-\xbf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]"  # what the last bytes of a UTF-8 letter look like in Windows-1252
MOJIBAKE = re.compile(f"(?=[^\x00-\x7f])(?:[{chr(0xFFFD)}{chr(0xD800)}-{chr(0xDFFF)}]|[ÂÃÄÅ]{TAIL}|([Æ-ß]{TAIL}){{2}}"
                      f"|á[º»]{TAIL}|È[˜™š›]|Ì[€‚ƒˆŠŒ§\x81]|([à-ï]{TAIL}{{2}}){{2}}|â€|ðŸ|(?<=[a-z])[ÂÃ](?![A-Za-z])|[√├≈┼¬┬][^\\s0-9])")
CONTROL = re.compile(r"[\x00-\x1f\x7f-\x9f" + chr(0x2028) + chr(0x2029) + "]")
BLANK = " \t\r\n\f\v\xa0" + "".join(map(chr, (0x2009, 0x202F, 0x3000, 0xFEFF, 0x200B)))


def _clean(value):
    return unicodedata.normalize("NFC", value).replace("\r\n", "\n").strip(BLANK)


def _is_address(value):
    return value.isprintable() and ADDRESS.fullmatch(value) is not None


def _first(checks):
    return next((reason for wrong, reason in checks if wrong), None)


def _parse(template):
    """The template as pieces: the text before each field, its name, and its place in a link."""
    rest = FIELD.sub(lambda m: "" if re.fullmatch(r"[\w '\-]+", m[1].strip()) else "{{", template)
    if "{{{" in template or "{{" in rest or re.search(r"\{\w+\}", rest):
        raise ValueError("unreadable placeholder in template")
    texts, names = FIELD.split(template)[::2], [*(name.strip() for name in FIELD.findall(template)), ""]
    befores = ["x".join(texts[: i + 1]) for i in range(len(texts))]
    return list(zip(texts, names, [next((p for p in PLACES if PLACES[p].search(b)), "") for b in befores]))


def _fill(pieces, values, escape=str):
    return "".join(text + (quote(values[name], safe=KEPT[place]) if place in KEPT else escape(values[name])) for text, name, place in pieces)


def prepare(rows, *, subject, text, names, html=None, fallbacks=None, address="email"):
    subject, text, page = (_parse(_clean(template)) for template in (subject, text, html or ""))
    fields = dict.fromkeys(name for _, name, _ in subject + text + page if name)
    links = {name for _, name, place in page if place == "opens"}
    table = [{_clean(k) if k is not None else None: v for k, v in r.items()} for r in rows]
    addresses = [_clean(r[address]) if isinstance(r.get(address), str) else "" for r in table]
    seen = Counter(a.lower() for a in addresses if _is_address(a))
    ready, held, fallbacks = [], [], fallbacks or {}

    for number, (row, to) in enumerate(zip(table, addresses), start=1):
        values, warnings = {"": ""}, []  # the last piece of a template has no field
        reason = _first([
            (None in row, "more cells than columns"),
            (all(v is None or (isinstance(v, str) and not _clean(v)) for v in row.values()), "empty row"),
            (address not in row, f"no column: {address}"),
            (not _is_address(to), "not a single email address"),
            (seen[to.lower()] > 1, "address on several rows")])
        for field in [] if reason else fields:
            raw = "" if row.get(field) is None else row[field]
            value = _clean(raw) if isinstance(raw, str) else ""
            empty = MARKER.fullmatch(value) or value in ("NaN", "nan") or not any(c.isalnum() for c in value)
            reason = _first([
                (field not in row, f"no column: {field}"),
                (not isinstance(raw, str), f"value is not text: {field}"),
                (empty and field not in fallbacks, f"no usable value: {field}"),
                (not empty and MOJIBAKE.search(raw), f"wrongly decoded value: {field}"),
                (not empty and field in names and "?" in value, f"question mark in a name: {field}"),
                (not empty and field in links and not re.match("https?://", value, re.I), f"link is not http(s): {field}")])
            if reason:
                break
            if empty:
                warnings.append(f"fallback used: {field}")
            elif field in names and sum(c.isalpha() for c in value) > 1 and (value == value.upper()) != (value == value.lower()):
                warnings.append(f"all capitals or all lower case: {field}")
            values[field] = fallbacks[field] if empty else value
        reason = reason or (CONTROL.search(_fill(subject, values)) and "line break or control character in subject")
        if reason:
            held.append({"row": number, "reason": reason})
            continue
        ready.append({"row": number, "to": to, "subject": _fill(subject, values), "text": _fill(text, values),
                      "warnings": warnings, **({} if html is None else {"html": _fill(page, values, html_lib.escape)})})
    return {"ready": ready, "held": held}
