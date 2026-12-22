"""Which columns of a table hold personal data, told from the header and from the values.

For each column: what the values show (email, phone, IBAN, French social security number,
payment card, IPv4 address), counted cell by cell, and what the header announces (those kinds,
and name, address, birth date, identity document, health). Values are searched inside the cell
too, so a free-text column counts. IBAN, card and social security number are read in the values
only when their check digits are right: a number that is masked, mistyped or cut short, or a
social security number from another country, is reported only if the header announces it.

"header_only" lists the kinds the values are never searched for and the header did not
announce: for those, "nothing found" means "not looked at". So a column "Client" full of
names comes out empty, and so does a health remark in a comment column.

Phone numbers are recognised when they start with 0, 00 or +: national numbers written
otherwise (North America, Spain, Italian mobiles) are missed, as is a number typed as a
number, which lost its leading zero.

A shape is not proof, even when every cell counts: open the column. The phone test also takes
barcodes and padded references that start with 0, the card test some 16-digit order numbers,
the IPv4 test version numbers. Cards are looked for with 15 or
16 digits, or 17 to 19 written without spaces. One of 14 digits is recognised only in groups of
4, 6 and 4, because a French company number (SIRET) has the same length and check digit.
"""

import re
import unicodedata

HEADERS = {
    "name": "nom|prenom|name|surname|firstname|lastname", "email": "email|e mail|mail|courriel",
    "phone": "tel|telephone|phone|cellphone|mobile|portable|gsm|fax", "ip address": "ip",
    "birth date": "naissance|naiss|birth|birthdate|birthday|dob|anniversaire|ne (?:e )?le|nee le",
    "address": "adresse|address|rue|street|code postal|postal code|postcode|zip",
    "iban": "iban|rib|compte bancaire|bank account",
    "social security number": "nir|nss|ssn|secu|securite sociale|social (?:security|insurance)|national insurance"
                              "|(?:n|no|num|numero) (?:ss|insee)",
    "payment card": "carte (?:bancaire|bleue|de credit|de paiement)|(?:credit|debit|payment|bank) card|(?:n|no|num|numero) (?:de )?(?:carte(?= $)|cb)"
                    "|(?<!id )(?<!identity )(?<!loyalty )(?<!gift )card (?:number|no)",
    "identity document": "passeport|passport|cni|(?:piece|carte) d identite|identity (?:document|card)|id card",
    "health": "sante|health|diagnostic|allergie|allergy|handicap|disability",
}
HEADER_ONLY = ("name", "address", "birth date", "identity document", "health")
NOT_A_PERSON = "produit|product|article|fichier|file"

# Searched in this order; what one pattern recognises is blanked for the next ones.
PATTERNS = {
    "email": r"(?<![\w.+-])[\w.+-]+@[\w-]+(?:\.[\w-]+)+",
    "iban": r"(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?:[ -]?[A-Za-z0-9]{4}){2,7}(?:[ -]?[A-Za-z0-9]{1,3})?(?![A-Za-z0-9])",
    "social security number": r"(?<!\w)[1-478] ?\d\d ?\d\d ?(?:\d\d|2[ABab]) ?\d{3} ?\d{3} ?\d\d(?!\w)",
    "payment card": r"(?<![\w+])(?<!\d[.,])(?:(?:[456]\d|2[2-7]|35)(?:[ -]?\d){14}|[456]\d{16,18}|3[47](?:[ -]?\d){13}"
                    r"|3(?:0[0-59]|[689]\d)\d[ -]\d{6}[ -]\d{4})(?!\w)",
    # Not after a decimal separator, not a dotted or dashed date, not a decimal number such as 0.333333333.
    "phone": r"(?<![\w+])(?<!\d[ .,-])(?!\d\d[.-]\d\d[.-]\d{4}(?!\d))(?:(?:\+|00|0(?!\.\d+(?!\.?\d)))[ .-]?[1-9]"
             r"(?:[ .-]?\d){7,12}|0\d{2,3}/\d{2,3}(?:[ .]?\d\d){2})(?!\w)",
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
    plain = unicodedata.normalize("NFKD", str(header or ""))
    plain = re.sub("[\u0300-\u036f\u200b-\u200d\u2060\ufeff]", "", plain)
    spaced = re.sub(r"([a-z])([A-Z])", r"\1 \2", plain).lower()
    words = " " + " ".join(re.findall(r"[a-z]+", spaced)) + " "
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
        cells = [cell for row in rows for cell in row[index:index + 1] if cell is not None and str(cell).strip()]
        seen = [value_kinds(cell) for cell in cells]
        counts = {kind: sum(kind in kinds for kinds in seen) for kind in PATTERNS}
        findings = [{"kind": kind, "source": "values", "cells": n} for kind, n in counts.items() if n]
        announced = header_kinds(header)
        findings += [{"kind": kind, "source": "header", "cells": 0} for kind in announced if not counts.get(kind)]
        unseen = [kind for kind in HEADER_ONLY if kind not in announced]
        report.append({"column": header, "filled": len(cells), "findings": findings, "header_only": unseen})
    return report
