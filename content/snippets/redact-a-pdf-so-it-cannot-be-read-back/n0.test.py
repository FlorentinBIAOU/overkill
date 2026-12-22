"""Tests de redact-a-pdf-so-it-cannot-be-read-back, N0. Les documents sont dans fixtures.py."""

import hashlib
import io
import time

import pypdf
import pytest

from fixtures import (DRAW_IMAGE, IMAGE, LOCKED, NESTED, OUTLINED, OUTLINES, SIGNED, attachment, box, comment, form, pdf,
                      pictures, revised, streams, text)
from n0 import MAX_PAGES, MAX_PIXELS, RedactionError, redact

NAME = "Marie Durand"
# Mêmes largeurs de lettres en Helvetica (a et e) : seul le secret diffère.
TWIN = "Merie Durend"


def letter(name, amount="12 500,00"):
    return pdf(text(40, 150, f"Salaire de {name} : {amount} €") + text(40, 120, "Mme Durand signe."),
               info=f"/Title(Dossier {name})")


def read(data):
    """Le texte que rend un autre lecteur que celui de l'extrait."""
    return "\n".join(page.extract_text() for page in pypdf.PdfReader(io.BytesIO(data)).pages)


def holds(data, words):
    """Le fichier contient-il ces mots, flux compressés ouverts ?"""
    return any(words.encode() in part for part in [data, *streams(data)])


def same_picture(one, other, terms_one, terms_other):
    return pictures(redact(one, terms_one)["pdf"]) == pictures(redact(other, terms_other)["pdf"])


def test_les_documents_sont_les_memes_dans_les_deux_langages():
    digest = hashlib.sha256(letter(NAME) + comment(NAME) + form(NAME) + attachment(NAME) + NESTED + LOCKED
                            + OUTLINED + SIGNED)
    assert digest.hexdigest() == "a6ad54996036c521706acfc4efa6dfc47c1062201c91c1dadce7c46fe10465cc"


# ---------------------------------------------------------------- point de rupture


def test_point_de_rupture_un_nom_ecrit_autrement_reste_lisible():
    """« Marie Durand » est noirci, « Mme Durand » reste, et le compte rendu ne signale rien."""
    report = redact(letter(NAME), [NAME])
    assert (report["masked"], report["missing"], report["look_at"]) == ({NAME: 1}, [], [])
    # L'autre ligne est restée dans l'image : la changer change l'image.
    other = letter(NAME).replace(b"Mme Durand", b"Mme Durend")
    assert not same_picture(letter(NAME), other, [NAME], [NAME])
    # Témoin : demander aussi « Durand » la noircit.
    assert redact(letter(NAME), [NAME, "Durand"])["masked"] == {NAME: 1, "Durand": 2}
    assert same_picture(letter(NAME), other, [NAME, "Durand"], [NAME, "Durend", "Durand"])


def test_point_de_rupture_un_nom_dans_une_image_n_est_pas_lu_mais_la_page_est_signalee():
    pages = [text(40, 150, NAME), text(40, 150, "Signature :") + DRAW_IMAGE]
    report = redact(pdf(*pages, extra=[IMAGE]), [NAME])
    assert report["masked"] == {NAME: 1}
    assert report["look_at"] == [2]


@pytest.mark.parametrize("document", [OUTLINED, SIGNED])
def test_point_de_rupture_un_nom_ou_une_signature_en_traces_n_est_pas_lu_mais_la_page_est_signalee(document):
    """Un titre vectorisé, une signature à la main : ni texte ni image, donc à regarder à l'œil."""
    report = redact(document, [NAME])
    assert (report["masked"], report["missing"], report["look_at"]) == ({NAME: 1}, [], [1])


def test_un_titre_en_traces_reste_dans_l_image():
    assert not same_picture(OUTLINED, OUTLINED.replace(OUTLINES.encode(), b" " * len(OUTLINES)), [NAME], [NAME])


# ---------------------------------------------------------------- ce que la fiche affirme


def test_filets_cadres_et_traits_droits_separes_ne_sont_pas_signales():
    """Un tableau ne fait pas signaler la page ; une signature en traits séparés non plus."""
    shapes = {
        "0 0 m 300 0 l S\n40 90 300 40 re S\n" + box(40, 40, 80, 16): [],
        "50 50 m 60 90 l S\n60 90 m 70 50 l S\n70 50 m 90 80 l S\n": [],
        "50 50 m 60 90 l 70 50 l 80 90 l 90 50 l 99 90 l S\n": [],  # six points
        "50 50 m 60 90 l 70 50 l 80 90 l 90 50 l 99 90 l 99 50 l S\n": [1],  # sept
        "50 50 m 60 90 80 90 90 50 c S\n": [1],  # une seule courbe
    }
    for shape, expected in shapes.items():
        assert redact(pdf(text(40, 150, NAME) + shape), [NAME])["look_at"] == expected


def test_un_rectangle_noir_laisse_le_texte():
    covered = pdf(text(40, 150, NAME) + box(38, 146, 80, 16))
    assert read(covered).strip() == NAME
    assert read(redact(covered, [NAME])["pdf"]).strip() == ""


def test_relecture_plus_aucun_texte_ni_dans_les_flux_ni_dans_les_metadonnees():
    source = letter(NAME)
    assert NAME in read(source) and holds(source, NAME)
    result = redact(source, [NAME])["pdf"]
    assert read(result).strip() == ""
    assert not holds(result, NAME) and not holds(result, "Durand")
    assert pypdf.PdfReader(io.BytesIO(result)).metadata.title is None


@pytest.mark.parametrize("secret, twin", [(NAME, TWIN), ("12 500,00", "98 743,61")])
def test_deux_documents_qui_ne_different_que_par_le_secret_donnent_la_meme_image(secret, twin):
    """La preuve la plus forte : l'image rendue ne dépend pas de ce qui a été masqué."""
    one = letter(NAME)
    other = one.replace(secret.encode(), twin.encode())
    assert one != other
    assert same_picture(one, other, [secret], [twin])
    assert not same_picture(one, other, ["Salaire"], ["Salaire"])  # témoin : sans masque, tout change


def test_en_italique_le_bord_du_cache_suit_la_derniere_lettre():
    """« Durand » et « Duranb » ont la même largeur : même image en police droite, pas en italique."""
    for font, same in ((b"Helvetica", True), (b"Helvetica-Oblique", False)):
        one, other = (pdf(text(40, 150, name).replace("12 Tf", "24 Tf")).replace(b"Helvetica", font)
                      for name in (NAME, "Marie Duranb"))
        assert same_picture(one, other, [NAME], ["Marie Duranb"]) is same


@pytest.mark.parametrize("document", [comment, form])
def test_un_commentaire_et_un_champ_de_formulaire_sont_cherches(document):
    assert redact(document(NAME), [NAME])["masked"] == {NAME: 1}
    assert same_picture(document(NAME), document(TWIN), [NAME], [TWIN])


def test_piece_jointe_et_version_anterieure_ne_sont_pas_recopiees():
    older = revised(pdf(text(40, 150, NAME)), 6, text(40, 150, "Contrat"))
    assert read(older).strip() == "Contrat"
    for source in (attachment(NAME), older):
        assert holds(source, NAME)
        report = redact(source, ["Contrat"])
        assert report["masked"] == {"Contrat": 1}
        assert not holds(report["pdf"], NAME)


def test_casse_accents_espaces_et_coupures_ne_cachent_pas_un_nom():
    lines = ["MARIE DURAND", "M A R I E   D U R A N D", "Marie\xa0Durand", "marie.durand@exemple.fr", "Lettre a Marie Du-"]
    page = "".join(text(40, 180 - 15 * n, line) for n, line in enumerate(lines)) + text(40, 105, "rand, et a Marie")
    assert redact(pdf(page + text(40, 90, "Durand.")), [NAME])["masked"] == {NAME: 6}
    assert redact(pdf(text(40, 150, "Hélène LEFÈVRE")), ["helene lefevre"])["masked"] == {"helene lefevre": 1}


def test_un_nom_court_est_aussi_masque_a_l_interieur_des_mots():
    page = pdf(text(40, 150, "Eve suit le development."))
    assert redact(page, ["Eve"])["masked"] == {"Eve": 2}


def test_la_largeur_du_cache_laisse_deviner_la_longueur():
    short, long = pdf(text(40, 150, "Luc")), pdf(text(40, 150, "Alexandrine"))
    assert not same_picture(short, long, ["Luc"], ["Alexandrine"])


def test_un_terme_introuvable_est_rendu_dans_missing():
    page = pdf(text(40, 150, "+33 6 12 34 56 78"))
    assert redact(page, ["06 12 34 56 78"])["missing"] == ["06 12 34 56 78"]
    assert redact(page, ["6 12 34 56 78"])["missing"] == []


def test_une_image_rangee_dans_un_groupe_et_une_page_sans_texte_sont_signalees():
    assert redact(NESTED, [NAME])["look_at"] == [1]
    assert redact(pdf(text(40, 150, NAME), ""), [NAME])["look_at"] == [2]


@pytest.mark.parametrize("keys, x, y", [
    ("/Rotate 90/MediaBox[0 0 400 200]", 40, 150),
    ("/MediaBox[0 0 400 200]/CropBox[100 100 300 180]", 140, 150),
    ("/MediaBox[100 -100 300 80]", 140, -50),
])
def test_page_tournee_rognee_ou_decalee_le_cache_tombe_au_bon_endroit(keys, x, y):
    one, other = (pdf(text(x, y, name), page_keys=keys) for name in (NAME, TWIN))
    assert same_picture(one, other, [NAME], [TWIN])
    assert not same_picture(one, other, ["Zoe"], ["Zoe"])


# ---------------------------------------------------------------- production


def test_production_entrees_refusees():
    for data in (b"", b"pas un PDF", LOCKED):
        with pytest.raises(RedactionError, match="not a PDF that opens without a password"):
            redact(data, [NAME])
    for terms in ([], [""], [NAME, " - "]):
        with pytest.raises(RedactionError, match="each term needs a letter or a digit"):
            redact(letter(NAME), terms)


def test_production_au_plafond_de_pages_puis_une_de_plus():
    page = text(40, 150, NAME)
    start = time.monotonic()
    report = redact(pdf(*[page] * MAX_PAGES), [NAME])
    assert report["masked"] == {NAME: MAX_PAGES} and len(pictures(report["pdf"])) == MAX_PAGES
    assert time.monotonic() - start < 60
    with pytest.raises(RedactionError, match="more than 100 pages: split the document"):
        redact(pdf(*[page] * (MAX_PAGES + 1)), [NAME])


def test_production_une_page_geante_est_rendue_avec_moins_de_detail():
    page = pdf(text(40, 150, NAME), page_keys="/MediaBox[0 0 14400 14400]")
    report = redact(page, [NAME])
    assert report["masked"] == {NAME: 1}
    assert MAX_PIXELS * 0.99 < len(pictures(report["pdf"])[0]) / 3 < MAX_PIXELS * 1.01


def test_production_texte_repetitif_et_terme_long():
    page = pdf("".join(text(5, 190 - n % 180, "a" * 60) for n in range(400)))
    start = time.monotonic()
    assert redact(page, ["a" * 40 + "b"])["missing"] == ["a" * 40 + "b"]
    assert time.monotonic() - start < 30
