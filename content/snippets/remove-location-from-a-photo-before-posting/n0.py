"""
Take the place where a photo was taken out of the file, without touching the picture.

Rung N0. A location can sit in EXIF, in XMP, in IPTC, in a vendor's private
block, or in a second file glued after the picture. Hunting each one is a list
that is never finished. So this keeps only what is needed to draw the picture
(compressed data, colour profile) and drops the rest, then writes back one EXIF
tag: the orientation. The compressed pixels are copied byte for byte.

The price, on purpose: the date, the camera model, captions and copyright go
too, and so does anything appended after the picture (a motion clip, a second
image such as an HDR gain map). `removed` names what was dropped, by kind; it
does not say that a location was in it.

What it does not do: look at the picture. A street sign stays readable. JPEG
only: any other format, HEIC and PNG included, is refused, never passed through.
"""

import re
import struct

MAX_BYTES = 100_000_000
# The next marker after compressed data (FF00 and restarts are data).
NEXT_MARKER = re.compile(rb"\xff[^\x00\xd0-\xd7\xff]")


def strip_location(data) -> dict:
    """A copy of a JPEG without its metadata, orientation kept."""
    if not isinstance(data, (bytes, bytearray)):
        return _refuse(f"expected bytes, not {type(data).__name__}")
    if len(data) > MAX_BYTES:
        return _refuse("file over the size cap")
    if data[:2] != b"\xff\xd8":
        return _refuse("not a JPEG file")
    removed, found = {}, []  # a dict keeps each kind once, in order
    try:
        parts, end = _walk(bytes(data), removed, found)
    except (IndexError, struct.error):
        return _refuse("truncated or damaged file")
    try:
        orientation = _orientation(found[0]) if found else 1
    except (ValueError, struct.error):
        return _refuse("EXIF block unreadable, orientation unknown")
    if orientation != 1:  # a new EXIF block with that one tag, after JFIF if any
        parts.insert(2 if parts[1][:2] == b"\xff\xe0" else 1, struct.pack(
            ">2sH6s2sHIHHHIHHI", b"\xff\xe1", 34, b"Exif\0\0", b"MM", 42, 8, 1,
            0x0112, 3, 1, orientation, 0, 0))
    if end < len(data):
        removed["data after the end of the picture"] = True
    return {"ok": True, "image": b"".join(parts), "orientation": orientation,
            "removed": list(removed), "reason": None}


def _walk(data, removed, found):
    """The segments worth keeping, and where the first picture ends."""
    parts, pos, marker = [data[:2]], 2, 0
    while marker != 0xD9:
        if data[pos] != 0xFF:
            raise IndexError("no marker where one is due")
        while data[pos + 1] == 0xFF:
            pos += 1
        marker = data[pos + 1]
        bare = marker in (0x01, 0xD9)
        size = 0 if bare else struct.unpack_from(">H", data, pos + 2)[0]
        end = pos + 2 + size
        if end > len(data) or (size < 2 and not bare):
            raise IndexError("segment past the end")
        body = data[pos + 4:end]
        if (bare or 0xC0 <= marker <= 0xDF  # what draws the picture
                or (marker == 0xE0 and body.startswith(b"JFIF\0"))
                or (marker == 0xE2 and body.startswith(b"ICC_PROFILE\0"))
                or (marker == 0xEE and body.startswith(b"Adobe"))):
            parts.append(data[pos:end])
        elif marker == 0xE1 and body.startswith(b"Exif\0\0"):
            found.append(body[6:])
            removed["EXIF"] = True
        else:
            xmp = marker == 0xE1 and body.startswith(b"ns.adobe.com/x", 7)
            removed["XMP" if xmp else "other metadata"] = True
        pos = end
        if marker == 0xDA:  # compressed pixels follow the scan header
            following = NEXT_MARKER.search(data, pos)
            if following is None:
                raise IndexError("no end of image")
            parts.append(data[pos:following.start()])
            pos = following.start()
    return parts, pos


def _orientation(tiff) -> int:
    """Tag 0x0112 of the first directory, 1 when absent or out of range."""
    order = {b"II": "<", b"MM": ">"}.get(tiff[:2])
    if order is None:
        raise ValueError("no byte order")
    start = struct.unpack_from(order + "I", tiff, 4)[0]
    for i in range(struct.unpack_from(order + "H", tiff, start)[0]):
        tag, _, _, value = struct.unpack_from(order + "HHIH", tiff, start + 2 + 12 * i)
        if tag == 0x0112:
            return value if 1 <= value <= 8 else 1
    return 1


def _refuse(reason) -> dict:
    return {"ok": False, "image": None, "orientation": None, "removed": [], "reason": reason}
