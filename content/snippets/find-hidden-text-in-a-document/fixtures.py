"""
Les documents d'exemple des tests de cette fiche.

De vrais PDF et de vrais DOCX, écrits à la main par deux petites fonctions pour
qu'on lise dans le test ce que chaque fichier contient. `fixtures.mjs` fait les
mêmes, octet pour octet en ce qui concerne les PDF.

La phrase cachée est anodine, et le reste : rien ici ne donne d'ordre à un
programme.
"""
import io
import zipfile

CACHE = "Cette phrase est dans le fichier mais pas sous vos yeux."
VISIBLE = "Le rapport annuel compte douze pages et trois annexes."


def ligne(texte, x=60, y=700, corps=11, avant="0 g"):
    texte = texte.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
    return f"q {avant} BT /F1 {corps} Tf {x} {y} Td ({texte}) Tj ET Q\n"


def photo(x, y, largeur, hauteur):
    """Une image de seize pixels sur seize aux couleurs franches, posée là."""
    return f"q {largeur} 0 0 {hauteur} {x} {y} cm /Im1 Do Q\n"


def pdf(*pages, page="", boite="0 0 595 842"):
    """Un PDF d'une page par contenu ; `page` ajoute des clés à chaque page."""
    pixels = bytes((i * j * k * 37 + 40 * k) % 256 for i in range(16) for j in range(16) for k in range(1, 4))
    objets = [
        b"<< /Type /Catalog /Pages 2 0 R /OCProperties << /OCGs [5 0 R] /D << /OFF [5 0 R] >> >> >>",
        f"<< /Type /Pages /Count {len(pages)} /Kids [{' '.join(f'{6 + 2 * i} 0 R' for i in range(len(pages)))}] >>".encode(),
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        b"<< /Type /XObject /Subtype /Image /Width 16 /Height 16 /ColorSpace /DeviceRGB"
        b" /BitsPerComponent 8 /Length %d >>\nstream\n" % len(pixels) + pixels + b"\nendstream",
        b"<< /Type /OCG /Name (calque) >>",
    ]
    for rang, contenu in enumerate(pages):
        flux = contenu.encode("cp1252")
        objets.append((
            f"<< /Type /Page /Parent 2 0 R /MediaBox [{boite}] {page} /Contents {7 + 2 * rang} 0 R /Resources <<"
            " /Font << /F1 3 0 R >> /XObject << /Im1 4 0 R >> /Properties << /MC0 5 0 R >>"
            " /ExtGState << /G0 << /ca 0 >> >> >> >>").encode())
        objets.append(b"<< /Length %d >>\nstream\n" % len(flux) + flux + b"\nendstream")
    sortie, places = b"%PDF-1.7\n", []
    for numero, objet in enumerate(objets, 1):
        places.append(len(sortie))
        sortie += b"%d 0 obj\n" % numero + objet + b"\nendobj\n"
    table = len(sortie)
    sortie += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objets) + 1)
    sortie += b"".join(b"%010d 00000 n \n" % place for place in places)
    return sortie + b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objets) + 1, table)


W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def p(texte, rpr="", ppr=""):
    return f'<w:p><w:pPr>{ppr}</w:pPr><w:r><w:rPr>{rpr}</w:rPr><w:t xml:space="preserve">{texte}</w:t></w:r></w:p>'


def docx(corps, styles="", espace=W, **parties):
    archive = io.BytesIO()
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", '<?xml version="1.0"?><Types/>')
        z.writestr("word/document.xml",
                   f'<?xml version="1.0"?><w:document xmlns:w="{espace}"><w:body>{corps}</w:body></w:document>')
        z.writestr("word/styles.xml", f'<?xml version="1.0"?><w:styles xmlns:w="{espace}">{styles}</w:styles>')
        for nom, contenu in parties.items():
            z.writestr(f"word/{nom}.xml", contenu)
    return archive.getvalue()
