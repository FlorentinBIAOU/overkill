"""
Read a CV: contact details by pattern, everything else under its own heading.

Rung N0. No model, no service, and no opinion: this reads what the page says
and neither scores, ranks nor sorts anybody.

A CV has no format, but it has headings, and the headings carry the layout.
Text is cut into runs with their position; a sidebar counts as a column when
its headings start on the same vertical and few runs cross it, so a heading
that is merely centred opens none. Each run then goes under the last heading
above it in its own column. `pdftotext -layout` prints the sidebar and the main
text on the same lines instead. Two columns that begin under a full-width part
are not told apart: that is the breaking point of this entry.

A heading is known by its words, in French or English. Once two of them share
a font, a size and a case that the body does not use, a line on its own in that
style is a heading too, whatever it says: "Mes engagements" closes the skills
section instead of being filed in it. Its kind is then `other`. Printed like
the body, it is not seen, and its lines stay in the section above. Job titles
printed like the headings each open a section of their own. Headings side by
side on one line give one section of kind `mixed`, a tab between the columns.

What comes back is the text as written, line by line, a tab where the page
leaves a gap. Jobs are not split into title, employer and dates, and the name
is not guessed: it is among the lines of the `header` section, above the first
heading.

A phone number with no country prefix is read in the `region` you pass, and
`assumed_region` says so: 01 97 is a valid start in France and in Benin. Every
contact names its section, because an address found under "Références" belongs
to somebody else. A line with an @ or eight digits that gave no contact goes to
`to_check`, and `not_found` lists the kinds that no heading announced.

It reads PDF only, and raises on anything else: export a Word file to PDF
first. A link hidden behind a word or an icon is not returned, and hidden text
is read like the rest. A scanned page has no text, and `reason` says so. A
Europass PDF can carry its data as an attached XML file: when it is there, read
that instead. Reading the PDF takes nearly all the time: a dense CV of several
pages costs more than the class this entry gives, above all in Python.
"""

import io
import re
import unicodedata
from itertools import dropwhile, takewhile

import pdfplumber
from phonenumbers import PhoneNumberFormat, PhoneNumberMatcher, format_number

# Whole headings, once reduced to their letters: "Expérience :" is "experience".
KINDS = {
    "experience": r"(mes)?(experiences?|parcours|stages|emplois)(pro|professionnel(le)?s?)?(et)?(stages?)?(ans)?|(work|professional|relevant)experience|(employment|work|career)history|employment",
    "education": r"(mes)?(formations?|etudes|diplomes?|cursus)(academiques?|initiale|scolaires?|universitaires?)?(et|and)?(formations?|diplomes?|certifications?)?|parcours(scolaire|universitaire|deformation)|education(and)?(training|qualifications)?|qualifications|academicbackground",
    "skills": r"(mes|key|core|technical|soft|hard|domainesde)?(competences?|competencies|savoirfaire|savoiretre|skills)(techniques?|professionnelles?|cles|principales|informatiques?|transversales|linguistiques)?(et|and)?(outils|tools)?",
    "other": r"contacts?|coordonnees|profile?|(professional)?summary|objective|personalstatement|apropos(demoi)?|aboutme|atouts|qualites|langues?(etrangeres)?(et)?(loisirs)?|languages?|centresdinterets?(et)?(loisirs)?|loisirs|hobbies|interests|references?|certifications?|projets|projects|benevolat|volunteer(ing|experience)|informationspersonnelles|personaldetails|permis",
}
EMAIL = re.compile(r"[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63})+")
# Eight digits in a row or more, on a line that carries no year.
DIGITS = re.compile(r"(?!.*\b(?:19|20)\d\d\b).*\d(?:[ .()-]{0,2}\d){7}")
SAME_LINE, GAP, MARGIN, NEW_COLUMN = 3, 12, 5, 60  # in points, a 72nd of an inch


def read_resume(pdf_bytes: bytes, region: str) -> dict:
    """The contacts and the sections of a CV; `region` is a country code such as "FR"."""
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as document:
        words = [page.extract_words(extra_attrs=["fontname", "size"]) for page in document.pages]
    lines = [pdfplumber.utils.cluster_objects(page, "bottom", SAME_LINE) for page in words]
    sections = _sections([[_runs(line) for line in page] for page in lines])
    contacts, to_check = [], []
    for title, line in ((section["title"], line) for section in sections for line in section["lines"]):
        phones = list(PhoneNumberMatcher(line, region))
        found = [("email", mail, None) for mail in EMAIL.findall(line)]
        found += [("phone", format_number(phone.number, PhoneNumberFormat.E164),
                   None if re.match(r"\(?(\+|00)", phone.raw_string) else region) for phone in phones]
        contacts += [{"kind": k, "value": v, "section": title, "assumed_region": assumed} for k, v, assumed in found]
        if "@" in EMAIL.sub("", line) or (DIGITS.match(line) and not phones):
            to_check.append(line)
    return {"contacts": contacts, "sections": sections, "to_check": to_check, "reason": None if any(words) else "no text in this file",
            "not_found": [k for k in ("experience", "education", "skills") if k not in [s["kind"] for s in sections]]}


def _runs(line) -> list:
    """The words of one line, glued together unless a wide gap parts them."""
    runs = []
    for word in sorted(line, key=lambda w: w["x0"]):
        gap = word["x0"] - runs[-1]["end"] if runs else GAP
        if gap >= GAP:
            runs.append({"text": "", "x": word["x0"], "font": (word["fontname"], round(word["size"], 1))})
        runs[-1].update(end=word["x1"], text=runs[-1]["text"] + (" " if 1 < gap < GAP else "") + word["text"])
    return [_label(run) for run in runs if any(map(str.isalnum, run["text"]))]


def _label(run: dict) -> dict:
    """The run, with its style and the kind of heading it is, if it is one."""
    text = unicodedata.normalize("NFKC", run["text"])
    letters = re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", text).lower())
    kind = next((kind for kind, words in KINDS.items() if re.fullmatch(words, letters)), None)
    return {**run, "text": text, "kind": kind, "style": (run["font"], text.isupper())}


def _columns(page) -> list:
    """The page, cut where headings begin a second column and hardly anything contradicts it."""
    body = [run for line in dropwhile(lambda line: not any(run["kind"] for run in line), page) for run in line]
    starts = [min((run["x"] for run in body), default=0)]
    for x in sorted(run["x"] for run in body if run["kind"]):
        # An icon may push a heading in: the column begins where the text around it does.
        x = min(run["x"] for run in body if x - NEW_COLUMN / 2 <= run["x"] <= x)
        left, right = [r for r in body if r["x"] < x - MARGIN], [r for r in body if r["x"] >= x - MARGIN]
        above = takewhile(lambda run: not run["kind"], right)
        # Against it: text running across, and dates at the right margin, aligned with no heading.
        against = sum(r["end"] > x + MARGIN for r in left) + sum(r["x"] > x + MARGIN for r in above)
        if x - starts[-1] > NEW_COLUMN and against * 5 <= len(right):
            starts.append(x)
    place = lambda run: max((i for i, x in enumerate(starts) if x <= run["x"] + MARGIN), default=0)
    return [[part for line in page if (part := [run for run in line if place(run) == i])] for i in range(len(starts))]


def _sections(pages) -> list:
    runs = [run for page in pages for line in page for run in line]
    known = [run["style"] for run in runs if run["kind"]]
    styles = {style for style in set(known)
              if known.count(style) > 1 and known.count(style) * 3 >= sum(run["style"] == style for run in runs)}
    sections = [{"kind": "header", "title": "header", "lines": []}]
    for page in pages:
        carried = sections[-1]  # a page may start in the middle of a section
        # The main column last: the one that holds the most text.
        for column in sorted(_columns(page), key=lambda column: sum(len(run["text"]) for line in column for run in line)):
            section = carried
            for line in column:
                titles = [run for run in line if run["kind"] or (len(line) == 1 and run["style"] in styles)]
                others = [run["text"] for run in line if run not in titles]
                if titles:
                    kind = "mixed" if len(titles) > 1 else titles[0]["kind"] or "other"
                    sections.append(section := {"kind": kind, "title": "\t".join(run["text"] for run in titles), "lines": []})
                if others:
                    section["lines"].append("\t".join(others))
    return sections
