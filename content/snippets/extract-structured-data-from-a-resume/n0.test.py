import time
import unicodedata

import pytest

from n0 import DATES, EMAIL, GAP, MARGIN, NEW_COLUMN, read_resume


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


def test_des_titres_centres_sur_des_lignes_courtes_n_ouvrent_pas_de_colonne():
    """commentaire : « Text must begin there too, or the heading is only centred »."""
    page = [titre(230, 50, "Expérience"), texte(40, 70, "Comptable"), texte(480, 70, "2019 – 2024"), titre(235, 100, "Formation"), texte(40, 120, "Licence"),
            titre(240, 150, "Langues"), texte(40, 170, "Français")]
    assert rubriques(read_resume(pdf(page), "FR"))[1:] == [
        ("experience", "Expérience", ["Comptable\t2019 – 2024"]), ("education", "Formation", ["Licence"]), ("other", "Langues", ["Français"])]


def test_limite_des_titres_centres_dans_deux_colonnes_les_melangent():
    """docstring : « Headings centred inside each of two columns hide the columns ». Témoin : les mêmes, alignés sur leur texte."""
    def lues(gauche, droite):
        page = [titre(gauche, 50, "Expérience"), *(texte(40, 70 + 15 * i, t) for i, t in enumerate(("Comptable, Ateliers Morel", "Suivi des factures", "Paie"))),
                titre(droite, 50, "Langues"), *(texte(400, 70 + 15 * i, t) for i, t in enumerate(("Français", "Anglais")))]
        return rubriques(read_resume(pdf(page), "FR"))[1:]
    assert lues(40, 400) == [("other", "Langues", ["Français", "Anglais"]), ("experience", "Expérience", ["Comptable, Ateliers Morel", "Suivi des factures", "Paie"])]
    assert lues(130, 460) == [("mixed", "Expérience\tLangues", ["Comptable, Ateliers Morel\tFrançais", "Suivi des factures\tAnglais", "Paie"])]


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
            texte(40, 95, "Suivi des factures"), titre(40, 110, "Formation"), texte(40, 130, "BTS")]
    assert rubriques(read_resume(pdf(page), "FR"))[1:3] == [
        ("experience", "Expérience", []), ("other", "Assistante de gestion", ["Ateliers Morel", "Suivi des factures"])]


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


def pile(*lignes, corps=10, gras=False) -> list:
    """Une ligne sous l'autre, toutes du même style sauf celles qui portent le leur."""
    return [(40, 50 + 15 * i, *(ligne if isinstance(ligne, tuple) else (corps, gras, ligne))) for i, ligne in enumerate(lignes)]


PERIODES = [f"{debut} – {debut + duree}" for debut in range(2008, 2026) for duree in range(1, 7) if debut + duree <= 2026]


@pytest.mark.parametrize("region", ["TN", "DZ", "MR", "LU", "ML", "NE", "FR", "BJ"])
def test_une_periode_n_est_jamais_un_numero(region):
    """docstring : « 2019 – 2022 is never a phone number, even where one could be written that way »."""
    assert len(PERIODES) == 93
    ecrites = ["2019-2022", "2019 2022", "2019/2020", "09/2019 – 06/2022", "09 2019 – 06 2022", "01/09/2019 – 30/06/2022",
               "01.09.2019 – 30.06.2022", "2019-09-01 – 2022-06-30", "2019–20", "2019 - 2021 - 2023", "2019, 2020, 2021",
               "Bac +2 2019 – 2022", "Bac +3, 2016 – 2019", "BTS 2015", "Depuis 09/2021", "Né le 12 03 1995", "Né le 12/03/1995"]
    cv = read_resume(pdf(pile(*PERIODES[:50]), pile(*PERIODES[50:]), pile(*ecrites)), region)
    assert (cv["contacts"], cv["to_check"]) == ([], [])
    poste = [titre(40, 50, "Expérience"), texte(40, 70, "Comptable, Ateliers Morel"), texte(480, 70, "2019 – 2022")]
    assert read_resume(pdf(poste), region)["contacts"] == []


@pytest.mark.parametrize("region, ecrit, attendu", [
    ("TN", "20 192 022", "+21620192022"), ("TN", "20192022", "+21620192022"), ("US", "(212) 555-2019", "+12125552019"),
    ("GB", "020 7946 2019", "+442079462019"), ("DE", "+49 30 2019 4455", "+493020194455"), ("MX", "55 2019 4455", "+525520194455"),
    ("FR", "06 12 34 56 78 (2019 – 2022)", "+33612345678"), ("BJ", "Né en 1995 – 01 97 00 12 34", "+2290197001234")])
def test_un_vrai_numero_reste_lu_pres_d_une_annee(region, ecrit, attendu):
    """Témoin du test précédent : un numéro qui contient une année, ou qui en suit une."""
    assert [c["value"] for c in read_resume(pdf([texte(40, 50, ecrit)]), region)["contacts"]] == [attendu]


def test_limite_un_autre_nombre_a_la_forme_d_un_numero():
    """docstring : « "ISO 9001 2015" is, in Tunisia » ; « "12 000 000" is a number in Austria for the second only »."""
    def numeros(ecrit, region):
        return [c["value"] for c in read_resume(pdf([texte(40, 50, ecrit)]), region)["contacts"]]
    assert numeros("ISO 9001 2015", "TN") == ["+21690012015"] and numeros("ISO 9001 2015", "FR") == []
    assert numeros("12 000 000", "AT") == []


@pytest.mark.parametrize("region, ligne, attendus", [
    ("BJ", "Né le 12/03/1995 à Cotonou – Tél. : 97 00 12 34", []), ("BJ", "Né en 1995 – Tél. 97 00 12 34", []),
    ("CI", "Né le 12/03/1995 – Tél. : 07 12 34 56", []), ("BJ", "Tél. : 97 00 12 34", []), ("BJ", "97/00/12/34", []),
    ("BJ", "Tél. 01 97 00 12 34 / 97 00 12 34", ["+2290197001234"]), ("BJ", "kossi@example.com – 97 00 12 34", ["kossi@example.com"])])
def test_un_numero_non_lu_est_signale_quoi_que_porte_la_ligne(region, ligne, attendus):
    """docstring : « eight digits in a row […] left on it once its dates and its contacts are taken out »."""
    cv = read_resume(pdf([texte(40, 50, ligne)]), region)
    assert ([c["value"] for c in cv["contacts"]], cv["to_check"]) == (attendus, [ligne])


def test_un_cv_aux_titres_en_capitales():
    """Une ligne sans lettre n'est pas « en capitales » : ni le téléphone ni les dates ne sont des titres."""
    cv = read_resume(pdf(pile(
        "Kossi Exemple", "06 12 34 56 78", "kossi@example.com", "EXPÉRIENCE", "2019 – 2024", "Comptable, Ateliers Morel",
        "2016 – 2019", "Caissier, Garage du Pont", "FORMATION", "2016", "Licence de gestion", "COMPÉTENCES", "Excel, Sage 100",
        "LANGUES", "Français, anglais")), "FR")
    assert [c["value"] for c in cv["contacts"]] == ["+33612345678", "kossi@example.com"]
    assert rubriques(cv)[1:] == [
        ("experience", "EXPÉRIENCE", ["2019 – 2024", "Comptable, Ateliers Morel", "2016 – 2019", "Caissier, Garage du Pont"]),
        ("education", "FORMATION", ["2016", "Licence de gestion"]), ("skills", "COMPÉTENCES", ["Excel, Sage 100"]),
        ("other", "LANGUES", ["Français, anglais"])]


def test_des_dates_en_gras_comme_les_titres_n_en_sont_pas():
    gras = [(10, True, t) for t in ("Expérience", "2019 – 2024", "Formation", "2016", "Compétences")]
    cv = read_resume(pdf(pile("Kossi Exemple", gras[0], gras[1], "Comptable, Ateliers Morel", "Suivi des factures",
                              gras[2], gras[3], "Licence de gestion", gras[4], "Excel")), "FR")
    assert rubriques(cv)[1:] == [
        ("experience", "Expérience", ["2019 – 2024", "Comptable, Ateliers Morel", "Suivi des factures"]),
        ("education", "Formation", ["2016", "Licence de gestion"]), ("skills", "Compétences", ["Excel"])]


def test_un_cv_court_d_une_seule_police():
    """docstring : « a font, a size and a case that most lines do not have » : ici, seuls les mots comptent."""
    cv = read_resume(pdf(pile(
        "Kossi Exemple", "06 12 34 56 78", "Expérience", "Comptable, Ateliers Morel, 2019 – 2024",
        "Caissier, Garage du Pont, 2016 – 2019", "Formation", "Licence de gestion, 2016", "Compétences", "Excel, Sage 100",
        "Langues", "Français, anglais")), "FR")
    assert [c["value"] for c in cv["contacts"]] == ["+33612345678"]
    assert rubriques(cv) == [
        ("header", "header", ["Kossi Exemple", "06 12 34 56 78"]),
        ("experience", "Expérience", ["Comptable, Ateliers Morel, 2019 – 2024", "Caissier, Garage du Pont, 2016 – 2019"]),
        ("education", "Formation", ["Licence de gestion, 2016"]), ("skills", "Compétences", ["Excel, Sage 100"]),
        ("other", "Langues", ["Français, anglais"])]


def test_un_mot_d_une_liste_n_ouvre_pas_de_rubrique():
    """docstring : « "Formation" in a list of skills stays there » ; sans allure propre, « only the words tell »."""
    t = lambda mot: (14, True, mot)
    puces = ["• Recrutement", "• Formation", "• Paie", "• Droit du travail"]
    cv = read_resume(pdf(pile(t("Expérience"), "Assistant RH", t("Compétences"), *puces, t("Langues"), "Français")), "FR")
    assert ("skills", "Compétences", puces) in rubriques(cv) and cv["not_found"] == ["education"]
    anglais = ["Recruitment", "Projects", "Payroll", "Excel"]
    cv = read_resume(pdf(pile(t("Work experience"), "HR assistant", t("Skills"), *anglais, t("Languages"), "French")), "GB")
    assert ("skills", "Skills", anglais) in rubriques(cv)
    # Une seule police : la puce suffit encore, le mot nu ne suffit plus.
    cv = read_resume(pdf(pile("Kossi Exemple", "Expérience", "Assistant RH", "Compétences", *puces, "Langues", "Français")), "FR")
    assert ("skills", "Compétences", puces) in rubriques(cv)
    cv = read_resume(pdf(pile("Kossi Exemple", "Expérience", "Assistant RH", "Compétences", "Recrutement", "Formation", "Paie")), "FR")
    assert rubriques(cv)[-2:] == [("skills", "Compétences", ["Recrutement"]), ("education", "Formation", ["Paie"])]


def barre(postes, gauche=10, droite=11, mots=("CONTACT", "LANGUES", "COMPÉTENCES", "EXPÉRIENCE", "FORMATION")) -> list:
    """Une barre latérale sur toute la hauteur, et des employeurs imprimés comme les titres de droite."""
    page = [(40, 50, gauche, True, mots[0]), texte(40, 65, "06 12 34 56 78"), texte(40, 80, "kossi@example.com"),
            (40, 110, gauche, True, mots[1]), texte(40, 125, "Français"), texte(40, 140, "Anglais"),
            (40, 170, gauche, True, mots[2]), texte(40, 185, "Excel"), texte(40, 200, "Sage 100"), (220, 50, droite, True, mots[3])]
    for i, poste in enumerate(postes):
        page += [(220, 70 + 35 * i, droite, True, poste), texte(220, 85 + 35 * i, f"Comptable, {2019 - 3 * i} – {2022 - 3 * i}")]
    bas = 80 + 35 * len(postes)
    return page + [(220, bas, droite, True, mots[4]), texte(220, bas + 15, "Licence de gestion, 2016")]


EMPLOYEURS = ["ATELIERS MOREL", "GARAGE DU PONT", "HARBOUR FOODS", "HÔTEL DU LAC", "TRANSPORTS EXEMPLE", "LIBRAIRIE DU PORT"]


@pytest.mark.parametrize("mots", [("CONTACT", "LANGUES", "COMPÉTENCES", "EXPÉRIENCE", "FORMATION"),
                                  ("Contact", "Languages", "Skills", "Work experience", "Education")])
@pytest.mark.parametrize("gauche, droite", [(10, 11), (10, 10), (12, 11), (14, 11)])
@pytest.mark.parametrize("combien", range(2, 7))
def test_une_barre_laterale_tient_quel_que_soit_le_nombre_d_employeurs(combien, gauche, droite, mots):
    """
    breaking_point : « une barre latérale sur toute la hauteur est bien séparée »,
    même quand plus d'employeurs que de titres portent l'allure des titres de droite.
    """
    postes = [nom if mots[0].isupper() else nom.title() for nom in EMPLOYEURS[:combien]]
    cv = read_resume(pdf(barre(postes, gauche, droite, mots)), "FR")
    lues = rubriques(cv)
    assert lues[1:4] == [("other", mots[0], ["06 12 34 56 78", "kossi@example.com"]), ("other", mots[1], ["Français", "Anglais"]),
                         ("skills", mots[2], ["Excel", "Sage 100"])]
    assert lues[-1] == ("education", mots[4], ["Licence de gestion, 2016"])
    # Une rubrique par employeur, quel qu'en soit le nombre.
    assert lues[4:-1] == [("experience", mots[3], []), *(("other", poste, [f"Comptable, {2019 - 3 * i} – {2022 - 3 * i}"]) for i, poste in enumerate(postes))]
    assert cv["not_found"] == []


def test_des_titres_de_deux_corps_dans_une_seule_colonne():
    """docstring : « a known word keeps its section » quand plus de postes que de titres ont son allure."""
    def cv(postes, langues=10):
        gros = lambda mot: (12, True, mot)
        lignes = [t for poste in postes for t in (gros(poste), "Suivi des factures fournisseurs")]
        return rubriques(read_resume(pdf(pile("Kossi Exemple", gros("Expérience"), *lignes, gros("Formation"), "Licence de gestion, 2016",
                                              gros("Compétences"), "Excel, Sage 100", (langues, True, "Langues"), "Français, anglais")), "FR"))
    fin = [("education", "Formation", ["Licence de gestion, 2016"]), ("skills", "Compétences", ["Excel, Sage 100"]),
           ("other", "Langues", ["Français, anglais"])]
    for combien, langues in ((3, 10), (4, 10), (6, 10), (4, 12)):
        postes = ["Comptable", "Caissier", "Vendeur", "Magasinier", "Serveur", "Livreur"][:combien]
        lues = cv(postes, langues)
        assert lues[0] == ("header", "header", ["Kossi Exemple"]) and lues[1][:2] == ("experience", "Expérience") and lues[-3:] == fin


def test_un_mot_d_une_barre_laterale_au_texte_plus_petit_reste_dans_sa_liste():
    """docstring : le titre au-dessus, plus gros, l'emporte sur un mot connu d'une liste."""
    petit = [(40, y, 9, False, t) for y, t in ((70, "Recrutement"), (85, "Formation"), (100, "Paie"), (115, "Excel"))]
    page = [titre(40, 50, "Compétences"), *petit, titre(220, 50, "Expérience"),
            *(texte(220, 70 + 15 * i, f"Suivi des dossiers de paie, tâche {i}") for i in range(8))]
    assert ("skills", "Compétences", ["Recrutement", "Formation", "Paie", "Excel"]) in rubriques(read_resume(pdf(page), "FR"))


def test_un_titre_maison_apres_six_employeurs_imprimes_comme_les_titres():
    """docstring : « opens a section of its own, however many there are » ; témoin : « Projets », seul, sans titre plus grand plus bas."""
    suite = [(220, 340, 11, True, "MES ENGAGEMENTS"), texte(220, 355, "Trésorière d’une chorale de quartier")]
    assert rubriques(read_resume(pdf(barre(EMPLOYEURS) + suite), "FR"))[-1] == ("other", "MES ENGAGEMENTS", ["Trésorière d’une chorale de quartier"])
    page = pile((14, True, "Expérience"), "Comptable, Ateliers Morel", "Suivi des factures", (10, True, "Projets"), "Nouveau logiciel de paie")
    assert rubriques(read_resume(pdf(page), "FR"))[1:] == [
        ("experience", "Expérience", ["Comptable, Ateliers Morel", "Suivi des factures"]), ("other", "Projets", ["Nouveau logiciel de paie"])]


def test_un_sigle_en_capitales_dans_un_cv_aux_titres_en_capitales():
    """docstring : « nor "SAP" when only capitals set the headings apart; "POWER BI", longer than five characters, does »."""
    def fin(*lignes):
        page = pile("Kossi Exemple", "EXPÉRIENCE", "Comptable, Ateliers Morel", "Suivi des factures", "Préparation de la paie",
                    "FORMATION", "Licence de gestion", "COMPÉTENCES", "Excel", *lignes)
        return [r[1:] for r in rubriques(read_resume(pdf(page), "FR"))[3:]]
    assert fin("SAP", "Sage 100", "• POWER BI") == [("COMPÉTENCES", ["Excel", "SAP", "Sage 100", "• POWER BI"])]
    assert fin("POWER BI", "Sage 100") == [("COMPÉTENCES", ["Excel"]), ("POWER BI", ["Sage 100"])]


def test_limite_un_titre_isole_a_l_allure_des_postes_est_manque():
    """docstring : « A heading in the look of the job titles, under a larger one […] is missed »."""
    postes = [t for poste in EMPLOYEURS[:3] for t in ((11, True, poste), "Suivi des factures fournisseurs", "Préparation de la paie")]
    page = pile((12, True, "EXPÉRIENCE"), *postes, (12, True, "COMPÉTENCES"), "Excel", (11, True, "LOISIRS"), "Chorale")
    assert rubriques(read_resume(pdf(page), "FR"))[-1] == ("skills", "COMPÉTENCES", ["Excel", "LOISIRS", "Chorale"])


def test_limite_sans_allure_qui_se_detache_seuls_les_mots_comptent():
    """docstring : « where job titles hold more than its text does […] "Mes engagements" is filed in the section above »."""
    gras = lambda mot: (12, True, mot)
    page = pile(gras("Expérience"), *[t for poste in EMPLOYEURS for t in (gras(poste.capitalize()), "Comptable")],
                gras("Compétences"), "Excel", gras("Mes engagements"), "Chorale")
    lues = rubriques(read_resume(pdf(page), "FR"))
    assert [r[1] for r in lues] == ["header", "Expérience", "Compétences"] and lues[-1][2] == ["Excel", "Mes engagements", "Chorale"]


def poste(y, intitule, dates, gras=True) -> list:
    return [(40, y, 10, gras, intitule), texte(480, y, dates), texte(40, y + 15, "Suivi des clients de l’agence"), texte(40, y + 30, "Tenue du planning de l’équipe")]


INTITULES = [("Développeuse web", "2021 – 2024"), ("Intégratrice", "2018 – 2021"), ("Technicienne support", "2016 – 2018")]


def etiquettes(mots, titres=("Expérience professionnelle", "Formation"), gras=True, ordre=1) -> list:
    """Trois postes sous un titre en corps 14, et sous chacun, s'il y en a une, une étiquette en gras au corps du texte."""
    page, y, autre = [], 50, [(titres[1], "Licence d’informatique, 2016")]
    for mot, ligne in (autre if ordre < 0 else []):
        page += [titre(40, y, mot), texte(40, y + 20, ligne)]
        y += 50
    page += [titre(40, y, titres[0])]
    for (intitule, dates), mot in zip(INTITULES, mots):
        page += poste(y + 20, intitule, dates, gras) + ([(40, y + 65, 10, True, mot), texte(40, y + 80, "PHP, JavaScript")] if mot else [])
        y += 80
    for mot, ligne in (autre if ordre > 0 else []):
        page += [titre(40, y + 30, mot), texte(40, y + 50, ligne)]
    return page


@pytest.mark.parametrize("gras", [True, False])
@pytest.mark.parametrize("ordre", [1, -1])
@pytest.mark.parametrize("mots, titres", [
    (("Compétences :", "Compétences :", None), ("Expérience professionnelle", "Formation")),
    (("Projets :", "Projets :", "Projets :"), ("Expérience professionnelle", "Formation")),
    (("Projets :", "Compétences :", None), ("Expérience professionnelle", "Formation")),
    (("Projets :", None, None), ("EXPÉRIENCE", "FORMATION")),
    (("Compétences", "Compétences", None), ("Expérience", "Formation")),
    (("Formation :", "Langues :", "Projets :"), ("Expérience", "Diplômes")),
    (("Skills:", "Skills:", None), ("Work experience", "Education")),
    (("Projects:", "Skills:", None), ("Work experience", "Education"))])
def test_une_etiquette_en_gras_sous_un_poste_reste_dans_l_experience(mots, titres, ordre, gras):
    """docstring : « A job title in bold stays in the experience, and so does a label […] under a job »."""
    cv = read_resume(pdf(etiquettes(mots, titres, gras, ordre)), "FR")
    attendu = [t for (intitule, dates), mot in zip(INTITULES, mots) for t in
               (f"{intitule}\t{dates}", "Suivi des clients de l’agence", "Tenue du planning de l’équipe", *((mot, "PHP, JavaScript") if mot else ()))]
    lues = [("experience", titres[0], attendu), ("education", titres[1], ["Licence d’informatique, 2016"])]
    assert rubriques(cv)[1:] == lues[::ordre]


def test_limite_une_etiquette_prise_pour_un_titre_emporte_les_postes_suivants():
    """docstring : « The jobs that follow then leave `experience` for the kind the label names, and nothing warns of it »."""
    def genres(cv):
        return {ligne.split("\t")[0]: s["kind"] for s in cv["sections"] for ligne in s["lines"] if ligne.split("\t")[0] in dict(INTITULES)}
    # Sans deux-points, une seule fois, sans titre plus grand plus bas. Témoin : la même avec deux-points.
    for mot, genre in (("Compétences", "skills"), ("Projets", "other"), ("Compétences :", "experience")):
        cv = read_resume(pdf(etiquettes((mot, None, None), gras=False, ordre=-1)), "FR")
        assert genres(cv) == {"Développeuse web": "experience", "Intégratrice": genre, "Technicienne support": genre}
        assert cv["to_check"] == [] and cv["not_found"] == ([] if genre == "skills" else ["skills"])
    # Imprimée comme les titres, gras corps 10. Témoin : deux fois, avec un deux-points que les titres n'ont pas.
    for mots, genre in ((("Compétences :", None, None), "skills"), (("Compétences :", "Compétences :", None), "experience")):
        page = [(x, y, 10, gras, t) for x, y, _, gras, t in etiquettes(mots, gras=False)]
        assert genres(read_resume(pdf(page), "FR")) == {"Développeuse web": "experience", "Intégratrice": genre, "Technicienne support": genre}


def test_une_date_un_peu_plus_haute_que_son_poste_ne_suit_pas_la_barre():
    """La ligne de la barre, la date et le poste s'enchaînent à moins de trois points : la date reste au poste."""
    page = [titre(40, 50, "Compétences"), texte(40, 68, "Excel"), texte(40, 95, "Sage 100"), titre(220, 50, "Expérience"),
            texte(480, 70, "2019 – 2022"), texte(220, 72.5, "Comptable, Ateliers Morel"), texte(220, 90, "Suivi des factures fournisseurs")]
    assert rubriques(read_resume(pdf(page), "FR"))[1:] == [
        ("skills", "Compétences", ["Excel", "Sage 100"]),
        ("experience", "Expérience", ["Comptable, Ateliers Morel\t2019 – 2022", "Suivi des factures fournisseurs"])]


def test_limite_une_date_decalee_sort_sur_sa_ligne():
    """docstring : « A date set more than three points above or below its job comes out on a line of its own »."""
    for haut, attendu in ((68, ["Comptable\t2019 – 2022"]), (66, ["2019 – 2022", "Comptable"])):
        page = [titre(40, 50, "Expérience"), texte(40, 70, "Comptable"), texte(480, haut, "2019 – 2022")]
        assert rubriques(read_resume(pdf(page), "FR"))[1][2] == attendu


def test_limite_deux_mots_connus_dans_une_liste_d_un_corps_a_part():
    """docstring : « Two known words in a short list set in a size of its own open sections as well ». Témoin : un seul de ces mots reste dans sa liste."""
    def liste(*mots):
        page = [titre(40, 50, "Compétences"), *((40, 70 + 15 * i, 11, False, mot) for i, mot in enumerate(mots)), titre(220, 50, "Expérience"),
                *(texte(220, 70 + 15 * i, f"Suivi des dossiers de paie, tâche {i}") for i in range(8))]
        return [r[1:] for r in rubriques(read_resume(pdf(page), "FR"))[1:-1]]
    assert liste("Recrutement", "Formation", "Paie") == [("Compétences", ["Recrutement", "Formation", "Paie"])]
    assert liste("Recrutement", "Formation", "Projets", "Paie") == [
        ("Compétences", ["Recrutement"]), ("Formation", []), ("Projets", ["Paie"])]


def test_limite_un_vrai_titre_imprime_comme_le_texte_est_manque():
    """docstring : « a real heading printed like the text is missed, its lines left in the section above » ; `not_found` le dit."""
    cv = read_resume(pdf(SIMPLE[:-2] + [texte(40, 215, "Compétences"), texte(40, 235, "Excel, Sage 100")]), "FR")
    assert rubriques(cv)[-1] == ("education", "Formation", ["BTS Comptabilité et gestion\t2015", "Compétences", "Excel, Sage 100"])
    assert cv["not_found"] == ["skills"]


def test_un_contact_imprime_comme_un_titre_est_lu():
    """docstring : « Every contact names its section » — ici, celle que la ligne ouvre."""
    page = [titre(40, 40, "kossi@example.com"), *SIMPLE[2:]]
    assert [(c["value"], c["section"]) for c in read_resume(pdf(page), "FR")["contacts"]] == [("kossi@example.com", "kossi@example.com")]


def test_un_titre_en_marge_reste_sur_la_ligne_de_son_texte():
    """Un titre plus gros, posé un point plus bas que le texte à sa droite : une seule ligne."""
    page = [titre(40, 101, "Expérience"), texte(180, 100, "Comptable, Ateliers Morel"), texte(180, 115, "Suivi des factures"),
            titre(40, 141, "Formation"), texte(180, 140, "Licence de gestion"), titre(40, 171, "Langues"), texte(180, 170, "Français")]
    assert rubriques(read_resume(pdf(page), "FR"))[1:] == [
        ("experience", "Expérience", ["Comptable, Ateliers Morel", "Suivi des factures"]),
        ("education", "Formation", ["Licence de gestion"]), ("other", "Langues", ["Français"])]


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
    for ligne in ("a" * 100_000 + "@", "a@" + "a." * 50_000, "1 " * 50_000 + "x", "a@a" * 30_000, "2019 – " * 15_000):
        EMAIL.findall(ligne)
        DATES.sub("|", ligne)
    assert time.monotonic() - debut < 20


def test_production_accents_et_espaces_insecables():
    """Un titre avec insécable se lit comme les autres ; les lettres accentuées restent composées."""
    cv = read_resume(pdf([texte(40, 50, "Compétences\xa0:"), texte(40, 70, "Français\xa0– niveau C2")]), "FR")
    assert cv["sections"][1]["kind"] == "skills"
    [ligne] = cv["sections"][1]["lines"]
    assert ligne == unicodedata.normalize("NFC", ligne) and ligne.startswith("Français")


def test_production_fins_de_ligne_windows():
    """Un PDF dont les textes gardent leurs \\r\\n se lit comme les autres."""
    page = [titre(40, 50, "Expérience\r\n"), texte(40, 70, "Comptable\r\n"), texte(40, 85, "\r\n"),
            titre(40, 110, "Compétences\r"), texte(40, 130, "Excel\r\nSage"), texte(40, 145, "06 12 34 56 78\r\n")]
    cv = read_resume(pdf(page), "FR")
    assert rubriques(cv)[1:] == [("experience", "Expérience", ["Comptable"]), ("skills", "Compétences", ["Excel Sage", "06 12 34 56 78"])]
    assert [c["value"] for c in cv["contacts"]] == ["+33612345678"]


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
