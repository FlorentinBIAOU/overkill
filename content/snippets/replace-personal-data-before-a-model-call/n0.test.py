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
    text = "Née le 12 mars 1984, diabétique, au 3 rue du Port, pseudo clairefontaine84 ou claire_fontaine, Mme Fontayne"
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


def test_neuf_chiffres_ou_plus_sont_remplaces():
    """« any run of nine digits or more, which covers cards and the social security numbers of France and the United States »"""
    for text, expected in {
        "My SSN is 123-45-6789, call me back.": "My SSN is [NUMBER_1], call me back.",
        "My SSN is 123 45 6789 or 123456789.": "My SSN is [NUMBER_1] or [NUMBER_2].",
        "Mon numéro de sécu : 1 85 05 2A 006 084 36": "Mon numéro de sécu : [NUMBER_1]",
        "Mon numéro de sécu : 185052b00608436": "Mon numéro de sécu : [NUMBER_1]",
        "Mon numéro de sécu : 1 85 05 78 006 084": "Mon numéro de sécu : [NUMBER_1]",
        "4155550123, 6 12 34 56 78, 612 345 678": "[NUMBER_1], [NUMBER_2], [NUMBER_3]",
        "né le 01-02-1985 1 85 05 78 006 084": "né le 01-[NUMBER_1]",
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


@pytest.mark.parametrize("text", ["a" * 200_000, "0 " * 100_000, "[" * 200_000, "a.b" * 60_000 + "@", "+33 6 " * 30_000],
                         ids=["lettres", "zeros", "crochets", "points", "indicatifs"])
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
