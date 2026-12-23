"""
Read an EAN-13 barcode from a photo, or say it was not read.

Rung N0. Straight lines are drawn across the picture at twelve angles. Along
each, brightness is cut into dark and light runs, and the run widths are matched
against the EAN digit patterns, in both directions. A code is returned only when
at least three lines read it and no other code is read by two lines.

A UPC-A barcode comes out as thirteen digits with a leading 0. Not read: EAN-8, UPC-E,
Code 128, QR and every other symbology, and the small add-on beside a code.

What the answer does not prove: that this is the barcode you meant. The check
digit ties the digits to each other, not to the object in your hand: a
neighbour's label in the frame has a valid one too. Look the number up and
compare what it names. The check digit also misses a swap of two neighbouring
digits that differ by five.
"""

import io
import math
from collections import Counter

from PIL import Image, ImageOps

MAX_BYTES, MAX_PIXELS = 30_000_000, 50_000_000
WIDTHS = ["3211", "2221", "2122", "1411", "1132", "1231", "1114", "1312", "1213", "3112"]
SHAPES = {"L": WIDTHS, "G": [w[::-1] for w in WIDTHS]}
PARITY = "LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL".split()


def read_barcode(data) -> dict:
    """data: the bytes of a JPEG, PNG or WebP file."""
    if not isinstance(data, (bytes, bytearray)):
        return _answer(f"expected bytes, not {type(data).__name__}")
    if len(data) > MAX_BYTES:
        return _answer("file over the size cap")
    try:
        image = Image.open(io.BytesIO(data), formats=["JPEG", "PNG", "WEBP"])
        if image.width * image.height > MAX_PIXELS:
            return _answer("image over the pixel cap")
        image = ImageOps.exif_transpose(image).convert("RGBA")
    except Image.DecompressionBombError:
        return _answer("image over the pixel cap")
    except (OSError, SyntaxError, ValueError):
        return _answer("not a readable JPEG, PNG or WebP image")
    gray = Image.alpha_composite(Image.new("RGBA", image.size, "white"), image).convert("L")
    pixels, votes = gray.tobytes(), Counter()
    for angle in range(0, 180, 15):
        for k in range(1, 32):
            runs, dark = _runs(_line(pixels, *gray.size, angle, k / 32))
            back = _decode(runs[::-1], dark == len(runs) % 2)
            votes.update({*_decode(runs, dark), *back})
    (code, lines), (_, rival) = (votes.most_common(2) + [(None, 0)] * 2)[:2]
    reason = ("no line read a code" if not lines else "lines read different codes" if rival >= 2
              else "fewer than three lines agree" if lines < 3 else None)
    if reason:
        return _answer(reason)
    return {"ok": True, "code": code, "format": "EAN-13", "lines": lines, "reason": None}


def _line(pixels, w, h, angle, where) -> list:
    """Brightness every pixel along one line across the picture."""
    dx, dy = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    across = (abs(w * dy) + abs(h * dx)) * (where - 0.5)
    x0, y0, half = w / 2 - dy * across, h / 2 + dx * across, int(math.hypot(w, h) / 2)
    points = ((x0 + dx * t, y0 + dy * t) for t in range(-half, half + 1))
    return [pixels[int(y) * w + int(x)] for x, y in points if 0 <= x < w and 0 <= y < h]


def _runs(values):
    """Widths of the alternating runs, and whether the first one is dark."""
    size, diffs = max(16, len(values) // 64), []
    for i in range(0, len(values), size):
        near = values[max(0, i - 3 * size):i + 4 * size]
        cut = (min(near) + max(near)) / 2 if max(near) - min(near) >= 40 else -1
        diffs += [value - cut for value in values[i:i + size]]
    edges = [i + a / (a - b) for i, (a, b) in enumerate(zip(diffs, diffs[1:])) if (a < 0) != (b < 0)]
    edges = [0.0, *edges, float(len(values))]
    return [b - a for a, b in zip(edges, edges[1:])], bool(diffs) and diffs[0] < 0


def _decode(runs, first_dark):
    """Every EAN-13 that sits between two quiet zones and has a right check digit."""
    for i in range(2 if first_dark else 1, len(runs) - 59, 2):
        bars = runs[i:i + 59]
        module = sum(bars) / 95
        guards = bars[:3] + bars[27:32] + bars[-3:]
        if (min(runs[i - 1], runs[i + 59]) < 5 * module
                or min(guards) < 0.35 * module or max(guards) > 1.9 * module):
            continue
        digits = [_digit(bars[s:s + 4], module, "LG" if s < 27 else "L")
                  for s in (*range(3, 27, 4), *range(32, 56, 4))]
        sides = "" if None in digits else "".join(side for _, side in digits[:6])
        if sides in PARITY:
            code = str(PARITY.index(sides)) + "".join(str(d) for d, _ in digits)
            if sum(int(d) * (3 if n % 2 else 1) for n, d in enumerate(code)) % 10 == 0:
                yield code


def _digit(four, module, sides):
    """(digit, side) for four runs, or None when no pattern is close."""
    width = sum(four)
    gap, digit, side = min(
        (sum(abs(r * 7 / width - int(s)) for r, s in zip(four, shape)), d, side)
        for side in sides for d, shape in enumerate(SHAPES[side]))
    return (digit, side) if gap <= 0.9 and 5.5 * module <= width <= 8.5 * module else None


def _answer(reason) -> dict:
    return {"ok": False, "code": None, "format": None, "lines": 0, "reason": reason}
