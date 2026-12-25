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

A heading is known by its words, in French or English, and by its look: a font, a
size and a case. When known words have a look that is not that of the text, only
that look makes a heading: "Formation" in a list of skills stays there, and a real
heading printed like the text is missed, its lines left in the section above. A
line on its own in that look is a heading too, whatever it says: "Mes engagements"
closes the skills section instead of being filed in it, and its kind is `other`.
So each job title printed like the headings, alone on its line, opens a section of
its own, however many there are, and so does "Projets" in bold under a job. Two
such words in a list set in a size of its own, under a lone heading, make each of
its lines a heading. A line that starts with a bullet does not, nor "SAP" when
only capitals set the headings apart; "POWER BI", longer than five characters,
does. A lone heading in the look of the job titles, under two others of about its
size, is missed.

When no look stands out, as in a CV of one font, or one where job titles hold as
much as its text does, only the words tell: "Formation" alone on a line opens a
section even in a list of skills, unless a bullet or a dash is set right against
it, and "Mes engagements" is filed in the section above. Headings side by side on
one line give one section of kind `mixed`, a tab between the columns.

What comes back is the text as written, line by line, a tab where the page leaves
a gap. A date set more than three points above or below its job comes out on a
line of its own. Letters spread out for effect may keep their spaces, in
JavaScript. Jobs are not split into title, employer and dates, and the name is not
guessed: it is among the lines of the `header` section, above the first heading.

A phone number with no country prefix is read in the `region` you pass, and
`assumed_region` says so: 01 97 is a valid start in France and in Benin. Every
contact names its section, because an address found under "Références" belongs
to somebody else. Dates are set aside first: 2019 – 2022 is never a phone number,
even where one could be written that way. Any other figure shaped like a number of
the region is returned as one: "ISO 9001 2015" is, in Tunisia. The Python and
JavaScript libraries do not draw that line at the same place: "12 000 000" is a
number in Austria for the second only.

A line goes to `to_check` when an @ or eight digits in a row are left on it once
its dates and its contacts are taken out; spaces, dots, dashes, slashes and
brackets do not break the row. An old Benin number of eight digits ends up there.
`not_found` lists the kinds that no heading announced.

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
# Dates are set aside before looking for numbers: 09/2019, 12 03 1995, 2019-09-01, 2019–20, two years side by side, a year alone.
DAY, YEAR = r"[0-3]?[0-9][ /.-]", r"(?:19|20)[0-9]{2}"
DATES = re.compile(rf"(?<![\d+])(?:(?:{DAY}{DAY}|[01]?[0-9][/.-]|{YEAR}[^\w+]{{1,5}}(?:{DAY}){{0,2}}){YEAR}|{YEAR}[/–—-][0-9]{{2}}(?:-[0-9]{{2}})?|(?<!\d[ .-]){YEAR}(?![ .-]?\d))(?!\d)")
SAME_LINE, GAP, MARGIN, NEW_COLUMN = 3, 12, 5, 60  # in points, a 72nd of an inch


def read_resume(pdf_bytes: bytes, region: str) -> dict:
    """The contacts and the sections of a CV; `region` is a country code such as "FR"."""
    with pdfplumber.open(io.BytesIO(pdf_bytes)) as document:
        words = [page.extract_words(extra_attrs=["fontname", "size"]) for page in document.pages]
    contacts, to_check, sections = [], [], _sections([[_runs(line) for line in pdfplumber.utils.cluster_objects(page, "bottom", SAME_LINE)] for page in words])
    for title, line in ((section["title"], line) for section in sections for line in [section["title"], *section["lines"]]):
        contacts += [{"kind": "email", "value": mail, "section": title, "assumed_region": None} for mail in EMAIL.findall(line)]
        rest = DATES.sub("|", EMAIL.sub("|", line))
        for phone in list(PhoneNumberMatcher(rest, region)):
            contacts.append({"kind": "phone", "value": format_number(phone.number, PhoneNumberFormat.E164), "section": title,
                             "assumed_region": None if re.match(r"\(?(\+|00)", phone.raw_string) else region})
            rest = rest.replace(phone.raw_string, "|")
        if re.search(r"@|\d(?:[ .()/-]{0,2}\d){7}", rest):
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
    return [run for run in map(_label, runs) if any(map(str.isalnum, run["text"]))]


def _label(run: dict) -> dict:
    """The run, with its style and the kind of heading it is, if it is one."""
    # pdfplumber writes a stray tab or line ending as "(cid:13)".
    text = " ".join(unicodedata.normalize("NFKC", re.sub(r"\(cid:(?:9|10|13)\)", " ", run["text"])).split())
    kind = next((kind for kind, words in KINDS.items() if re.fullmatch(words, re.sub(r"[^a-z]", "", unicodedata.normalize("NFKD", text).lower()))), None)
    return {**run, "text": text, "kind": kind, "style": (run["font"], text.isupper()), "rank": run["font"][1] + 0.1 * text.isupper(), "item": text[:1] in "•‣▪◦●·*–—-\U0000f0b7\U0000f0a7" or not any(map(str.isalpha, text))}


def _columns(page) -> list:
    """The page, cut where headings begin a second column and hardly anything contradicts it."""
    body = [run for line in dropwhile(lambda line: not any(run["kind"] for run in line), page) for run in line]
    starts = [min((run["x"] for run in body), default=0)]
    for x in sorted(run["x"] for run in body if run["kind"]):
        # An icon may push a heading in: the column begins where the text around it does.
        x = min(run["x"] for run in body if x - NEW_COLUMN / 2 <= run["x"] <= x)
        left, right = [r for r in body if r["x"] < x - MARGIN], [r for r in body if r["x"] >= x - MARGIN]
        # Against it: text running across, and dates at the right margin, aligned with no heading.
        against = sum(r["end"] > x + MARGIN for r in left) + sum(r["x"] > x + MARGIN for r in takewhile(lambda r: not r["kind"], right))
        if x - starts[-1] > NEW_COLUMN and against * 5 <= len(right):
            starts.append(x)
    # The column of a run: how many later columns begin at its left.
    return [[part for line in page if (part := [r for r in line if sum(x <= r["x"] + MARGIN for x in starts[1:]) == i])] for i in range(len(starts))]


def _sections(pages) -> list:
    runs, sections = [run for page in pages for line in page for run in line], [{"kind": "header", "title": "header", "lines": []}]
    known, plain = ([run["style"] for run in runs if bool(run["kind"]) == titled] for titled in (True, False))
    # The looks that most of the letters or most of the lines have, or nearly: that of the text is the smallest, once those that hold many headings are out.
    most = [look for size in (lambda look: sum(len(r["text"]) for r in runs if r["style"] == look and not r["kind"]), plain.count) for look in dict.fromkeys(plain) if size(look) >= 0.8 * max(map(size, set(plain)))]
    text = min(most, key=lambda look: (known.count(look) * 4 > plain.count(look), look[0][1], look[1]), default=(None, None))
    sure = {look for look in known if look not in most and known.count(look) >= plain.count(look)}
    # A look that other lines share more often, as when jobs are printed like the headings, counts too, unless as many headings stand above it, as large or nearly.
    looks = sure | {run["style"] for i, run in enumerate(runs) if run["kind"] and not run["item"] and run["style"] not in ([text] if sure else most) and known.count(run["style"]) > max(
        0 if sure else known.count(text), sum(head["style"] not in (text, run["style"]) and abs(head["x"] - run["x"]) < NEW_COLUMN and head["rank"] >= run["rank"] - 1.5
                                              for head in runs[:i] if head["kind"]))}
    for run in runs:
        run["kind"] = run["kind"] if (run["style"] in looks if looks else not run["item"]) else None  # "Formation" in a list of skills
    for page in pages:
        # The main column last: the one that holds the most text. Each starts in the section the page before ended in.
        columns = sorted(_columns(page), key=lambda column: sum(len(run["text"]) for line in column for run in line))
        for section, column in [(sections[-1], column) for column in columns]:
            for line in column:
                titles = [run for run in line if run["kind"] or (len(line) == 1 and run["style"] in looks and not run["item"] and (run["font"] != text[0] or len(run["text"]) > 5))]
                if titles:
                    sections.append(section := {"kind": "mixed" if len(titles) > 1 else titles[0]["kind"] or "other",
                                                "title": "\t".join(run["text"] for run in titles), "lines": []})
                if len(titles) < len(line):
                    section["lines"].append("\t".join(run["text"] for run in line if run not in titles))
    return sections
