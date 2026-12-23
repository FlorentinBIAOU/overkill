"""
Sort the images of a page: which ones need a description, and which do not.

Rung N0. The markup answers part of the question before anybody looks at a
picture. A one-pixel tracker wants an empty text. An image alone in a link has
to name the link, not the picture. A photo beside its own link text may well
want nothing at all. The same file in three places calls for three answers,
and only the page tells them apart.

What this file does not do is look at the picture. It writes one alternative
text only, the empty one, and only for what the markup hides or shrinks to a
pixel. Everything else comes back as a question with what is needed to answer
it: the caption, or the text of the link.

An existing text is flagged when it is a file name, a bare word such as
« image », or the caption again. Any other text comes back « unchecked »: it
may describe another picture, and nothing here would know. An empty text the
author wrote comes back « declared empty », for the same reason.

« Hidden » is read on the image and on its link, not on the boxes around them,
and a link that has nothing but a tooltip (« title ») counts as unnamed.

Only « img » elements are sorted. Inline SVG, image buttons and inline CSS
backgrounds are counted in « not_read »; images set by a style
sheet or a script are not in the HTML and are not even counted.
"""

import re
from html.parser import HTMLParser
from urllib.parse import unquote

BLANKS = re.compile(r"[\s\N{ZERO WIDTH SPACE}\N{ZERO WIDTH NO-BREAK SPACE}]+")
EXTENSION = re.compile(r"\.(jpe?g|png|gif|webp|avif|svg|bmp|tiff?|heic)$", re.I)
# What a camera, a phone or an editor writes when nobody wrote anything.
PLACEHOLDER = re.compile(r"^(img|dscn?|pxl|image|photo|picture|graphic|icon|untitled|sans titre|screenshot|"
                         r"capture d.e?.cran|whatsapp image)([\s_().:,0-9-]|à|at)*$", re.I)
BOXES = {"button", "figure", "figcaption", "script", "style"}


def tidy(text) -> str:
    return BLANKS.sub(" ", text or "").strip()


class _Page(HTMLParser):
    """Every image, with the link or button and the figure it sits in."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.images, self.open, self.not_read = [], [], 0

    def nearest(self, *tags):
        return next((box for box in reversed(self.open) if box["tag"] in tags), None)

    def handle_starttag(self, tag, attrs):
        # reversed: when an attribute is written twice, a browser keeps the first.
        values = {key: value or "" for key, value in reversed(attrs)}
        self.handle_data(" ")
        if tag == "img":
            self.images.append((values, self.nearest("a", "button"), self.nearest("figure")))
        self.not_read += tag == "svg" or values.get("type") == "image" or "background" in values.get("style", "")
        if tag in BOXES or (tag == "a" and "href" in values):
            self.open.append({"tag": tag, "attrs": values, "text": [], "figure": self.nearest("figure")})

    def handle_endtag(self, tag):
        self.handle_data(" ")
        box = self.nearest(tag)
        if box and tag == "figcaption" and box["figure"]:
            box["figure"]["caption"] = tidy("".join(box["text"]))
        self.open = self.open[:self.open.index(box)] if box else self.open

    def handle_data(self, data):
        if not self.nearest("script", "style"):
            for box in self.open:
                box["text"].append(data)


def sort_images(html) -> dict:
    """One entry per image, in page order: decision, alt, reason, and context."""
    page = _Page()
    page.feed(html if isinstance(html, str) else "")
    page.close()
    images = [_decide(*image, page.images) for image in page.images]
    return {"images": images, "not_read": page.not_read, "reason": None if images else "no img element in this HTML"}


def _decide(attrs, holder, figure, images) -> dict:
    src = tidy(attrs.get("data-src") or attrs.get("src"))
    alt = next((tidy(attrs[name]) for name in ("alt", "aria-label") if name in attrs), None)
    caption = (figure or {}).get("caption", "")
    link = _name(holder, attrs, images) if holder else ""
    flaw = _flaw(alt, src, caption)

    def answer(decision, reason, text=None):
        found = {"src": src[:80], "caption": caption, "link": link}
        return {**found, "decision": decision, "alt": text, "reason": reason}

    set_aside = holder and holder["attrs"].get("aria-hidden") == "true"
    if holder and not set_aside and not link and (flaw or not alt):
        return answer("name the link", "no text, label or other image names this link or button")
    pixel = {attrs.get("width"), attrs.get("height")} <= {"0", "1"}
    if set_aside or attrs.get("role") in ("presentation", "none") or attrs.get("aria-hidden") == "true" or pixel:
        return answer("empty", "the markup hides this image or its link, or shrinks it to a pixel", "")
    if link and (flaw or alt.lower() == link.lower()):
        return answer("confirm empty", "the link or button already carries the text given in « link »")
    if flaw:
        return answer("describe", flaw)
    if not alt:
        return answer("declared empty", "the author left the text empty and nothing here checks why", "")
    return answer("unchecked", "a text is present and was not compared with the picture", alt)


def _flaw(alt, src, caption):
    """What the markup alone proves wrong with a text, or None."""
    if not alt:
        return "no alternative text" if alt is None else None
    stem = EXTENSION.sub("", unquote(src.split("?")[0].split("/")[-1])).lower()
    if EXTENSION.search(alt) or alt.lower() == stem:
        return "the text is a file name"
    if PLACEHOLDER.search(alt):
        return "the text is a placeholder"
    return "the text repeats the caption" if alt.lower() == caption.lower() else None


def _name(holder, image, images) -> str:
    """What names a link or button once this image is set aside; aria-labelledby comes back as an id."""
    others = [attrs.get("alt") for attrs, box, _ in images if box is holder and attrs is not image]
    by, label = (holder["attrs"].get(name) for name in ("aria-labelledby", "aria-label"))
    return next((tidy(name) for name in (by, label, "".join(holder["text"]), *others) if tidy(name)), "")
