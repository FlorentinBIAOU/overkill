import time
import unicodedata

import pytest

from n0 import DIGITS, EMAIL, GAP, MARGIN, NEW_COLUMN, read_resume


def pdf(*pages, lien=None) -> bytes:
    """
    Un vrai PDF, écrit à la main. Chaque page est une liste de textes posés :
    (x, y depuis le haut, corps, gras, texte). Le test JavaScript porte la même
    fonction et les mêmes pages. Tous les CV d'ici sont inventés.
    """
    police = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica{} /Encoding /WinAnsiEncoding >>"
    objets = ["<< /Type /Catalog /Pages 2 0 R >>", "", police.format(""), police.format("-Bold")]
    numeros = []
    for page in pages:
        flux = "".join(
            f"BT /F{2 if gras else 1} {corps} Tf {x} {842 - y} Td <{contenu.encode('cp1252').hex()}> Tj ET\n"
            for x, y, corps, gras, contenu in page)
        objets.append(f"<< /Length {len(flux)} >>\nstream\n{flux}endstream")
        annotation = (f" /Annots [<< /Type /Annot /Subtype /Link /Rect [40 700 90 712] "
                      f"/A << /S /URI /URI ({lien}) >> >>]") if lien else ""
        objets.append(f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents {len(objets)} 0 R"
                      f" /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >>{annotation} >>")
        numeros.append(len(objets))
    objets[1] = f"<< /Type /Pages /Count {len(numeros)} /Kids [{' '.join(f'{n} 0 R' for n in numeros)}] >>"
    sortie, positions = "%PDF-1.4\n", []
    for numero, objet in enumerate(objets, start=1):
        positions.append(len(sortie))
        sortie += f"{numero} 0 obj\n{objet}\nendobj\n"
    table = "".join(f"{p:010d} 00000 n \n" for p in positions)
    return (f"{sortie}xref\n0 {len(objets) + 1}\n0000000000 65535 f \n{table}"
            f"trailer << /Size {len(objets) + 1} /Root 1 0 R >>\nstartxref\n{len(sortie)}\n%%EOF").encode("latin-1")


def titre(x, y, contenu):
    return (x, y, 14, True, contenu)


def texte(x, y, contenu):
    return (x, y, 10, False, contenu)


def rubriques(cv) -> list:
    return [(s["kind"], s["title"], s["lines"]) for s in cv["sections"]]


NOM = (40, 50, 24, True, "Clémence Vasseur-Idrissou")

# Une colonne, les dates poussées à droite.
SIMPLE = [
    NOM, texte(40, 70, "06 12 34 56 78 – clemence.vasseur@example.com"),
    titre(40, 100, "Expérience professionnelle"),
    texte(40, 120, "Assistante de gestion, Ateliers Morel"), texte(480, 120, "2019 – 2024"),
    texte(40, 135, "Suivi des factures de quarante fournisseurs, relances et préparation de la paie"),
    titre(40, 165, "Formation"), texte(40, 185, "BTS Comptabilité et gestion"), texte(480, 185, "2015"),
    titre(40, 215, "Compétences"), texte(40, 235, "Excel, Sage 100"),
]

# Une barre latérale sur toute la hauteur, sous un bandeau en pleine largeur.
BARRE = [
    NOM, texte(40, 70, "Assistante de gestion, dix ans en petite entreprise, à l’aise avec la paie et les fournisseurs"),
    titre(40, 110, "Contact"), titre(220, 110, "Expériences"),
    texte(40, 130, "06 12 34 56 78"), texte(220, 130, "Assistante de gestion, Ateliers Morel"), texte(490, 130, "2019 – 2024"),
    texte(40, 145, "clemence.vasseur@example.com"), texte(230, 145, "• Suivi des factures fournisseurs et relances"),
    titre(40, 175, "Compétences"), texte(220, 175, "Secrétaire comptable, Garage du Pont"), texte(490, 175, "2015 – 2019"),
    texte(40, 195, "Excel avancé"), texte(230, 195, "• Saisie des écritures et rapprochements"),
    texte(40, 210, "Sage 100"), titre(220, 220, "Formation"),
    titre(40, 240, "Langues"), texte(220, 240, "BTS Comptabilité et gestion"),
    texte(40, 260, "Anglais"),
]

# Deux colonnes qui ne commencent qu'en bas, sous une partie en pleine largeur.
BAS_DE_PAGE = [
    NOM, titre(40, 100, "Expérience"),
    texte(40, 120, "Assistante de gestion, Ateliers Morel"), texte(480, 120, "2019 – 2024"),
    texte(40, 135, "Suivi des factures de quarante fournisseurs, relances et préparation de la paie"),
    texte(40, 150, "Accueil des visiteurs et tenue du standard pour les trois sites de la région"),
    titre(300, 180, "Loisirs"), titre(40, 184, "Langues"),
    texte(300, 200, "Chorale"), texte(40, 204, "Anglais"),
]


# ---------------------------------------------------------------------------
# Point de rupture
# ---------------------------------------------------------------------------


def test_point_de_rupture_deux_colonnes_sous_une_partie_en_pleine_largeur():
    """
    breaking_point : « Deux colonnes qui commencent sous une partie en pleine
    largeur se mélangent sans alerte : « Chorale » sort sous « Langues » ».
    Témoin : la barre latérale sur toute la hauteur est bien séparée.
    """
    cv = read_resume(pdf(BAS_DE_PAGE), "FR")
    assert rubriques(cv)[-2:] == [("other", "Loisirs", []), ("other", "Langues", ["Chorale", "Anglais"])]
    assert (cv["to_check"], cv["reason"]) == ([], None)
    assert ("other", "Langues", ["Anglais"]) in rubriques(read_resume(pdf(BARRE), "FR"))


def test_point_de_rupture_un_poste_reste_une_ligne():
    """
    breaking_point : « « Harbour Foods — Data Assistant » reste une ligne, sans
    dire lequel est l'employeur ». Témoin : l'ordre inverse sort de même, et la
    ligne est sous la bonne rubrique.
    """
    page = [titre(40, 50, "Work experience"), texte(40, 70, "Harbour Foods — Data Assistant"),
            texte(40, 85, "Operations Analyst, Northgate Logistics")]
    assert rubriques(read_resume(pdf(page), "GB"))[1:] == [
        ("experience", "Work experience", ["Harbour Foods — Data Assistant", "Operations Analyst, Northgate Logistics"])]


# ---------------------------------------------------------------------------
# Les autres affirmations du niveau
# ---------------------------------------------------------------------------


def test_le_cas_ordinaire_une_colonne_et_des_dates_a_droite():
    """need : coordonnées, expériences, formations, compétences ; docstring : « a tab where the page leaves a gap »."""
    cv = read_resume(pdf(SIMPLE), "FR")
    assert cv == {
        "contacts": [
            {"kind": "email", "value": "clemence.vasseur@example.com", "section": "header", "assumed_region": None},
            {"kind": "phone", "value": "+33612345678", "section": "header", "assumed_region": "FR"}],
        "sections": [
            {"kind": "header", "title": "header",
             "lines": ["Clémence Vasseur-Idrissou", "06 12 34 56 78 – clemence.vasseur@example.com"]},
            {"kind": "experience", "title": "Expérience professionnelle",
             "lines": ["Assistante de gestion, Ateliers Morel\t2019 – 2024",
                       "Suivi des factures de quarante fournisseurs, relances et préparation de la paie"]},
            {"kind": "education", "title": "Formation", "lines": ["BTS Comptabilité et gestion\t2015"]},
            {"kind": "skills", "title": "Compétences", "lines": ["Excel, Sage 100"]}],
        "to_check": [], "reason": None, "not_found": []}


def test_une_barre_laterale_se_lit_a_part():
    """docstring : « a sidebar counts as a column » ; la colonne principale est lue en dernier."""
    assert rubriques(read_resume(pdf(BARRE), "FR")) == [
        ("header", "header", ["Clémence Vasseur-Idrissou",
                              "Assistante de gestion, dix ans en petite entreprise, à l’aise avec la paie et les fournisseurs"]),
        ("other", "Contact", ["06 12 34 56 78", "clemence.vasseur@example.com"]),
        ("skills", "Compétences", ["Excel avancé", "Sage 100"]),
        ("other", "Langues", ["Anglais"]),
        ("experience", "Expériences", ["Assistante de gestion, Ateliers Morel\t2019 – 2024",
                                       "• Suivi des factures fournisseurs et relances",
                                       "Secrétaire comptable, Garage du Pont\t2015 – 2019",
                                       "• Saisie des écritures et rapprochements"]),
        ("education", "Formation", ["BTS Comptabilité et gestion"])]


def test_une_rubrique_continue_a_la_page_suivante():
    """commentaire : « a page may start in the middle of a section »."""
    droite = [titre(40, 50, "Expérience"), titre(420, 50, "Contact"),
              texte(40, 70, "Assistante de gestion, Ateliers Morel"), texte(420, 70, "+33 6 12 34 56 78"),
              texte(40, 85, "Suivi des factures fournisseurs et relances"), titre(420, 100, "Langues"),
              texte(40, 100, "Préparation de la paie"), texte(420, 120, "Anglais"),
              texte(40, 135, "Accueil téléphonique"), texte(40, 150, "Classement du courrier")]
    suite = [texte(40, 50, "Vendeuse, Boulangerie Martin"), titre(40, 80, "Formation"), texte(40, 100, "BTS")]
    lues = rubriques(read_resume(pdf(droite, suite), "FR"))
    assert ("other", "Langues", ["Anglais"]) in lues
    assert lues[-2][:2] == ("experience", "Expérience") and lues[-2][2][-1] == "Vendeuse, Boulangerie Martin"
    assert lues[-1] == ("education", "Formation", ["BTS"])


def test_un_titre_centre_n_ouvre_pas_de_colonne():
    """docstring : « a heading that is merely centred opens none » — et les dates de droite restent à leur poste."""
    page = [titre(230, 50, "EXPÉRIENCE"), texte(40, 70, "Assistante de gestion, Ateliers Morel, Nantes et environs, à plein temps"),
            texte(480, 70, "2019 – 2024"), texte(40, 85, "Suivi des factures de quarante fournisseurs, relances et préparation de la paie"),
            titre(262, 110, "LANGUES"), texte(40, 130, "Anglais")]
    assert rubriques(read_resume(pdf(page), "FR"))[1:] == [
        ("experience", "EXPÉRIENCE", ["Assistante de gestion, Ateliers Morel, Nantes et environs, à plein temps\t2019 – 2024",
                                      "Suivi des factures de quarante fournisseurs, relances et préparation de la paie"]),
        ("other", "LANGUES", ["Anglais"])]


def test_des_titres_cote_a_cote_sont_dits_melanges():
    """docstring : « one section of kind `mixed`, a tab between the columns » — et `not_found` le signale."""
    page = SIMPLE[:-2] + [titre(40, 215, "Langues"), titre(220, 215, "Compétences"),
                          texte(40, 235, "Anglais"), texte(220, 235, "Excel")]
    cv = read_resume(pdf(page), "FR")
    assert rubriques(cv)[-1] == ("mixed", "Langues\tCompétences", ["Anglais\tExcel"])
    assert cv["not_found"] == ["skills"]


def test_un_titre_maison_se_reconnait_a_son_style():
    """
    docstring : « "Mes engagements" closes the skills section instead of being
    filed in it […] Printed like the body, it is not seen, and its lines stay
    in the section above ».
    """
    suite = [texte(40, 280, "Trésorière d’une chorale de quartier")]
    vu = rubriques(read_resume(pdf(SIMPLE + [titre(40, 260, "Mes engagements")] + suite), "FR"))
    assert vu[-2:] == [("skills", "Compétences", ["Excel, Sage 100"]),
                       ("other", "Mes engagements", ["Trésorière d’une chorale de quartier"])]
    pas_vu = rubriques(read_resume(pdf(SIMPLE + [texte(40, 260, "Mes engagements")] + suite), "FR"))
    assert pas_vu[-1] == ("skills", "Compétences",
                          ["Excel, Sage 100", "Mes engagements", "Trésorière d’une chorale de quartier"])


def test_des_postes_imprimes_comme_les_titres_ouvrent_chacun_une_rubrique():
    """docstring : « Job titles printed like the headings each open a section of their own »."""
    page = [titre(40, 50, "Expérience"), titre(40, 70, "Assistante de gestion"), texte(40, 85, "Ateliers Morel"),
            titre(40, 110, "Formation"), texte(40, 130, "BTS")]
    assert rubriques(read_resume(pdf(page), "FR"))[1:3] == [
        ("experience", "Expérience", []), ("other", "Assistante de gestion", ["Ateliers Morel"])]


@pytest.mark.parametrize("ecrit, attendu", [
    ("E X P É R I E N C E", "experience"), ("Expériences :", "experience"), ("Expérience professionnelle (12 ans)", "experience"),
    ("Stages", "experience"), ("Work history", "experience"), ("Diplômes et formations", "education"),
    ("Parcours scolaire", "education"), ("Education & Training", "education"), ("Soft skills", "skills"),
    ("Compétences et outils", "skills"), ("Centres d’intérêt", "other"), ("Langues & loisirs", "other"),
    ("Expérience en gestion de la paie", None), ("Compétences : PHP, SQL", None), ("Mes engagements", None)])
def test_un_titre_se_reconnait_a_ses_mots_entiers(ecrit, attendu):
    """commentaire : « Whole headings, once reduced to their letters » — une phrase qui commence pareil n'en est pas un."""
    lues = rubriques(read_resume(pdf([texte(40, 50, ecrit), texte(40, 70, "suite")]), "FR"))
    assert lues[-1][0] == (attendu or "header")


def test_un_numero_sans_indicatif_dit_la_region_supposee():
    """docstring : « 01 97 is a valid start in France and in Benin »."""
    page = pdf([texte(40, 50, "Tél : 01 97 00 12 34")])
    assert [(c["value"], c["assumed_region"]) for region in ("FR", "BJ") for c in read_resume(page, region)["contacts"]] == [
        ("+33197001234", "FR"), ("+2290197001234", "BJ")]
    for ecrit in ("+33 (0)6 12 34 56 78", "0033 6 12 34 56 78", "(+33) 6 12 34 56 78"):
        [contact] = read_resume(pdf([texte(40, 50, ecrit)]), "FR")["contacts"]
        assert (contact["value"], contact["assumed_region"]) == ("+33612345678", None)


def test_un_contact_dit_sa_rubrique():
    """docstring : « an address found under "Références" belongs to somebody else »."""
    page = SIMPLE + [titre(40, 260, "Références"), texte(40, 280, "Mme Exemple, r.exemple@example.net")]
    assert [(c["value"], c["section"]) for c in read_resume(pdf(page), "FR")["contacts"] if c["kind"] == "email"] == [
        ("clemence.vasseur@example.com", "header"), ("r.exemple@example.net", "Références")]


def test_ce_qui_ressemble_a_un_contact_et_ne_se_lit_pas_est_signale():
    """docstring : « A line with an @ or eight digits that gave no contact goes to `to_check` »."""
    page = [texte(40, 50, "clemence.vasseur@"), texte(40, 65, "messagerie.example.com"), texte(40, 80, "06 12 34 56 78"),
            texte(40, 95, "01/09/2019 – 30/06/2022"), texte(40, 110, "Promotion de 1234567 lecteurs")]
    cv = read_resume(pdf(page), "BJ")
    assert (cv["contacts"], cv["to_check"]) == ([], ["clemence.vasseur@", "06 12 34 56 78"])
    assert read_resume(pdf(page), "FR")["to_check"] == ["clemence.vasseur@"]


def test_rien_trouve_n_est_pas_pas_regarde():
    """docstring : « `not_found` lists the kinds that no heading announced » ; « A scanned page has no text, and `reason` says so »."""
    sans_titre = read_resume(pdf([texte(40, 50, "Assistante de gestion")]), "FR")
    assert (sans_titre["reason"], sans_titre["not_found"]) == (None, ["experience", "education", "skills"])
    scan = read_resume(pdf([]), "FR")
    assert (scan["reason"], scan["contacts"], scan["to_check"]) == ("no text in this file", [], [])
    assert scan["not_found"] == ["experience", "education", "skills"]


def test_un_lien_derriere_un_mot_n_est_pas_rendu():
    """docstring : « A link hidden behind a word or an icon is not returned »."""
    cv = read_resume(pdf([texte(40, 140, "Mon profil")], lien="mailto:cache@example.com"), "FR")
    assert cv["contacts"] == [] and "cache@example.com" not in str(cv)


def test_rien_n_est_note_ni_classe():
    """docstring : « neither scores, ranks nor sorts anybody » : la sortie n'a pas de place pour un avis."""
    cv = read_resume(pdf(SIMPLE), "FR")
    assert set(cv) == {"contacts", "sections", "to_check", "reason", "not_found"}
    assert {cle for s in cv["sections"] for cle in s} == {"kind", "title", "lines"}
    assert cv == read_resume(pdf(SIMPLE), "FR")  # deterministic


# ---------------------------------------------------------------------------
# Production
# ---------------------------------------------------------------------------


@pytest.mark.parametrize("octets", [b"", b"Clemence Vasseur", b"PK un fichier Word"])
def test_production_un_fichier_qui_n_est_pas_un_pdf_leve(octets):
    """docstring : « It reads PDF only, and raises on anything else »."""
    with pytest.raises(Exception):
        read_resume(octets, "FR")


def test_production_un_dossier_de_cent_pages():
    debut = time.monotonic()
    cv = read_resume(pdf(*[SIMPLE] * 100), "FR")
    assert len(cv["contacts"]) == 200 and len(cv["sections"]) == 301
    assert time.monotonic() - debut < 60


def test_production_une_ligne_hostile_ne_fait_pas_exploser_les_motifs():
    debut = time.monotonic()
    for ligne in ("a" * 100_000 + "@", "a@" + "a." * 50_000, "1 " * 50_000 + "x", "a@a" * 30_000):
        EMAIL.findall(ligne)
        DIGITS.match(ligne)
    assert time.monotonic() - debut < 20


def test_production_accents_et_espaces_insecables():
    """Un titre avec insécable se lit comme les autres ; les lettres accentuées restent composées."""
    cv = read_resume(pdf([texte(40, 50, "Compétences\xa0:"), texte(40, 70, "Français\xa0– niveau C2")]), "FR")
    assert cv["sections"][1]["kind"] == "skills"
    [ligne] = cv["sections"][1]["lines"]
    assert ligne == unicodedata.normalize("NFC", ligne) and ligne.startswith("Français")


def test_production_les_seuils_de_mise_en_page():
    """Une entrée de chaque côté de `GAP` et de `NEW_COLUMN`."""
    assert (GAP, MARGIN, NEW_COLUMN) == (12, 5, 60)
    # « Excel » en corps 10 finit un peu avant x = 64.
    colle, separe = ([titre(40, 50, "Compétences"), texte(40, 70, "Excel"), texte(x, 70, "Sage")] for x in (73, 78))
    assert rubriques(read_resume(pdf(colle), "FR"))[1][2] == ["Excel Sage"]
    assert rubriques(read_resume(pdf(separe), "FR"))[1][2] == ["Excel\tSage"]
    for x, attendu in ((99, ["Bac", "Paie"]), (110, ["Paie"])):
        page = [titre(40, 50, "Langues"), titre(x, 70, "Compétences"), texte(40, 90, "Bac"), texte(x, 110, "Paie")]
        assert ("skills", "Compétences", attendu) in rubriques(read_resume(pdf(page), "FR"))
