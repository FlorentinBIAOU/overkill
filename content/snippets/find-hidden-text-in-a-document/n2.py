"""
Compare what the file says with what a reading engine sees on the page.

Rung N2. N0 asks whether the colour changes where a word stands, so a sentence
under a photograph or hatching passes: they change it. This rung asks the
stronger question. Each page is turned into an image, an OCR engine reads that
image as a person would, and any stretch of the file's own text that the engine
never saw is reported, whatever covers it.

The comparison is by stretches of words, because an engine misreads a word here
and there: four words in a row that appear nowhere in its reading. Numbers and
short words neither count nor break a stretch. Two costs follow: a hidden
sentence made only of words the page also shows is missed, and a formula or a
sideways table heading the engine cannot read is reported though it shows.

The engine is Tesseract, on your machine: nothing leaves it. A DOCX goes
through a PDF export first, and an export drops the text marked as hidden: keep
N0 in front of this rung, not behind it.
"""

from __future__ import annotations

import io
import re

LANGUAGE = "fra+eng"  # the language data installed next to the engine
MIN_WORDS = 4
MAX_PAGES = 50  # reading a page is the slow step: the rest is left, and said


class OCRUnavailable(Exception):
    """The engine failed, or answered something that is not a reading."""


class TesseractEngine:
    """The real engine: pytesseract starts the tesseract binary for every page."""

    def read(self, picture) -> str:
        import pytesseract

        return pytesseract.image_to_string(picture, lang=LANGUAGE)


def find_unread_text(data: bytes, engine=None, *, max_pages: int = MAX_PAGES) -> dict:
    """
    The stretches of text no reader of the drawn page could have read.

    A failing engine raises: a page nobody looked at is not a clean page.
    """
    import pdfplumber

    engine = engine or TesseractEngine()
    findings = []
    with pdfplumber.open(io.BytesIO(data)) as document:
        for page in document.pages[:max_pages]:
            written = [w["text"] for w in page.extract_words(use_text_flow=True, x_tolerance_ratio=0.15)]
            if not written:
                continue  # nothing for a program to read: no engine call
            # Four pixels a point: an engine misreads small print below that.
            resolution = min(288, 72 * 5000 / max(page.width, page.height))
            seen = _read(engine, page.to_image(resolution=resolution).original)
            findings += [{"where": f"page {page.page_number}", "text": text} for text in unread(written, seen)]
        total = len(document.pages)
    return {"checked": 0 < total <= max_pages, "findings": findings}


def unread(written: list[str], seen: str) -> list[str]:
    """Runs of written words that appear nowhere in what was seen."""
    known = set(_plain(seen))
    runs, run, missing = [], [], 0
    for word in [*written, None]:
        plain = _plain(word or "")
        if word is None or any(part in known for part in plain):
            if missing >= MIN_WORDS:
                runs.append(" ".join(run))
            run, missing = [], 0
        elif plain or run:
            run.append(word)
            missing += bool(plain)
    return runs


def _plain(text: str) -> list[str]:
    return re.findall(r"[^\W\d_]{3,}", text.casefold())


def _read(engine, picture) -> str:
    try:
        seen = engine.read(picture)
    except Exception as error:  # noqa: BLE001 - one named failure for the caller
        raise OCRUnavailable(str(error)) from error
    if not isinstance(seen, str):
        raise OCRUnavailable("the engine owed a text, and did not give one")
    return seen
