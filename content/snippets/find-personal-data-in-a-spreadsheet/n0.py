"""Which columns of a table hold personal data, told from the header and from the values.

For each column: what the values show (email, phone, IBAN, French social security number,
payment card, IPv4 address), counted cell by cell, and what the header announces (name,
address, birth date, identity document, health). IBAN, card and social security number are
kept only when their check digits are right. Values are searched inside the cell too, so a
free-text column counts.

"header_only" lists the kinds the values are never searched for and the header did not
announce: for those, "nothing found" means "not looked at". So a column "Client" full of
names comes out empty, and so does a health remark in a comment column.

Phone numbers are recognised when they start with 0, 00 or +: national numbers written
otherwise (North America, Spain, Italian mobiles) are missed, as is a number typed as a
number, which lost its leading zero. The card and IPv4 tests also accept some order numbers
and version numbers: read the counts.
"""

import re
import unicodedata

HEADERS = {
    "name": "nom|prenom|name|surname|firstname|lastname", "email": "email|e mail|mail|courriel",
    "phone": "tel|telephone|phone|mobile|portable|gsm", "birth date": "naissance|naiss|birth|birthdate|dob",
    "address": "adresse|address|rue|street|code postal|postcode|zip", "iban": "iban",
    "social security number": "nir|securite sociale|secu|ssn", "payment card": "carte bancaire|card number",
    "identity document": "passeport|passport|cni", "ip address": "ip",
    "health": "sante|health|diagnostic|allergie|allergy|handicap|disability",
}
HEADER_ONLY = ("name", "address", "birth date", "identity document", "health")
NOT_A_PERSON = "produit|product|article|fichier|file"

# Searched in this order; what one pattern recognises is blanked for the next ones.
PATTERNS = {
    "email": r"(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+",
    "iban": r"(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?:[ -]?[A-Za-z0-9]{4}){2,7}(?:[ -]?[A-Za-z0-9]{1,3})?(?![A-Za-z0-9])",
    "social security number": r"(?<!\w)[1-478] ?\d\d ?\d\d ?(?:\d\d|2[ABab]) ?\d{3} ?\d{3} ?\d\d(?!\w)",
    "payment card": r"(?<![\w+])[2-6](?:[ -]?\d){12,18}(?!\w)",
    "phone": r"(?<![\w+])(?<!\d[ .-])(?:(?:\+|00|0)[ .-]?[1-9](?:[ .-]?\d){7,12}|0\d{2,3}/\d{2,3}(?:[ .]?\d\d){2})(?!\w)",
    "ip address": r"(?<![\w.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?!\w|\.\d)",
}


def _iban_ok(found):
    code = re.sub("[ -]", "", found.upper())
    return int("".join(str(int(char, 36)) for char in code[4:] + code[:4])) % 97 == 1


def _card_ok(found):
    digits = [int(char) for char in found if char.isdigit()]
    doubled = sum(sum(divmod(2 * digit, 10)) for digit in digits[-2::-2])
    return (sum(digits[-1::-2]) + doubled) % 10 == 0


def _nir_ok(found):
    code = found.upper().replace(" ", "").replace("2A", "19").replace("2B", "18")
    return 97 - int(code[:13]) % 97 == int(code[13:])


CHECKS = {"iban": _iban_ok, "payment card": _card_ok, "social security number": _nir_ok}


def header_kinds(header):
    """The kinds of data a column header announces."""
    spaced = re.sub(r"([a-z])([A-Z])", r"\1 \2", str(header or ""))
    plain = unicodedata.normalize("NFKD", spaced).encode("ascii", "ignore").decode().lower()
    words = " " + " ".join(re.findall(r"[a-z]+", plain)) + " "
    kinds = {kind for kind, names in HEADERS.items() if re.search(f" (?:{names})s? ", words)}
    if re.search(f" (?:{NOT_A_PERSON})s? ", words):
        kinds.discard("name")
    if kinds & {"email", "ip address"}:
        kinds.discard("address")
    return [kind for kind in HEADERS if kind in kinds]


def value_kinds(cell):
    """The kinds of data found inside one cell."""
    text = unicodedata.normalize("NFKC", "" if cell is None else str(cell))
    text = re.sub("[\u200b-\u200d\u2060\ufeff]", "", text)
    text = re.sub("[\u2010-\u2015]", "-", text)
    text = re.sub(r" ?\(0\) ?", " ", text)  # +33 (0)6 ... is one number
    found = set()

    def blank(match, kind):
        if not CHECKS.get(kind, bool)(match[0]):
            return match[0]
        found.add(kind)
        return " | "

    for kind, pattern in PATTERNS.items():
        text = re.sub(pattern, lambda match: blank(match, kind), text)
    return found


def scan_table(headers, rows):
    """One report per column: {"column", "filled", "findings", "header_only"}."""
    report = []
    for index, header in enumerate(headers):
        cells = [row[index] for row in rows if index < len(row)]
        cells = [cell for cell in cells if cell is not None and str(cell).strip()]
        seen = [value_kinds(cell) for cell in cells]
        counts = {kind: sum(kind in kinds for kinds in seen) for kind in PATTERNS}
        findings = [{"kind": kind, "source": "values", "cells": n} for kind, n in counts.items() if n]
        announced = header_kinds(header)
        findings += [{"kind": kind, "source": "header", "cells": 0} for kind in announced if not counts.get(kind)]
        unseen = [kind for kind in HEADER_ONLY if kind not in announced]
        report.append({"column": header, "filled": len(cells), "findings": findings, "header_only": unseen})
    return report
