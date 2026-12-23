import io
import json
import struct
import subprocess
import time
import zlib
from base64 import b64decode, b64encode
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import n2
from n2 import MAX_PIXELS, hide_faces, yunet

# No real face here: a magenta disc stands for a face the detector finds, a green
# disc for a face it misses. The double reads the pixels it is given, so scale and
# rotation are really exercised. What YuNet itself finds is not tested here.
ICI = Path(__file__).parent
MAGENTA, GREEN, GREY = (255, 0, 255), (0, 255, 0), (150, 150, 150)
NOTHING = {"image": None, "covered": []}


def picture(size=(400, 300), found=(), missed=(), mode="RGB"):
    image = Image.new("RGB", size, GREY)
    for color, discs in ((MAGENTA, found), (GREEN, missed)):
        for x, y, r in discs:
            ImageDraw.Draw(image).ellipse((x - r, y - r, x + r, y + r), fill=color)
    return image.convert(mode)


def encode(image, kind="PNG", **options):
    out = io.BytesIO()
    image.save(out, kind, **options)
    return out.getvalue()


def is_color(pixels, color):
    return (np.abs(np.asarray(pixels).astype(int) - color) < 60).all(axis=2)


def detect(copy):
    """One rectangle around the magenta pixels of the copy, if any."""
    ys, xs = np.nonzero(is_color(copy, MAGENTA))
    if not len(xs):
        return []
    return [[xs.min(), ys.min(), xs.max() + 1 - xs.min(), ys.max() + 1 - ys.min()]]


def opened(result):
    return Image.open(io.BytesIO(result["image"]))


def test_cas_nominal_le_visage_trouve_est_couvert_d_un_aplat_noir():
    result = hide_faces(encode(picture(found=[(100, 90, 20)]), "JPEG"), detect)
    assert result["reason"] is None
    pixels = np.asarray(opened(result))
    assert not is_color(pixels, MAGENTA).any()
    for left, top, right, bottom in result["covered"]:  # 41 pixels plus a quarter on each side
        assert abs(left - 70) <= 2 and abs(top - 60) <= 2
        assert abs(right - 131) <= 2 and abs(bottom - 121) <= 2
    assert pixels[65:115, 75:125].max() < 20  # solid, not blurred
    assert abs(int(pixels[250, 350, 0]) - 150) < 5


def test_point_de_rupture_un_visage_manque_reste_visible_et_rien_ne_le_dit():
    """Le visage de profil au bout de la rangée n'est pas trouvé : il reste intact.
    Témoin : le visage trouvé sur la même photo est couvert."""
    result = hide_faces(encode(picture(found=[(100, 90, 20)], missed=[(300, 90, 20)])), detect)
    pixels = np.asarray(opened(result))
    assert not is_color(pixels, MAGENTA).any()
    assert is_color(pixels, GREEN).sum() > 1000
    assert result["reason"] is None and all(box[2] < 280 for box in result["covered"])


def test_aucun_visage_trouve_ne_rend_pas_d_image():
    for photo in (picture(), picture(missed=[(300, 90, 20)])):
        assert hide_faces(encode(photo), detect) == {
            **NOTHING, "reason": "no face detected, nothing was covered"}


def test_l_orientation_est_appliquee_et_l_exif_ne_ressort_pas():
    exif = Image.Exif()
    exif[0x0112], exif[0x010E] = 6, "thumbnail of the original face"
    photo = encode(picture(found=[(100, 90, 20)]), "JPEG", exif=exif.tobytes())
    result = hide_faces(photo, detect)
    assert b"Exif" in photo and b"Exif" not in result["image"] and b"thumbnail" not in result["image"]
    assert opened(result).size == (300, 400)
    assert abs(result["covered"][0][0] - (300 - 121)) <= 2


def test_deux_echelles_et_trois_sens():
    seen = []

    def watch(copy):
        seen.append(copy.size)
        return detect(copy)
    result = hide_faces(encode(picture((3000, 2000), found=[(700, 500, 200)])), watch)
    assert seen == [(640, 427), (427, 640), (427, 640), (1920, 1280), (1280, 1920), (1280, 1920)]
    assert len(result["covered"]) == 6
    for left, top, right, bottom in result["covered"]:  # all six map back to the same place
        assert abs(left - 400) < 15 and abs(top - 200) < 15
        assert abs(right - 1000) < 15 and abs(bottom - 800) < 15
    seen.clear()
    hide_faces(encode(picture()), watch)
    assert seen == [(400, 300), (300, 400), (300, 400)]  # a small photo is never enlarged


def test_un_visage_au_bord_est_rogne_au_cadre():
    result = hide_faces(encode(picture(found=[(0, 0, 30), ])), detect)
    assert all(box[:2] == [0, 0] for box in result["covered"])
    result = hide_faces(encode(picture(found=[(399, 299, 30)])), detect)
    assert all(box[2:] == [400, 300] for box in result["covered"])


def test_un_rectangle_hors_de_l_image_ne_compte_pas():
    outside = [[900, 50, 40, 40], [50, 900, 40, 40], [-200, 50, 40, 40], [50, -200, 40, 40]]
    photo = encode(picture())
    for box in outside:
        assert hide_faces(photo, lambda copy, box=box: [box]) == {
            **NOTHING, "reason": "no face detected, nothing was covered"}
    mixed = hide_faces(photo, lambda copy: [*outside, [80, 70, 40, 40]])
    assert mixed["reason"] is None and len(mixed["covered"]) == 3  # one per direction


def test_production_les_formes_courantes_de_png_et_de_jpeg():
    photo = picture(found=[(100, 90, 20)])
    for data in (encode(photo.convert("P")), encode(photo.convert("RGBA")),
                 encode(photo, "JPEG", progressive=True), encode(photo.convert("CMYK"), "JPEG")):
        assert hide_faces(data, lambda copy: [[80, 70, 40, 40]])["reason"] is None
    clear = Image.new("RGBA", (400, 300), (255, 0, 255, 0))  # hidden under transparency
    assert np.asarray(opened(hide_faces(encode(clear), lambda copy: [[0, 0, 9, 9]])))[200, 200].min() > 250


def test_vide_mal_forme_ou_autre_format():
    whole = encode(picture(), "JPEG")
    for data in (b"", b"photo", whole[: len(whole) // 2], encode(picture(), "GIF"), encode(picture(), "WEBP")):
        assert hide_faces(data, detect) == {**NOTHING, "reason": "not a readable JPEG or PNG file"}
    assert hide_faces("photo.jpg", detect)["reason"] == "expected bytes, not str"


def test_gris_seize_bits_refuse():
    data = encode(Image.fromarray(np.full((300, 400), 30000, "uint16")))
    assert hide_faces(data, detect)["reason"] == "16-bit greyscale picture, not handled"


def header_only(width, height):
    """A PNG that only announces its size."""
    chunk = b"IHDR" + struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    end = b"\0\0\0\0IDAT" + struct.pack(">I", zlib.crc32(b"IDAT"))
    return b"\x89PNG\r\n\x1a\n" + struct.pack(">I", 13) + chunk + struct.pack(">I", zlib.crc32(chunk)) + end


def test_limite_de_taille_et_photo_enorme():
    start = time.perf_counter()
    at_limit = encode(picture((10_000, 5_000), found=[(700, 500, 200)]), compress_level=1)
    assert 10_000 * 5_000 == MAX_PIXELS
    assert hide_faces(at_limit, detect)["reason"] is None
    for size in ((10_000, 5_001), (60_000, 60_000)):
        assert hide_faces(header_only(*size), detect)["reason"] == "picture over the size cap"
    assert time.perf_counter() - start < 120


class FakeNet:
    """The surface of cv2.FaceDetectorYN used by the snippet."""

    def __init__(self, rows):
        self.rows, self.calls = rows, []

    def create(self, *arguments):
        self.calls.append(arguments)
        return self

    def setInputSize(self, size):
        self.calls.append(size)

    def detect(self, pixels):
        self.calls.append(pixels[0, 0].tolist())
        return 1, self.rows


def test_yunet_recoit_du_bgr_et_ses_lignes_sont_decodees():
    row = np.array([[10.5, 20, 30, 40, *range(10), 0.9]], dtype="float32")
    fake = type("cv", (), {"FaceDetectorYN": FakeNet(row)})
    find = yunet("yunet.onnx", fake)
    assert find(Image.new("RGB", (64, 48), (1, 2, 3))) == [[10.5, 20.0, 30.0, 40.0]]
    assert fake.FaceDetectorYN.calls == [("yunet.onnx", "", (320, 320), 0.5), (64, 48), [3, 2, 1]]
    fake.FaceDetectorYN.rows = None  # what OpenCV returns when it finds nothing
    assert find(Image.new("RGB", (64, 48))) == []


def test_parite_avec_javascript():
    exif = Image.Exif()
    exif[0x0112] = 8
    cases = [encode(picture(found=[(100, 90, 20)])), encode(picture()), b"", b"photo",
             encode(picture((3000, 2000), found=[(700, 500, 200)])), encode(picture(), "GIF"),
             encode(picture(found=[(0, 0, 30)]), exif=exif), header_only(10_000, 5_001),
             encode(Image.fromarray(np.full((300, 400), 30000, "uint16")))]
    script = (
        "import {hideFaces} from './n2.js'; let s=''; for await (const c of process.stdin) s+=c;"
        "const detect=({data,width,height})=>{let [l,t,r,b]=[1e9,1e9,-1,-1];"
        "for(let y=0;y<height;y++)for(let x=0;x<width;x++){const i=(y*width+x)*3;"
        "if(data[i]>195&&data[i+1]<60&&data[i+2]>195){l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x+1);b=Math.max(b,y+1)}}"
        "return r<0?[]:[[l,t,r-l,b-t]]}; const out=[];"
        "for(const b of JSON.parse(s)){const r=await hideFaces(Buffer.from(b,'base64'),detect);"
        "out.push({...r,image:r.image&&r.image.toString('base64')})} console.log(JSON.stringify(out));")
    out = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ICI, check=True, text=True,
                         input=json.dumps([b64encode(c).decode() for c in cases]), capture_output=True).stdout
    for case, theirs in zip(cases, json.loads(out), strict=True):
        ours = hide_faces(case, detect)
        assert ours["reason"] == theirs["reason"] and len(ours["covered"]) == len(theirs["covered"])
        for mine, other in zip(ours["covered"], theirs["covered"]):  # resampling differs slightly
            assert max(abs(a - b) for a, b in zip(mine, other)) <= 8
        if ours["image"]:
            assert opened(ours).size == Image.open(io.BytesIO(b64decode(theirs["image"]))).size


def test_reglages_publies():
    assert (n2.EDGES, n2.TURNS, n2.MIN_SCORE, n2.MARGIN) == ((640, 1920), (0, 90, 270), 0.5, 0.25)
