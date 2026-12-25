"""
Le niveau N0 : ce qui a une forme ou ce que l'appelant connaît est remplacé, puis remis.
Toutes les personnes, adresses et numéros sont fictifs.
"""
import re
import time
from pathlib import Path

import pytest

from n0 import put_back, swap_out

SOURCE = (Path(__file__).parent / "n0.py").read_text(encoding="utf8")
RECORD = {"Claire Fontaine": "PERSON", "12 rue des Lilas, 69002 Lyon": "ADDRESS"}


def test_point_de_rupture_un_nom_que_vous_n_avez_pas_fourni_part_en_clair():
    """« ma fille Léa » part tel quel, sans un signal ; « Claire Fontaine », fournie, est remplacée."""
    text = "Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, Claire Fontaine"
    safe, vault = swap_out(text, RECORD)
    assert safe == "Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, [PERSON_1]"
    assert vault == {"[PERSON_1]": "Claire Fontaine"}
    english = "Hello, I am writing about my daughter Lea, whose parcel never came. Regards, Claire Fontaine"
    assert swap_out(english, RECORD)[0] == "Hello, I am writing about my daughter Lea, whose parcel never came. Regards, [PERSON_1]"


def test_point_de_rupture_ce_que_la_docstring_dit_ne_pas_voir():
    """« It does not see a name you did not pass or that is misspelled, a postal address, a date of birth, a user name… »"""
    text = "Née le 12 mars 1984, diabétique, au 3 rue du Port, pseudo cfontaine84, Mme Fontayne"
    assert swap_out(text, RECORD) == (text, {})


def test_l_aller_retour_est_exact():
    text = "Claire Fontaine, 06 12 34 56 78, claire@example.org, FR76 3000 6000 0112 3456 7890 189, 12 rue des Lilas 69002 Lyon."
    safe, vault = swap_out(text, RECORD)
    assert safe == "[PERSON_1], [PHONE_1], [EMAIL_1], [IBAN_1], [ADDRESS_1]."
    assert put_back(safe, vault) == {"text": text, "missing": [], "unknown": []}


def test_production_les_ecritures_ordinaires_sont_reconnues():
    for written, kind in {
        "06 12 34 56 78": "PHONE", "06.12.34.56.78": "PHONE", "0612345678": "PHONE", "+33 (0)6 12 34 56 78": "PHONE",
        "+32 470 12 34 56": "PHONE", "079 123 45 67": "PHONE", "07700 900123": "PHONE", "(415) 555-0123": "PHONE",
        "06 12 34 56 78".replace(" ", "\N{NO-BREAK SPACE}"): "PHONE",
        "06 12 34 56 78".replace(" ", "\N{ZERO WIDTH JOINER}"): "PHONE",
        "０６ １２ ３４ ５６ ７８": "PHONE", "fr7630006000011234567890189": "IBAN", "2 85 05 78 006 084 36": "NUMBER",
        "4111 1111 1111 1111": "NUMBER", "jean.du-pont+colis@exemple.fr": "EMAIL",
    }.items():
        text = f"voici {written} merci"
        safe, vault = swap_out(text)
        assert safe == f"voici [{kind}_1] merci", written
        assert put_back(safe, vault)["text"] == text


def test_une_date_suivie_d_une_heure_n_est_pas_un_telephone():
    for text in ("le 01/02/2026 14:30", "le 01.02.2026 14:30", "le 01-02-2026 à 9 h", "le 2026-02-01 14:30", "le 2026-02-01 14 h", "facture 2026-0417 de 12,50 euros"):
        assert swap_out(text) == (text, {})


def test_un_nom_connu_est_reconnu_sous_ses_ecritures_et_chacune_a_son_jeton():
    """« Every spelling gets its own token » ; chaque mot d'un nom de personne est cherché seul aussi."""
    text = "CLAIRE FONTAINE, claire  fontaine, Mme Fontaine, Fontaine Claire"
    safe, vault = swap_out(text, RECORD)
    assert safe == "[PERSON_1], [PERSON_2], Mme [PERSON_3], [PERSON_3] [PERSON_4]"
    assert put_back(safe, vault)["text"] == text
    # Sans accent dans la fiche client, avec accent (composé ou non) dans le texte.
    for written in ("Léa", "Le\N{COMBINING ACUTE ACCENT}a", "LÉA"):
        safe, vault = swap_out(f"ma fille {written}.", {"Lea": "PERSON"})
        assert safe == "ma fille [PERSON_1]." and put_back(safe, vault)["text"] == f"ma fille {written}."


def test_une_liste_de_prenoms_remplace_aussi_les_mots_ordinaires():
    """unavailable_reason de N1 : une liste de prénoms confond Pierre et pierre, et ne contient pas Ramel."""
    names = {"Pierre": "PERSON", "Rose": "PERSON"}
    assert swap_out("une pierre rose chez Ramel", names)[0] == "une [PERSON_1] [PERSON_2] chez Ramel"


def test_un_nom_court_fourni_est_remplace_partout():
    """« Each word of a person's name is also looked for on its own » : Li, Ng et Van compris."""
    for text, name, expected in [
        ("Bonjour, ici M. Li, merci de rappeler Mme Li.", "Wei Li", "Bonjour, ici M. [PERSON_1], merci de rappeler Mme [PERSON_1]."),
        ("Mme Ng a appelé. Jo Ng rappellera.", "Jo Ng", "Mme [PERSON_1] a appelé. [PERSON_2] rappellera."),
        ("Message de M. Van, à rappeler", "Thi Van", "Message de M. [PERSON_1], à rappeler"),
        ("merci de rappeler mme li", "Wei Li", "merci de rappeler mme [PERSON_1]"),
        ("MME VAN, Mr Li's order", "Li Van", "MME [PERSON_1], Mr [PERSON_2]'s order"),
        ("Mme Fontaine et Mme Petit", "Mme Fontaine", "[PERSON_1] et Mme Petit"),
    ]:
        safe, vault = swap_out(text, {name: "PERSON"})
        assert safe == expected and put_back(safe, vault)["text"] == text


def test_les_deux_limites_d_un_mot_cherche_seul():
    """« a single letter never is, and a word such as "Van" or "Le"… only with a capital »"""
    known = {"K. Benali": "PERSON", "Thi Van": "PERSON"}
    assert swap_out("K a appelé m. van ce matin", known) == ("K a appelé m. van ce matin", {})
    assert swap_out("K. Benali a appelé M. Van", known)[0] == "[PERSON_1] a appelé M. [PERSON_2]"


def test_deux_coordonnees_collees_ou_separees_d_un_signe_sont_remplacees():
    """« Two values that touch, or have only a "/" or a "-" between them, are both replaced, sometimes under one token. »"""
    for text, expected in [
        ("Claire Fontaine - 06 12 34 56 78 / 04 72 10 20 30", "Claire Fontaine - [PHONE_1] / [PHONE_2]"),
        ("Tél. 06 12 34 56 78 - 04 72 10 20 30", "Tél. [PHONE_1] - [PHONE_2]"),
        ("06.12.34.56.78 / 04.72.10.20.30", "[PHONE_1] / [PHONE_2]"),
        ("06 12 34 56 78 ou 04 72 10 20 30", "[PHONE_1] ou [PHONE_2]"),
        ("04 72 10 20 30", "[PHONE_1]"),
        ("06 12 34 56 78 06 98 76 54 32 07 11 22 33 44", "[PHONE_1] [PHONE_2] [PHONE_3]"),
        ("06-12-34-56-78–04-72-10-20-30", "[PHONE_1]–[PHONE_2]"),
        ("+33612345678+33472102030", "[PHONE_1][PHONE_2]"),
        ("06 12 34 56 78/79", "[PHONE_1]"),
        ("02/123 45 67 - 0470/12 34 56", "[PHONE_1]"),
        ("(415) 555-0123 / 1-415-555-0199", "[PHONE_1] / [PHONE_2]"),
        ("a.b@example.org-paul@example.org", "[EMAIL_1]"),
        ("a.b@example.org+o'brien@example.org/li@example.org", "[EMAIL_1]/[EMAIL_2]"),
        ("paul@example.org06 12 34 56 78", "[EMAIL_1]"),
        ("06 12 34 56 78paul@example.org", "[EMAIL_1]"),
        ("FR76 3000 6000 0112 3456 7890 189 06 12 34 56 78", "[IBAN_1]"),
        ("NL91 ABNA 0417 1643 00 MT84 MALT 0110 0001 2345 MTLC AST0 01S", "[IBAN_1] [IBAN_2]"),
        ("FR14 2004 1010 0505 0001 3M02 606/GB29 NWBK 6016 1331 9268 19", "[IBAN_1]/[IBAN_2]"),
        ("FR76-3000-6000-0112-3456-7890-189_DE89 3704 0044 0532 0130 00", "[IBAN_1]_[IBAN_2]"),
        ("1 85 05 78 006 084 / 36 - 06 12 34 56 78", "[NUMBER_1] - [PHONE_1]"),
        ("06 12 34 56 78 - 1 85 05 2A 006 084 36", "[PHONE_1]"),
        ("1 85 05 2A 006 084 36 2 90 11 2B 112 683 05", "[NUMBER_1]"),
        ("4111 1111 1111 1111/123-45-6789", "[NUMBER_1]"),
        ("Claire06 12 34 56 78", "Claire[PHONE_1]"),
    ]:
        safe, vault = swap_out(text)
        assert safe == expected and put_back(safe, vault)["text"] == text


def test_dates_montants_references_et_plages_ordinaires_restent_en_place():
    """« What reads as a date or a dated reference is left alone », deux fois de suite aussi."""
    for text in [
        "le 01/02/2026 06:30 / 02/02/2026 07:30",
        "du 01-02-2026 01-03-2026",
        "du 01/02/2026 - 03/02/2026",
        "du 01/02/2026-03/02/2026",
        "du 01/02 - 01/03/2026",
        "01/02/26 - 03/02/26",
        "03/2026 - 04/2026",
        "2026-02-01/2026-02-15",
        "semaine 04 01/02/2026",
        "exercice 2024/2025 - 2025/2026",
        "factures 2026-0417 / 2026-0418",
        "commandes 1204567 / 1204568",
        "12 500,00 € - 15 000,00 €",
        "10 000 - 20 000 €",
        "69002 Lyon / 75011 Paris",
        "lots 0012-0045",
        "de 08h30 à 12h00 / 14:00-18:00",
        "pages 120-135, 140-152",
        "réf. AB-2041/B, version 2.14.3 / 2.15.0",
    ]:
        assert swap_out(text) == (text, {})


def test_les_restes_en_clair_que_la_docstring_annonce():
    """« Part of the data also stays in clear in… » : chaque forme citée, et elle seule."""
    for text, expected in [
        ("06 12 34 56 78 ou 79", "[PHONE_1] ou 79"),
        ("claire/paul@example.org", "claire/[EMAIL_1]"),
        ("06\t12\t34\t56\t78", "06\t12\t34\t56\t78"),
        ("4111  1111  1111  1111", "4111  1111  1111  1111"),
        ("06,12,34,56,78", "06,12,34,56,78"),
        ("06 12 34\n56 78", "06 12 34\n56 78"),
        ("06 12 34\r\n56 78", "06 12 34\r\n56 78"),
        ("gb82west12345698765432", "gb82west[NUMBER_1]"),
        ("030 12 10 1985", "030 12 10 1985"),
        ("facture 2026-0417", "facture 2026-0417"),
    ]:
        assert swap_out(text)[0] == expected
    assert swap_out("Claire FontainePaul", RECORD)[0] == "[PERSON_1] FontainePaul"
    assert swap_out("712 rue des Lilas, 69002 Lyon", RECORD)[0] == "712 rue des Lilas, 69002 Lyon"


def test_deux_mille_paires_tirees_au_hasard_ne_laissent_rien_a_moitie():
    """Toutes les coordonnées reconnues, deux par deux, sous vingt séparateurs : il ne reste que le séparateur."""
    seed, shapes = 2026, [
        "0% ## ## ## ##", "0%.##.##.##.##", "0%########", "0%/##/##/##/##", "+33 % ## ## ## ##", "+33 (0)% ## ## ## ##", "0033%########",
        "+32 47# ## ## ##", "047#/## ## ##", "02/### ## ##", "079 ### ## ##", "020 #### ####", "+221 77 ### ## ##", "(4%#) ###-####", "4%#-###-####",
        "FR## #### #### #### #### #### ###", "FR############A########", "DE####################", "GB## WXYZ #### #### #### ##", "NL##ABCD##########",
        "MT## WXYZ #### #### ###W XYWX ##Z", "%# ## ## 57", "%#.##.##.57", "%# ### #57", "4## ## #57", "8### ##57", "1 8# 05 ## ### ### ##", "28#112B########", "2 9# 11 2A ### ### ##", "1 8# 05 ## ### ### / ##", "###-##-####",
        "4### #### #### ####", "5###############", "claire##@example.org", "o'brien.li@mail.example.org",
    ]
    separators = ["", " ", "/", " / ", "-", " - ", "–", " – ", "—", ".", ", ", ";", " | ", "_", "+", "&", " : ", " (", "\n", "\r\n"]

    def draw(size):
        nonlocal seed
        seed = (seed * 48271) % 2147483647
        return seed % size

    for _ in range(2000):
        one, two = (re.sub("[#%]", lambda m: str(draw(10) if m[0] == "#" else 1 + draw(9)), shapes[draw(len(shapes))]) for _ in range(2))
        separator = separators[draw(len(separators))]
        safe, vault = swap_out(f"voir {one}{separator}{two}, merci")
        rest = re.sub(r"\[[A-Z]+_\d\]", "", safe)
        assert rest.startswith("voir ") and rest.endswith(", merci") and not re.search(r"[^\W_]", rest[5:-7]), (one, separator, two, safe)
        assert put_back(safe, vault)["text"] == f"voir {one}{separator}{two}, merci"


def test_production_les_fins_de_ligne_windows_ne_changent_rien():
    text = "06 12 34 56 78 / 04 72 10 20 30\n12 rue des Lilas,\n69002 Lyon\nClaire Fontaine\nle 01/02/2026\n"
    for written in (text, text.replace("\n", "\r\n")):
        safe, vault = swap_out(written, RECORD)
        assert safe.replace("\r\n", "\n") == "[PHONE_1] / [PHONE_2]\n[ADDRESS_1]\n[PERSON_1]\nle 01/02/2026\n"
        assert put_back(safe, vault)["text"] == written


def test_un_telephone_de_huit_chiffres_groupes_est_remplace():
    """« It is seen when grouped as people write it there », et les écritures ambiguës avec leur remède."""
    for text, expected in [
        ("Bonjour, je suis à Lomé, rappelez-moi au 90 12 34 56. Merci", "Bonjour, je suis à Lomé, rappelez-moi au [PHONE_1]. Merci"),
        ("Tél. 76 12 34 56 (Bamako)", "Tél. [PHONE_1] (Bamako)"),
        ("Nom : Koffi. Note : 90 12 34 56, rappeler le soir", "Nom : Koffi. Note : [PHONE_1], rappeler le soir"),
        ("Notes: 20 12 34 56, call after 6pm", "Notes: [PHONE_1], call after 6pm"),
        ("Note : 90 12 34 56 est mon nouveau numéro", "Note : [PHONE_1] est mon nouveau numéro"),
        ("Tél : 70 12 34 56 / 78 65 43 21", "Tél : [PHONE_1] / [PHONE_2]"),
        ("Tunis : 20 123 456", "Tunis : [PHONE_1]"),
        ("My number is 20 12 34 56, I live in Copenhagen", "My number is [PHONE_1], I live in Copenhagen"),
        ("Call me on 8123 4567 tomorrow", "Call me on [PHONE_1] tomorrow"),
        ("+228 90 12 34 56", "[PHONE_1]"),
        ("Sénégal 77 123 45 67", "Sénégal [NUMBER_1]"),
        ("412 34 567, 34 10 1234, 90.12.34.56, 90-12-34-56", "[PHONE_1], [PHONE_2], [PHONE_3], [PHONE_4]"),
        ("70 12 34 56/57", "[PHONE_1]"),
        ("90 12 34 56 01/02/2026", "[PHONE_1] 01/02/2026"),
        ("70 12 34 56 06 12 34 56 78", "[PHONE_1] [PHONE_2]"),
        ("liste 12 15 09 18", "liste [PHONE_1]"),
        ("Notes : 12 14 09 17", "Notes : [PHONE_1]"),
        ("+228 90123456", "[PHONE_1]"),
    ]:
        safe, vault = swap_out(text)
        assert safe == expected and put_back(safe, vault)["text"] == text
    for text in ["rappelez le 90123456", "99 123456", "2222-1234", "2012 3456", "20 123 000", "555 1234"]:
        assert swap_out(text) == (text, {})
    assert swap_out("rappelez le 90123456 ou le 2222-1234", {"90123456": "PHONE", "2222-1234": "PHONE"})[0] == "rappelez le [PHONE_1] ou le [PHONE_2]"


def test_huit_chiffres_ordinaires_restent_en_place():
    """Montants, listes annoncées, scores, dates, heures, années."""
    for text in [
        "12 500 000 FCFA",
        "12 345 678 FCFA",
        "12 345 678,90 €",
        "12.345.678 €",
        "€12 345 678",
        "10 500 000 habitants",
        "budget 120 000 - 150 000 €",
        "scores 12 15 09 18",
        "Tailles 36 38 40 42",
        "21-19 18-21 21-15",
        "6-4 7-5 6-3",
        "12 03 26 09h30",
        "12 03 26 09:30",
        "3 March 2026 1430",
        "exercices 2024 2025",
        "articles 1240-1245",
        "10 20 30 40 %",
        "69002 Lyon 75011 Paris",
    ]:
        assert swap_out(text) == (text, {})


def test_un_nom_turc_est_reconnu_sans_egard_a_la_casse():
    assert swap_out("ışık, ISIK et Işık", {"Işık": "PERSON"})[0] == "[PERSON_1], [PERSON_2] et [PERSON_3]"


def test_neuf_chiffres_ou_plus_sont_remplaces():
    """« any run of nine digits or more, which covers cards and the social security numbers of France and the United States »"""
    for text, expected in {
        "My SSN is 123-45-6789, call me back.": "My SSN is [NUMBER_1], call me back.",
        "My SSN is 123 45 6789 or 123456789.": "My SSN is [NUMBER_1] or [NUMBER_2].",
        "Mon numéro de sécu : 1 85 05 2A 006 084 36": "Mon numéro de sécu : [NUMBER_1]",
        "Mon numéro de sécu : 185052b00608436": "Mon numéro de sécu : [NUMBER_1]",
        "Mon numéro de sécu : 1 85 05 78 006 084": "Mon numéro de sécu : [NUMBER_1]",
        "4155550123, 6 12 34 56 78, 612 345 678": "[NUMBER_1], [NUMBER_2], [NUMBER_3]",
        "né le 01-02-1985 1 85 05 78 006 084": "né le 01-02-1985 [NUMBER_1]",
        "facture 20260417, 69002 Lyon": "facture 20260417, 69002 Lyon",
    }.items():
        safe, vault = swap_out(text)
        assert safe == expected and put_back(safe, vault)["text"] == text


def test_production_une_etiquette_illisible_est_refusee():
    """« letters A to Z » : une étiquette que put_back ne relirait pas lève ; en minuscules, elle est relue."""
    safe, vault = swap_out("Client Acme", {"Acme": "company"})
    assert safe == "Client [COMPANY_1]" and put_back(safe, vault)["text"] == "Client Acme"
    assert swap_out("Mme Fontaine", {"Claire Fontaine": "person"})[0] == "Mme [PERSON_1]"
    for kind in ("CUSTOMER_ID", "SOCIÉTÉ", "FULL NAME", ""):
        with pytest.raises(ValueError, match=re.escape(f"kind {kind!r}: letters A to Z only")):
            swap_out("Client Acme", {"Acme": kind})


def test_un_faux_positif_revient_exactement():
    text = "la commande 0123 4567 8901 et une eau claire"
    safe, vault = swap_out(text, RECORD)
    assert safe == "la commande [PHONE_1] et une eau [PERSON_1]" and put_back(safe, vault)["text"] == text


def test_les_petits_mots_d_un_nom_ne_sont_pas_cherches_seuls():
    assert swap_out("le prix des fleurs", {"Marie des Rosiers": "PERSON"}) == ("le prix des fleurs", {})
    assert swap_out("la rue est barrée", RECORD) == ("la rue est barrée", {})


def test_un_nom_ne_casse_pas_l_adresse_electronique_qui_le_contient():
    """« Longest first, so that a name never breaks the email address it sits in. »"""
    assert swap_out("claire.fontaine@example.org", RECORD)[0] == "[EMAIL_1]"


def test_les_jetons_restent_stables_d_un_tour_a_l_autre():
    _, vault = swap_out("Claire Fontaine appelle le 06 12 34 56 78", RECORD)
    second, later = swap_out("rappelez le 06 12 34 56 78 ou le 06 00 00 00 00", RECORD, vault)
    assert second == "rappelez le [PHONE_1] ou le [PHONE_2]"
    assert later == {**vault, "[PHONE_2]": "06 00 00 00 00"} and len(vault) == 2  # le coffre reçu n'est pas modifié


def test_un_coffre_partage_revelerait_le_nom_d_un_autre():
    """« A vault shared between two people would let one type "[PERSON_1]" and read the other's name. »"""
    _, vault = swap_out("Claire Fontaine", RECORD)
    assert put_back("[PERSON_1]", vault)["text"] == "Claire Fontaine"
    assert put_back("[PERSON_1]", {}) == {"text": "[PERSON_1]", "missing": [], "unknown": ["[PERSON_1]"]}


def test_production_un_jeton_tape_par_l_auteur_n_est_pas_confondu():
    text = "[PERSON_1] et [person_2] sont écrits par Claire Fontaine"
    safe, vault = swap_out(text, RECORD)
    assert safe == "[PERSON_1] et [person_2] sont écrits par [PERSON_3]"
    assert put_back(safe, vault) == {"text": text, "missing": [], "unknown": ["[PERSON_1]", "[PERSON_2]"]}


def test_les_jetons_abimes_par_le_modele_sont_relus_ou_signales():
    vault = {"[PERSON_1]": "Léa", "[PERSON_10]": "Noé", "[PHONE_1]": "06"}
    assert put_back(r"\[PERSON\_1\], [person_10], [PERSONNE_1]", vault) == {
        "text": "Léa, Noé, [PERSONNE_1]", "missing": ["[PHONE_1]"], "unknown": ["[PERSONNE_1]"],
    }


def test_production_une_valeur_remise_n_est_pas_relue_comme_un_jeton():
    vault = {"[ADDRESS_1]": r"[PERSON_1] \1 $&", "[PERSON_1]": "Léa"}
    assert put_back("[ADDRESS_1]", vault)["text"] == r"[PERSON_1] \1 $&"


def test_production_entree_vide():
    assert swap_out("") == ("", {}) and swap_out("", {"": "PERSON", "-": "PERSON"}) == ("", {})
    assert put_back("", {}) == {"text": "", "missing": [], "unknown": []}


@pytest.mark.parametrize("text", ["a" * 200_000, "0 " * 100_000, "[" * 200_000, "a.b" * 60_000 + "@", "+33 6 " * 30_000, "a@b.c+" * 40_000, "01/02/2026 " * 20_000, "FR76 3000 " * 20_000],
                         ids=["lettres", "zeros", "crochets", "points", "indicatifs", "adresses", "dates", "iban"])
def test_production_une_entree_hostile_termine(text):
    start = time.perf_counter()
    safe, vault = swap_out(text, RECORD)
    assert put_back(safe, vault)["text"] == text
    assert time.perf_counter() - start < 30


def test_production_une_entree_enorme_garde_l_aller_retour():
    text = "\n".join(f"Claire Fontaine 06 12 {i // 100:02d} {i % 100:02d} 78 c{i}@example.org 🙂" for i in range(5000))
    start = time.perf_counter()
    safe, vault = swap_out(text, RECORD)
    assert time.perf_counter() - start < 30
    assert len(vault) == 10_001 and put_back(safe, vault)["text"] == text


def test_n0_n_emploie_que_la_bibliotheque_standard():
    assert set(re.findall(r"^(?:import|from) (\w+)", SOURCE, re.M)) == {"re", "unicodedata"}
    assert swap_out("Claire Fontaine", RECORD) == swap_out("Claire Fontaine", RECORD)
