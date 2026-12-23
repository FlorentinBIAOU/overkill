"""Prepare one message per recipient from a template and a table. Nothing is sent.

Level N0. Deterministic, standard library only. A template tool fills the holes;
the work is in deciding which rows must not go out. Every row ends up either in
`ready` or in `held` with one reason, the first one met. Reasons name the column,
never the value, so the report can be logged.

A fallback applies to an empty cell, never to a missing column: a misspelled
column would otherwise send the fallback to everybody. A cell with no letter or
digit ("-", "?"), or holding only a spreadsheet or export marker ("#N/A",
"NULL"), counts as empty. Every row sharing an address is held. Names
are not recased: the ones listed in `names` are only flagged when written all in
capitals or all in lower case. Every value must be text: format amounts and
dates yourself.

In the HTML part values are escaped, and a field that starts a quoted or bare
href or src must be an http(s) link. That does not cover a field placed inside
a script, a style, an event handler or an unquoted attribute: keep fields out
of those places. Read the table with your own reader, then hand each ready
message to your mail library.
"""

import html as html_lib
import re
import unicodedata
from collections import Counter

FIELD = re.compile(r"\{\{([^{}]*)\}\}")
NAME = re.compile(r"[\w '\-]+")
LINK = re.compile(r"""(?:href|src)\s*=\s*["']?\s*\{\{([^{}]*)\}\}""", re.I)
ADDRESS = re.compile(r'[^\s@,;<>()\[\]:\\"]+@(?:[^\s@,;<>()\[\]:\\".]+\.)+[^\s@,;<>()\[\]:\\".]{2,}')
MARKERS = {"n/a", "#n/a", "null", "undefined", "#ref!", "#value!", "#name?", "#div/0!"}
MOJIBAKE = re.compile(chr(0xFFFD) + r"|[ÃÂ][\x80-\xbf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]|â€")
CONTROL = re.compile(r"[\x00-\x1f\x7f-\x9f" + chr(0x2028) + chr(0x2029) + "]")
BLANK = " \t\r\n\f\v\xa0" + "".join(map(chr, (0x2009, 0x202F, 0x3000, 0xFEFF, 0x200B)))


def _clean(value):
    return unicodedata.normalize("NFC", value).replace("\r\n", "\n").strip(BLANK)


def _is_address(value):
    return value.isprintable() and ADDRESS.fullmatch(value) is not None


def _fill(template, values, escape=str):
    return FIELD.sub(lambda m: escape(values[m[1].strip()]), template)


def prepare(rows, *, subject, text, names, html=None, fallbacks=None, address="email"):
    templates = [_clean(t) for t in (subject, text, html or "")]
    for template in templates:
        rest = FIELD.sub(lambda m: "" if NAME.fullmatch(m[1].strip()) else "{{", template)
        if "{{" in rest or re.search(r"\{\w+\}", rest):
            raise ValueError("unreadable placeholder in template")
    fields = dict.fromkeys(m.strip() for t in templates for m in FIELD.findall(t))
    links = {m.strip() for m in LINK.findall(templates[2])}
    table = [{_clean(k) if k is not None else None: v for k, v in r.items()} for r in rows]
    addresses = [_clean(r[address]) if isinstance(r.get(address), str) else "" for r in table]
    seen = Counter(a.lower() for a in addresses if _is_address(a))
    ready, held = [], []

    for number, (row, to) in enumerate(zip(table, addresses), start=1):
        values, warnings, reason = {}, [], None
        if None in row:
            reason = "more cells than columns"
        elif all(v is None or (isinstance(v, str) and not _clean(v)) for v in row.values()):
            reason = "empty row"
        elif address not in row:
            reason = f"no column: {address}"
        elif not _is_address(to):
            reason = "not a single email address"
        elif seen[to.lower()] > 1:
            reason = "address on several rows"
        for field in [] if reason else fields:
            raw = "" if row.get(field) is None else row[field]
            value = _clean(raw) if isinstance(raw, str) else ""
            if field not in row:
                reason = f"no column: {field}"
            elif not isinstance(raw, str):
                reason = f"value is not text: {field}"
            elif value.lower() in MARKERS or not any(c.isalnum() for c in value):
                if field in (fallbacks or {}):
                    value = fallbacks[field]
                    warnings.append(f"fallback used: {field}")
                else:
                    reason = f"no usable value: {field}"
            elif MOJIBAKE.search(value):
                reason = f"wrongly decoded value: {field}"
            elif field in links and not re.match(r"https?://", value, re.I):
                reason = f"link is not http(s): {field}"
            elif field in names and sum(c.isalpha() for c in value) > 1 and value.upper() != value.lower():
                if value in (value.upper(), value.lower()):
                    warnings.append(f"all capitals or all lower case: {field}")
            if reason:
                break
            values[field] = value
        title = "" if reason else _fill(templates[0], values)
        if not reason and CONTROL.search(title):
            reason = "line break or control character in subject"
        if reason:
            held.append({"row": number, "reason": reason})
            continue
        extra = {} if html is None else {"html": _fill(templates[2], values, html_lib.escape)}
        ready.append({"row": number, "to": to, "subject": title, **extra,
                      "text": _fill(templates[1], values), "warnings": warnings})
    return {"ready": ready, "held": held}
