"""
List the text of a PDF that a program reads and a reader cannot see.

Rung N0. Text extraction takes everything a file holds: the white sentence at
the bottom of a page, the line set in a tenth of a point, the paragraph placed
beside the sheet. The reader sees none of it; the model you feed reads it all.

Judging by the declared colour goes wrong both ways: white on a blue table
header is ordinary, and near-white on white is not. So the page is drawn, and
each word is looked for where the file says it stands. Letters change the colour
along the line of writing. Where nothing does, nobody can read them, whatever the
trick was: colour, transparency, a hidden layer, a white rectangle on top, a white
sentence with a rule drawn through it. The invisible text laid over a scan passes,
because the scan itself puts ink there.

Near-white stops at a tenth: on white paper, a grey of 0.91 is reported, while a
grey of 0.90 and a yellow of (1, 1, 0.88) pass, faint as they are.

A DOCX has no page until a word processor lays it out. Export it to PDF and give
both files: the export keeps white and tiny text, but drops the text marked as
hidden. That mark is what is looked for in the DOCX, on the text itself: one set
through a named style is not seen. `checked` stays false for a DOCX, since the
rest of the answer is in its export.

Not seen: text covered by anything busier than a straight rule or a flat shape (a
photograph, hatching, other text), the words of an image, and in a DOCX the
comments and alternative text.

A finding is not an accusation: figures in honest papers carry white labels.
Show it to a person, and never read `checked: false` as a clean file.
"""

import html
import io
import re
import zipfile

MIN_CONTRAST = 24  # out of 255, on the channel that differs most
MIN_CHANGING = 0.2  # share of a word's height; in Latin print, letters change a third of it or more
MIN_POINTS = 2  # figures in real papers go down to a little over two points
MIN_LETTERS = 4  # below this, a finding is a stray dot or a ruled line
MAX_PAGES = 200
MAX_UNPACKED = 50_000_000  # bytes of XML

# Zero-width and direction marks, variation selectors, tag characters. One is
# ordinary and an emoji flag takes six; eight in a row spell something.
UNSEEN = re.compile("[\U0000200b-\U0000200f\U0000202a-\U0000202e\U00002060-\U0000206f"
                    "\U0000fe00-\U0000fe0f\U0000feff\U000e0000-\U000e01ef]{8,}")
VANISH = re.compile(r'<w:vanish(?: w:val="(?:1|true|on)")? ?/>')


def find_hidden_text(data: bytes) -> dict:
    """`findings` says where, why and what; `reason`, what kept the file from being `checked`."""
    is_pdf = b"%PDF-" in data[:1024]
    try:
        pieces = list(_pdf_words(data) if is_pdf else _docx_runs(data))
    except Exception as error:  # noqa: BLE001 - a file we cannot read is an answer too
        return {"checked": False, "findings": [], "reason": f"this file could not be read: {error}"}
    findings, gathered = [], {}
    for where, why, text in pieces:
        gathered[where, why] = gathered.get((where, why), "") + text
    for (where, why), text in gathered.items():
        if why and (sum(map(str.isalnum, text)) >= MIN_LETTERS or UNSEEN.search(text)):
            # Tag characters are ASCII moved up by 0xE0000: move them back.
            text = re.sub("[\U000e0020-\U000e007e]", lambda tag: chr(ord(tag[0]) - 0xE0000), text)
            findings.append({"where": where, "why": why, "text": text.strip()})
    reason = None if is_pdf else "size, colour and position are not looked at in a DOCX: check its PDF export too"
    return {"checked": is_pdf, "findings": findings, "reason": reason}


def _pdf_words(data: bytes):
    import pdfplumber  # reads the words, and draws the page through pdfium

    with pdfplumber.open(io.BytesIO(data)) as document:
        if not 0 < len(document.pages) <= MAX_PAGES:
            raise ValueError(f"it has {len(document.pages)} pages, and one to {MAX_PAGES} can be looked at")
        for page in document.pages:
            x, y, right, bottom = page.cropbox
            # Two pixels a point; fewer on a poster, whose bitmap would not fit.
            scale = min(2, 4000 / max(right - x, bottom - y))
            picture = page.to_image(resolution=72 * scale).original.convert("RGB")
            for word in page.extract_words(use_text_flow=True, x_tolerance_ratio=0.15, extra_attrs=["upright"]):
                box = ((word["x0"] - x) * scale, (word["top"] - y) * scale,
                       (word["x1"] - x) * scale + 1, (word["bottom"] - y) * scale + 1)
                # On its side, a letter's box gives its width: its size is not judged.
                points = word["bottom"] - word["top"] if word["upright"] else MIN_POINTS
                why = _why_unseen(picture, box, points, word["text"], word["upright"])
                yield f"page {page.page_number}", why, word["text"] + " "
            page.close()


def _why_unseen(picture, box, points: float, text: str, upright: bool) -> str | None:
    left, top = max(0, int(box[0])), max(0, int(box[1]))
    right, bottom = min(picture.width, int(box[2])), min(picture.height, int(box[3]))
    if left >= right or top >= bottom:
        return "outside the page"
    if points < MIN_POINTS:
        return "smaller than two points"
    # Follow the writing, one row of pixels at a time: letters change its colour, a
    # ruled line does not. A lone letter or a run of signs can be flat: one row will do.
    if upright:
        rows = [(left, y, right, y + 1) for y in range(top, bottom)]
    else:
        rows = [(x, top, x + 1, bottom) for x in range(left, right)]
    changing = sum(max(high - low for low, high in picture.crop(row).getextrema()) >= MIN_CONTRAST for row in rows)
    is_word = sum(map(str.isalnum, text)) > max(1, len(text) / 2)
    if changing < (len(rows) * MIN_CHANGING if is_word else 1):
        return "no contrast where this text stands"
    return "characters that draw nothing" if UNSEEN.search(text) else None


def _docx_runs(data: bytes):
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        parts = [part for part in archive.infolist() if re.fullmatch(r"word/\w+\.xml", part.filename)]
        if any(part.file_size > MAX_UNPACKED for part in parts):
            raise ValueError("one part unpacks to more than fifty million bytes")
        texts = {part.filename: archive.read(part).decode() for part in parts}
    if not any("<w:document" in xml for xml in texts.values()):
        raise ValueError("no Word document inside")
    for name, xml in texts.items():
        for number, paragraph in enumerate(xml.split("</w:p>"), start=1):
            for run in paragraph.split("</w:r>"):
                run = re.split("<w:r[ >]", run)[-1]  # leaves out the look of the paragraph mark
                text = html.unescape("".join(re.findall("<w:t(?: [^<>]*)?>([^<]*)", run)))
                unseen = "characters that draw nothing" if UNSEEN.search(text) else None
                yield f"{name}, paragraph {number}", "marked as hidden" if VANISH.search(run) else unseen, text
