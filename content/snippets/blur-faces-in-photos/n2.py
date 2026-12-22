"""
Paint a solid block over every face a small detector finds in a photo.

Rung N2. YuNet, a small face detector run on your own machine through OpenCV,
returns rectangles; this code widens them, paints them black and re-encodes the
picture. A block, not a blur: software can still recognise some blurred faces.

What surrounds the detector is where faces leak. The orientation tag is applied
first. The detector then sees a small and a large copy, because at full size it
can cover only half of a large selfie, and each copy upright and on both sides,
for people lying down. The result is a new JPEG with no EXIF, whose thumbnail
would still show the original face.

When nothing is found, no picture comes back: "no face detected" does not mean
that there is none. `covered` lists the painted rectangles: the same face appears
several times, some rectangles hold no face, and a missed face is not reported at
all. Someone has to look at the result before it is published.

The tests replace the detector with a double: how many faces YuNet finds has not
been measured here. Hair, clothes, tattoos and name badges stay visible. JPEG and
PNG only. Colours may shift in a CMYK photo and, in Python, in a PNG that has both
transparency and a Display P3 profile.
"""

import io
from itertools import product
from math import ceil, floor

from PIL import Image, ImageOps

MAX_PIXELS = 50_000_000
MIN_SCORE = 0.5  # low on purpose: a needless block costs less than a missed face
EDGES = (640, 1920)  # longest side, in pixels, of the copies shown to the detector
TURNS = (0, 90, 270)  # degrees clockwise: people lying down, photos without a tag
MARGIN = 0.25  # added on each side, as a share of the rectangle


def hide_faces(photo, detect) -> dict:
    """`detect` takes an RGB image and returns [x, y, width, height] rows."""
    if not isinstance(photo, (bytes, bytearray)):
        return _refuse(f"expected bytes, not {type(photo).__name__}")
    try:
        source = Image.open(io.BytesIO(photo), formats=("JPEG", "PNG"))
        if source.width * source.height > MAX_PIXELS:
            return _refuse("picture over the size cap")
        if source.mode.startswith("I"):  # Pillow would turn it all white
            return _refuse("16-bit greyscale picture, not handled")
        layer = ImageOps.exif_transpose(source).convert("RGBA")
    except Image.DecompressionBombError:  # Pillow's own cap, higher than ours
        return _refuse("picture over the size cap")
    except Exception:  # a damaged file can fail anywhere in the decoder
        return _refuse("not a readable JPEG or PNG file")
    image = Image.new("RGB", layer.size, "white")  # transparency becomes white
    image.paste(layer, mask=layer)
    (width, height), covered = image.size, []
    for edge, turn in product(sorted({min(max(image.size), edge) for edge in EDGES}), TURNS):
        ratio = max(image.size) / edge
        size = [max(1, floor(side / ratio + 0.5)) for side in image.size]
        copy = image.resize(size, Image.Resampling.LANCZOS).rotate(-turn, expand=True)
        for x, y, w, h in detect(copy):
            if turn == 90:  # back to the upright picture
                x, y, w, h = y, size[1] - x - w, h, w
            elif turn == 270:
                x, y, w, h = size[0] - y - h, x, h, w
            left, right = x - w * MARGIN, x + w * (1 + MARGIN)
            top, bottom = y - h * MARGIN, y + h * (1 + MARGIN)
            covered.append([max(0, floor(left * ratio)), max(0, floor(top * ratio)),
                            min(width, ceil(right * ratio)), min(height, ceil(bottom * ratio))])
    covered = [box for box in covered if box[0] < box[2] and box[1] < box[3]]  # inside the picture
    if not covered:
        return _refuse("no face detected, nothing was covered")
    for box in covered:
        image.paste("black", tuple(box))
    # The colour profile describes the pixels only if they were RGB to begin with.
    profile = source.info.get("icc_profile") if source.mode == "RGB" else None
    out = io.BytesIO()
    image.save(out, "JPEG", quality=90, icc_profile=profile)
    return {"image": out.getvalue(), "covered": covered, "reason": None}


def yunet(model_path, cv=None):
    """A detector for `hide_faces`, from the ONNX file published by OpenCV Zoo."""
    if cv is None:
        import cv2 as cv
    import numpy as np
    net = cv.FaceDetectorYN.create(str(model_path), "", (320, 320), MIN_SCORE)

    def detect(image):
        net.setInputSize(image.size)
        rows = net.detect(np.asarray(image)[:, :, ::-1].copy())[1]  # RGB to BGR
        return [] if rows is None else [[float(v) for v in row[:4]] for row in rows]
    return detect


def _refuse(reason) -> dict:
    return {"image": None, "covered": [], "reason": reason}
