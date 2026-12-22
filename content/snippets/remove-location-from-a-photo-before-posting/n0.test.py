import base64
import json
import struct
import subprocess
import time
from pathlib import Path

from n0 import MAX_BYTES, strip_location

ICI = Path(__file__).parent

# Synthetic 8 x 8 pictures. The coordinates below are those of the Eiffel Tower,
# a public place: nobody's address.
JPEG = base64.b64decode(
    "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDF/wBd/wBdP/Qv/r/z+vUoor59K59Dj8fUwNRUqSVrX16b6LVaafL0sj//2Q==")

XMP = (b'<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description '
       b'exif:GPSLatitude="48,51.5N" exif:GPSLongitude="2,17.67E"/></x:xmpmeta>')
XMP_HEAD = b"http://ns.adobe.com/xap/1.0/\0"


def tiff(orientation=None, gps=True, order=">"):
    """A real EXIF block: orientation and a GPS directory with 48.85 N, 2.29 E."""
    count = (orientation is not None) + gps
    head = (b"MM" if order == ">" else b"II") + struct.pack(order + "HIH", 42, 8, count)
    entries, tail = b"", b""
    if orientation is not None:
        entries += struct.pack(order + "HHIHH", 0x0112, 3, 1, orientation, 0)
    if gps:
        at = 8 + 2 + 12 * count + 4
        entries += struct.pack(order + "HHII", 0x8825, 4, 1, at)
        values = at + 2 + 12 * 2 + 4
        tail = struct.pack(order + "H", 2)
        tail += struct.pack(order + "HHII", 2, 5, 3, values)
        tail += struct.pack(order + "HHII", 4, 5, 3, values + 24) + bytes(4)
        tail += struct.pack(order + "6I", 48, 1, 51, 1, 30, 1)
        tail += struct.pack(order + "6I", 2, 1, 17, 1, 40, 1)
    return head + entries + bytes(4) + tail


def segment(marker, body):
    return bytes([0xFF, marker]) + struct.pack(">H", len(body) + 2) + body


def exif(**kwargs):
    return segment(0xE1, b"Exif\0\0" + tiff(**kwargs))


def jpeg(*segments, tail=b""):
    """The base picture with segments added after its JFIF header."""
    return JPEG[:20] + b"".join(segments) + JPEG[20:] + tail


def only_orientation(value):
    return segment(0xE1, b"Exif\0\0MM\0*" + struct.pack(">IHHHIHHI", 8, 1, 0x0112, 3, 1, value, 0, 0))


def test_cas_nominal_la_position_part_et_l_orientation_reste():
    photo = jpeg(exif(orientation=6), segment(0xE1, XMP_HEAD + XMP))
    result = strip_location(photo)
    assert result["ok"] and result["orientation"] == 6
    assert result["removed"] == ["EXIF", "XMP"]
    # Everything but the new nine-field EXIF segment is the original picture.
    assert result["image"] == JPEG[:20] + only_orientation(6) + JPEG[20:]
    assert b"GPS" not in result["image"]


def test_les_huit_orientations_et_les_deux_ordres_d_octets():
    for order in "<>":
        for value in range(1, 9):
            result = strip_location(jpeg(exif(orientation=value, order=order)))
            assert result["orientation"] == value
            kept = b"" if value == 1 else only_orientation(value)
            assert result["image"] == JPEG[:20] + kept + JPEG[20:]


def test_une_orientation_hors_norme_vaut_un():
    for value in (0, 9):
        assert strip_location(jpeg(exif(orientation=value)))["image"] == JPEG


def test_une_photo_sans_metadonnees_revient_a_l_identique():
    result = strip_location(JPEG)
    assert result["image"] == JPEG and result["removed"] == []


def test_repasser_le_resultat_ne_change_plus_rien():
    once = strip_location(jpeg(exif(orientation=8)))["image"]
    assert strip_location(once)["image"] == once


def test_point_de_rupture_l_image_n_est_pas_regardee():
    """A street sign « Rue de Rivoli » lives in the compressed pixels, which are
    copied byte for byte. Witness: the EXIF coordinates of the same file go.
    A HEIC is refused."""
    photo = jpeg(exif(orientation=6))
    result = strip_location(photo)
    scan = JPEG[JPEG.index(b"\xff\xda"):]
    assert result["image"].endswith(scan)
    assert result["removed"] == ["EXIF"]
    heic = b"\0\0\0\x18ftypheic\0\0\0\0heicmif1"
    assert strip_location(heic) == {"ok": False, "image": None, "orientation": None,
                                    "removed": [], "reason": "not a JPEG file"}


def test_production_les_autres_cachettes_et_ce_qui_suit_l_image():
    photo = jpeg(exif(orientation=6),
                 segment(0xED, b"Photoshop 3.0\0City Paris"),
                 segment(0xFE, b"48.8582 N 2.2945 E"),
                 segment(0xE2, b"MPF\0index"),
                 segment(0xE1, b"http://ns.adobe.com/xmp/extension/\0" + XMP),
                 tail=jpeg(exif()) + b"\0\0\0\x18ftypmp42\xa9xyz+48.8582+002.2945/")
    result = strip_location(photo)
    assert result["removed"] == ["EXIF", "other metadata", "XMP",
                                 "data after the end of the picture"]
    assert result["image"] == JPEG[:20] + only_orientation(6) + JPEG[20:]


def test_le_profil_de_couleur_et_le_marqueur_adobe_restent():
    kept = segment(0xE2, b"ICC_PROFILE\0\x01\x01profile") + segment(0xEE, b"Adobe\0d\0\0\0\0\x02")
    assert strip_location(jpeg(kept))["image"] == jpeg(kept)


def test_un_segment_place_apres_les_pixels_est_retire_aussi():
    photo = JPEG[:-2] + segment(0xFE, b"Paris") + JPEG[-2:]
    assert strip_location(photo)["image"] == JPEG


def test_vide_et_type_inattendu():
    assert strip_location(b"\x89PNG\r\n\x1a\n")["reason"] == "not a JPEG file"
    assert strip_location(b"")["reason"] == "not a JPEG file"
    assert strip_location("photo.jpg")["reason"] == "expected bytes, not str"


def test_fichier_abime_rien_n_est_rendu():
    for broken in (JPEG[:100], JPEG[:-2], b"\xff\xd8", b"\xff\xd8garbage"):
        result = strip_location(broken)
        assert result["image"] is None
        assert result["reason"] == "truncated or damaged file"


def test_exif_illisible_on_refuse_au_lieu_de_perdre_l_orientation():
    for block in (b"XX\0*\0\0\0\x08", b"MM\0*\xff\xff\xff\xff", b"MM\0*\0\0\0\x08\xff\xff", b""):
        result = strip_location(jpeg(segment(0xE1, b"Exif\0\0" + block)))
        assert result["reason"] == "EXIF block unreadable, orientation unknown"


def test_mal_encode_un_xmp_en_utf16_part_quand_meme():
    photo = jpeg(segment(0xE1, XMP_HEAD + XMP.decode().encode("utf-16")))
    assert strip_location(photo)["image"] == JPEG


def test_limite_de_taille():
    at_limit = JPEG + bytes(MAX_BYTES - len(JPEG))
    assert strip_location(at_limit)["image"] == JPEG
    assert strip_location(at_limit + b"\0")["reason"] == "file over the size cap"


def test_enorme_et_hostile_en_temps_borne():
    many = JPEG[:20] + segment(0xFE, b"x") * 200_000 + JPEG[20:]
    padding = b"\xff\xd8" + b"\xff" * 2_000_000
    scan = JPEG[:-2] + b"\xff\x00" * 2_000_000 + JPEG[-2:]
    start = time.perf_counter()
    assert strip_location(many)["image"] == JPEG
    assert not strip_location(padding)["ok"]
    assert strip_location(scan)["image"] == scan
    assert time.perf_counter() - start < 30


def test_parite_avec_javascript():
    cases = [JPEG, b"", b"\x89PNG\r\n\x1a\n", JPEG[:100], jpeg(exif(orientation=6, order="<"), tail=b"end"),
             jpeg(segment(0xE1, XMP_HEAD + XMP), segment(0xFE, b"a"), segment(0xED, b"b")),
             jpeg(segment(0xE1, b"Exif\0\0XX")), jpeg(segment(0xE0, b"JFIF\0")),
             JPEG[:-2] + segment(0xFE, b"Paris") + JPEG[-2:]]
    script = (
        "import {stripLocation} from './n0.js'; let s='';"
        "for await (const c of process.stdin) s+=c;"
        "console.log(JSON.stringify(JSON.parse(s).map(b=>{const r=stripLocation(Buffer.from(b,'base64'));"
        "return {...r, image: r.image && r.image.toString('base64')}})));")
    out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ICI, check=True,
                         input=json.dumps([base64.b64encode(c).decode() for c in cases]),
                         capture_output=True, text=True).stdout
    for case, theirs in zip(cases, json.loads(out), strict=True):
        ours = strip_location(case)
        ours["image"] = ours["image"] and base64.b64encode(ours["image"]).decode()
        assert ours == theirs
