"""
Les documents d'essai, fabriqués octet par octet pour cette fiche.

`fixtures.mjs` à côté fabrique exactement les mêmes : c'est ce qui épingle les deux
implémentations l'une à l'autre. Tous les noms et montants sont inventés.
"""

import base64
import re
import zlib


def text(x, y, words):
    """Une ligne de texte posée sur la page, en Helvetica."""
    words = words.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return f"BT /F 12 Tf {x} {y} Td ({words}) Tj ET\n"


def box(x, y, width, height):
    """Un rectangle noir, comme en pose un éditeur de PDF."""
    return f"0 0 0 rg {x} {y} {width} {height} re f\n"


def pdf(*pages, page_keys="/MediaBox[0 0 400 200]", extra=(), info=""):
    """Un PDF minimal. Les objets d'extra portent les numéros 5, 6, 7…"""
    first = 5 + len(extra)
    kids = " ".join(f"{first + 2 * n} 0 R" for n in range(len(pages)))
    objects = [
        "<</Type/Catalog/Pages 2 0 R/AcroForm<</Fields[5 0 R]/DR<</Font<</F 3 0 R>>>>/DA(/F 12 Tf)>>>>"
        if any("/Widget" in e for e in extra) else "<</Type/Catalog/Pages 2 0 R>>",
        f"<</Type/Pages/Count {len(pages)}/Kids[{kids}]>>",
        "<</Type/Font/Subtype/Type1/BaseFont/Helvetica/Encoding/WinAnsiEncoding>>",
        f"<<{info}>>",
        *extra,
    ]
    for n, content in enumerate(pages):
        objects.append(
            f"<</Type/Page/Parent 2 0 R{page_keys}/Contents {first + 2 * n + 1} 0 R"
            "/Resources<</Font<</F 3 0 R>>/XObject<</I 5 0 R>>>>>>"
        )
        objects.append(f"<</Length {len(content.encode('cp1252'))}>>stream\n{content}\nendstream")
    body, table = b"%PDF-1.7\n", "0000000000 65535 f \n"
    for number, content in enumerate(objects, 1):
        table += f"{len(body):010d} 00000 n \n"
        body += f"{number} 0 obj\n{content}\nendobj\n".encode("cp1252")
    size = len(objects) + 1
    return body + (
        f"xref\n0 {size}\n{table}trailer\n<</Size {size}/Root 1 0 R/Info 4 0 R>>\n"
        f"startxref\n{len(body)}\n%%EOF\n"
    ).encode()


def streams(data):
    """Tout ce qu'un fichier contient, flux compressés ouverts : rien ne peut s'y cacher."""
    result = []
    for match in re.finditer(rb"stream\r?\n", data):
        try:
            result.append(zlib.decompressobj().decompress(data[match.end():]))
        except zlib.error:
            pass
    return result


def pictures(data):
    """Les pixels des pages d'un fichier rendu : le seul contenu qui porte de l'information."""
    return [s for s in streams(data) if len(s) > 1000]


def revised(data, number, content):
    """Le même fichier, enregistré par ajout : l'ancienne version reste dedans."""
    start = len(data)
    entry = f"{number} 0 obj\n<</Length {len(content)}>>stream\n{content}\nendstream\nendobj\n"
    previous = data.rsplit(b"startxref\n", 1)[1].split(b"\n")[0].decode()
    return data + (
        f"{entry}xref\n{number} 1\n{start:010d} 00000 n \ntrailer\n<</Size {number + 1}/Root 1 0 R/Prev {previous}>>\n"
        f"startxref\n{start + len(entry)}\n%%EOF\n"
    ).encode()


def stream(keys, content):
    return f"<<{keys}/Length {len(content)}>>stream\n{content}\nendstream"


ANNOTS = "/MediaBox[0 0 400 200]/Annots[5 0 R]"
IMAGE = stream("/Type/XObject/Subtype/Image/Width 2/Height 1/ColorSpace/DeviceGray/BitsPerComponent 8", "A0")
DRAW_IMAGE = "200 0 0 50 40 40 cm /I Do\n"


def appearance(words):
    """Ce qu'un commentaire ou un champ de formulaire dessine sur la page."""
    return stream("/Type/XObject/Subtype/Form/BBox[0 0 200 20]/Resources<</Font<</F 3 0 R>>>>", text(2, 4, words))


def comment(name):
    note = f"<</Type/Annot/Subtype/FreeText/Rect[40 80 240 100]/F 4/Contents({name})/DA(/F 12 Tf)/AP<</N 6 0 R>>>>"
    return pdf(text(40, 150, "Contrat"), page_keys=ANNOTS, extra=[note, appearance(name)])


def form(name):
    field = (f"<</Type/Annot/Subtype/Widget/FT/Tx/T(nom)/V({name})/Rect[40 80 240 100]/F 4"
             "/DA(/F 12 Tf 0 g)/AP<</N 6 0 R>>>>")
    return pdf(text(40, 150, "Nom :"), page_keys=ANNOTS, extra=[field, appearance(name)])


def attachment(name):
    return pdf(text(40, 150, "Contrat"), page_keys=ANNOTS, extra=[
        "<</Type/Annot/Subtype/FileAttachment/Rect[40 80 60 100]/FS 6 0 R>>",
        "<</Type/Filespec/F(salaires.txt)/EF<</F 7 0 R>>>>",
        stream("/Type/EmbeddedFile", name),
    ])


# Un scan rangé dans un groupe, comme le fait un logiciel de mise en page.
NESTED = pdf("/I Do\n", extra=[
    stream("/Type/XObject/Subtype/Form/BBox[0 0 400 200]/Resources<</XObject<</J 6 0 R>>>>",
           "q 200 0 0 50 40 40 cm /J Do Q"), IMAGE])

# Un fichier qui demande un mot de passe à l'ouverture.
LOCKED = zlib.decompress(base64.b64decode(
    "eNqtU0to1EAYvliKA/UmKIrMpb3ZzDuJLIt9rZYqLVvfpYXJZNKmrEnJZqX14AtBD16UXjx4s5fqTYV6EirWkw8UX6AXHydB"
    "BBVaiuhkt+0urEczJMx8/zf//+V/tA/1FnbjThu0f/z07CXAEMHYmwS5HLCGktivKJ3AHCEeD/zAJTgP8nmgIz/jkAbuoZkp"
    "Da0hOa7LwOqJK1EKMbAGQr8MRyAzxCIcbbhKm672yFSW4nFQ8wEz30VgDVbSUhiZs1091x2wf8YG1kHth7I7njZRkVkMIUjM"
    "O5qJilIdpWXIa66LuhxXEmV8Zz4KxlrbQLEeyjo26E1qVcP7a3+R4ZlpSCbG2ZrMuizeIOuAjsbTCYgJyQjlNNHyJNh+597z"
    "t0sd7OuXcy+STSto4ekL3TZ7fuFDS1Henm3bOrL0beT45dYz16/NjO19fXXb3bHhHSde7Tr7/sciHaC3Hz/q3Px9Pnjn8lv7"
    "5i4vL69u6V38ue/m6p+WQw86fj1JbpS6fgdP9xTuT/zc+bl15csl/+KbhSv4wsO5+Uzimog1saIph1kWgDVc8dLqMQNNFbtl"
    "WVfzY+3XpVM6DZUEVl+kYj+MxqF1NIy6onK4DjRkw64HqINOQ9QjWZMUIdlIFkMmtZARl7nCJq4xFMJSalrQGk5l5MvENz0B"
    "c5pLxyfCsT3f9ZEKApcJz5aK84Bj5GBfBcjHWHDOFPMC5SHJNWMiEK6WzJGmgIdhzkaUMgcrpRWhWntKOEoRYnMqHCltV3nC"
    "5YRypGwqCQkcaWuOfc9hykU8oI2zMJ3oACDoArTxQBOechjADQyb9qhaojrG3SYMY6cZc2gTZtQ3YRzZTZhAzTxBGrSkiQxL"
    "OqmWZDg8rc1vWMU4TiGtjUp/FMQQr+17zWjlBBFCUIEFE5gSSgWhjvkyyqgwSLbn1DUcLqpEs4zVsLITFyT/P1yMVrswmZlK"
    "obM+h+VUJmm1GA51QXt732AB/AVbxV+E"
))
