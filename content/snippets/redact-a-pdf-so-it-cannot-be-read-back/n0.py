"""
Redact a PDF by handing back pictures of its pages, with the words painted out.

A black rectangle drawn in a PDF editor is one more object on top of the page:
the words stay underneath, and copy and paste brings them back. Here each page
is rendered to pixels, the pixels of every match are overwritten, and a new
file is built from those pixels alone. Text, metadata, comments, attachments
and earlier versions are not cleaned up: they are never copied.

The search compares letters and digits only, so that case, accents, spaces and
line breaks do not hide a name. It also matches inside words: "Eve" blacks out
part of "development". It covers too much rather than too little, and "masked"
gives the count for each term.

Read the report before you send the file. "missing" lists the terms found
nowhere. "look_at" lists the pages where a name may show without being text:
those that hold no text, draw an image, or draw a path with a curve or more than
six points, such as a logo or a signature. Nothing here can read those. The list
is not complete: a signature made of separate straight strokes is not flagged.
Look at every page of the result before it leaves.

What you give up: the result can no longer be searched, copied or read aloud
by a screen reader, and a comment or form field with no drawing of its own is
left out. What still shows: the width of a box hints at the length of what it
hides, and in italics the edge of the box follows the last letter.
"""

import io
import re
import unicodedata

import pypdfium2 as pdfium
import pypdfium2.raw as raw

SCALE = 150 / 72  # 150 pixels per inch
MARGIN = 1  # points around each letter, for its blurred edge
MAX_PAGES = 100
MAX_PIXELS = 10_000_000  # a larger page is rendered with less detail


class RedactionError(ValueError):
    """The document cannot be redacted, and nothing was produced."""


def open_pdf(data: bytes) -> pdfium.PdfDocument:
    try:
        pdf = pdfium.PdfDocument(data)
    except pdfium.PdfiumError as error:
        raise RedactionError("not a PDF that opens without a password") from error
    if len(pdf) > MAX_PAGES:
        raise RedactionError(f"more than {MAX_PAGES} pages: split the document")
    return pdf


def fold(text: str) -> str:
    """Letters and digits only, lower case, no accents, ligatures split."""
    return re.sub(r"[\W_]", "", unicodedata.normalize("NFKD", text.lower()))


def compile_term(term: str) -> re.Pattern:
    """The letters of a term, with up to three spaces or signs between them."""
    return re.compile(" {0,3}".join(fold(term)))


def find(textpage, patterns: dict) -> list:
    """Every match on a page: the term, and the indexes of its letters."""
    text, index = "", []
    for i in range(textpage.count_chars()):
        letters = fold(chr(raw.FPDFText_GetUnicode(textpage, i))) or " "
        text += letters
        index += [i] * len(letters)
    return [(term, [index[k] for k in range(*match.span()) if text[k] != " "])
            for term, pattern in patterns.items() for match in pattern.finditer(text)]


def cover(page, textpage, letters: list) -> None:
    """Black boxes on top of the letters. They only hide: the picture removes."""
    line, end = None, 0
    for i in letters:
        left, bottom, right, top = textpage.get_charbox(i, loose=True)
        if bottom == line:  # same line: cover the space in between
            left = min(left, end)
        line, end = bottom, right
        box = raw.FPDFPageObj_CreateNewRect(left - MARGIN, bottom - MARGIN,
                                            right - left + 2 * MARGIN, top - bottom + 2 * MARGIN)
        raw.FPDFPageObj_SetFillColor(box, 0, 0, 0, 255)
        raw.FPDFPath_SetDrawMode(box, raw.FPDF_FILLMODE_WINDING, False)
        raw.FPDFPage_InsertObject(page, box)


def drawn(item) -> bool:
    """An image, or a path that is more than a line or a frame: it may show a name."""
    if item.type != raw.FPDF_PAGEOBJ_PATH:
        return item.type == raw.FPDF_PAGEOBJ_IMAGE
    points = [raw.FPDFPath_GetPathSegment(item, i) for i in range(raw.FPDFPath_CountSegments(item))]
    return len(points) > 6 or any(raw.FPDFPathSegment_GetType(p) == raw.FPDF_SEGMENT_BEZIERTO for p in points)


def redact(data: bytes, terms: list) -> dict:
    if not terms or not all(map(fold, terms)):
        raise RedactionError("each term needs a letter or a digit")
    patterns = {term: compile_term(term) for term in terms}
    source, target = open_pdf(data), pdfium.PdfDocument.new()
    masked, look_at = dict.fromkeys(patterns, 0), []
    for number in range(len(source)):
        # Comments and form fields become page content, so that they are searched.
        raw.FPDFPage_Flatten(source[number], raw.FLAT_NORMALDISPLAY)
        page = source[number]
        textpage = page.get_textpage()
        if textpage.count_chars() == 0 or any(map(drawn, page.get_objects())):
            look_at.append(number + 1)
        for term, letters in find(textpage, patterns):
            cover(page, textpage, letters)
            masked[term] += 1
        width, height = page.get_size()
        scale = min(SCALE, (MAX_PIXELS / (width * height)) ** 0.5)
        picture = pdfium.PdfImage.new(target)
        picture.set_bitmap(page.render(scale=scale, draw_annots=False))
        picture.set_matrix(pdfium.PdfMatrix().scale(width, height))
        sheet = target.new_page(width, height)
        sheet.insert_obj(picture)
        sheet.gen_content()
    target.save(output := io.BytesIO())
    missing = [term for term, count in masked.items() if count == 0]
    return {"pdf": output.getvalue(), "masked": masked, "missing": missing, "look_at": look_at}
