import io
import random
import struct
import time
import zlib

import numpy as np
from PIL import Image

from n0 import MAX_BYTES, PARITY, WIDTHS, read_barcode

# Every picture is drawn here. The numbers are invented; their check digits hold.
CODE, SHORT, OTHER = "2001234567893", "20012342", "2009998887776"


def bars(code):
    def digit(d, side):
        widths = WIDTHS[d][::-1] if side == "G" else WIDTHS[d]
        first = 1 if side == "R" else 0
        return "".join(str((first + n) % 2) * int(w) for n, w in enumerate(widths))

    half = 6 if len(code) == 13 else 4
    sides = PARITY[int(code[0])] if half == 6 else "LLLL"
    left, right = code[-2 * half:-half], code[-half:]
    return ("101" + "".join(digit(int(d), s) for d, s in zip(left, sides)) + "01010"
            + "".join(digit(int(d), "R") for d in right) + "101")


def draw(code, unit=3, height=120, quiet=12):
    """A grey array: the narrowest bar is `unit` pixels wide."""
    row = np.array([255] * quiet + [0 if b == "1" else 255 for b in bars(code)] + [255] * quiet)
    out = np.full((height + 2 * quiet * unit, len(row) * unit), 255)
    out[quiet * unit:quiet * unit + height] = row.repeat(unit)
    return out


def box_blur(a, size):
    """Each pixel becomes the mean of a size x size square."""
    h, w = a.shape
    padded = np.pad(a, ((size // 2, size - 1 - size // 2),) * 2, mode="edge")
    total = np.zeros((h, w), dtype=int)
    for dy in range(size):
        for dx in range(size):
            total += padded[dy:dy + h, dx:dx + w]
    return (total + size * size // 2) // (size * size)


def turn(a, cos, sin):
    """Rotation about the centre, on a canvas large enough, bilinear."""
    h, w = a.shape
    nw, nh = int(abs(w * cos) + abs(h * sin)) + 1, int(abs(w * sin) + abs(h * cos)) + 1
    y, x = np.mgrid[0:nh, 0:nw].astype(float)
    x, y = x - nw / 2, y - nh / 2
    sx, sy = x * cos + y * sin + w / 2, -x * sin + y * cos + h / 2
    inside = (sx >= 0) & (sx < w - 1) & (sy >= 0) & (sy < h - 1)
    i, j = np.where(inside, sx, 0).astype(int), np.where(inside, sy, 0).astype(int)
    u, v = sx - i, sy - j
    value = ((a[j, i] * (1 - u) + a[j, i + 1] * u) * (1 - v)
             + (a[j + 1, i] * (1 - u) + a[j + 1, i + 1] * u) * v)
    return np.where(inside, np.floor(value + 0.5), 255).astype(int)


def save(a, kind="PNG", **options):
    out = io.BytesIO()
    image = a if isinstance(a, Image.Image) else Image.fromarray(a.astype("uint8"))
    image.save(out, kind, **options)
    return out.getvalue()


def read(a):
    result = read_barcode(save(a))
    return result["code"] or result["reason"]


def patch(a, left, top, width, height, value=255):
    out = a.copy()
    out[top:top + height, left:left + width] = value
    return out


def stacked(top, bottom):
    return np.vstack([top, bottom])


def test_cas_nominal_ean13():
    assert read_barcode(save(draw(CODE))) == {
        "ok": True, "code": CODE, "format": "EAN-13", "lines": 30, "reason": None}


def test_un_ean8_n_est_pas_lu():
    assert read(draw(SHORT)) == "no line read a code"


def test_entree_banale_un_upc_a_sort_en_treize_chiffres():
    assert read(draw("0036000291452")) == "0036000291452"


def test_penche_couche_ou_a_l_envers():
    base = draw(CODE)
    for cos, sin in ((0.9986, 0.0523), (0.866, 0.5), (0.7071, 0.7071), (0, 1), (-1, 0)):
        assert read(turn(base, cos, sin)) == CODE, (cos, sin)


def test_mal_eclaire_tant_que_le_contraste_reste():
    base = draw(CODE)
    ramp = np.linspace(0.25, 1, base.shape[1])
    assert read((base * ramp).astype(int)) == CODE
    assert read((base * 0.25).astype(int)) == CODE
    assert read((base * 0.15).astype(int)) == "no line read a code"


def test_point_de_rupture_le_flou_qui_couvre_deux_barres_fines():
    """A narrow bar is 3 pixels: averaged over 5 it is read, over 6 nothing is.
    Witness: sharp and tilted by 30 degrees, it is read."""
    base = draw(CODE, unit=3)
    assert read(box_blur(base, 5)) == CODE
    assert read(box_blur(base, 6)) == "no line read a code"
    assert read(turn(base, 0.866, 0.5)) == CODE


def test_le_code_trop_petit_dans_la_photo():
    photo = np.full((4000, 3000), 255)
    label = draw(CODE, height=100)
    photo[1800:1800 + label.shape[0], 900:900 + label.shape[1]] = label
    assert read(photo) == "fewer than three lines agree"


def test_un_reflet_sur_toute_la_hauteur_des_barres():
    base = draw(CODE)
    assert read(patch(base, 140, 0, 20, base.shape[0])) == "no line read a code"
    assert read(patch(base, 0, 60, base.shape[1], 20)) == CODE


def test_limite_une_marge_blanche_trop_courte():
    assert read(draw(CODE, quiet=6)) == CODE
    assert read(draw(CODE, quiet=3)) == "no line read a code"


def test_une_cle_juste_n_est_pas_le_bon_code():
    """The intended label is blurred, a neighbour's is sharp: the neighbour's
    number comes back, with ok True."""
    result = read_barcode(save(stacked(box_blur(draw(CODE), 7), draw(OTHER))))
    assert (result["ok"], result["code"]) == (True, OTHER)


def test_deux_codes_nets_sont_refuses():
    assert read(stacked(draw(CODE), draw(OTHER))) == "lines read different codes"


def check_digit(body):
    return str(-sum(int(d) * (3 if n % 2 == 0 else 1) for n, d in enumerate(body[::-1])) % 10)


def test_la_cle_ne_voit_pas_l_echange_de_deux_voisins_distants_de_cinq():
    assert check_digit("201600000000") == check_digit("206100000000")
    assert read(draw("201600000000" + check_digit("201600000000"))) == "201600000000" + check_digit("206100000000")


def test_une_cle_fausse_n_est_pas_rendue():
    assert read(draw(CODE[:-1] + "4")) == "no line read a code"


def test_limite_des_barres_fines_d_un_pixel():
    assert read(draw(CODE, unit=1, height=40)) == CODE


def test_une_forte_perspective_n_est_pas_lue():
    base = draw(CODE)
    h, w = base.shape
    for share, expected in ((0.05, CODE), (0.25, "fewer than three lines agree")):
        image = Image.fromarray(base.astype("uint8")).transform(
            (w, h), Image.Transform.QUAD, (0, 0, int(w * share), h, int(w * (1 - share)), h, w, 0),
            resample=Image.Resampling.BILINEAR, fillcolor=255)
        assert read(np.array(image).astype(int)) == expected


def test_hostile_des_barres_au_hasard_ne_rendent_aucun_code():
    rng = random.Random(3)
    for _ in range(20):
        row = np.array([v for n in range(80) for v in [255 * (n % 2)] * (3 * rng.randint(1, 4))])
        assert read(np.tile(row, (120, 1))) == "no line read a code"


def test_orientation_exif_transparence_et_formats():
    base = Image.fromarray(draw(CODE).astype("uint8"))
    exif = Image.Exif()
    exif[0x0112] = 6
    assert read_barcode(save(base.rotate(90, expand=True), "JPEG", exif=exif))["code"] == CODE
    clear = Image.new("RGBA", base.size, (0, 0, 0, 255))
    clear.putalpha(base.point(lambda v: 255 - v))
    assert read_barcode(save(clear))["code"] == CODE
    for kind in ("JPEG", "WEBP"):
        assert read_barcode(save(base, kind))["code"] == CODE


def test_vide_type_inattendu_et_fichiers_refuses():
    unreadable = "not a readable JPEG, PNG or WebP image"
    good = save(draw(CODE))
    for data in (b"", b"\xef\xbb\xbfphoto", good[:len(good) // 2], save(draw(CODE), "GIF")):
        assert read_barcode(data)["reason"] == unreadable
    assert read_barcode("photo.jpg")["reason"] == "expected bytes, not str"
    assert read_barcode(bytes(MAX_BYTES + 1))["reason"] == "file over the size cap"
    assert read(np.full((1, 1), 255)) == "no line read a code"


def test_limite_une_image_au_dessus_du_plafond_de_pixels():
    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    for width, height in ((8000, 7000), (20000, 10000)):
        png = (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 0, 0, 0, 0))
               + chunk(b"IDAT", zlib.compress(bytes(10))) + chunk(b"IEND", b""))
        assert read_barcode(png)["reason"] == "image over the pixel cap"


def test_production_une_photo_de_douze_millions_de_pixels_bruitee():
    noise = np.random.default_rng(0).integers(0, 256, (4000, 3000))
    data = save(noise)
    start = time.perf_counter()
    assert read_barcode(data)["reason"] == "no line read a code"
    assert time.perf_counter() - start < 30


def test_parite_les_memes_images_les_memes_reponses():
    """The same pictures, the same answers and line counts as n0.test.js."""
    base = draw(CODE)
    cases = [base, turn(base, 0.866, 0.5), box_blur(base, 5), turn(base, 0, 1)]
    assert [read_barcode(save(a))["lines"] for a in cases] == [30, 12, 31, 30]
