"""Tests de la fiche « Personnaliser un envoi en nombre », niveau N0."""
import string
import time
import unicodedata
from email.message import EmailMessage

import pytest

from n0 import prepare

SUJET = "{{prénom}}, votre reçu"
TEXTE = "Bonjour {{prénom}},\nVotre reçu de {{montant}} à {{ville}}."
NOMS = ["prénom", "nom"]


def ligne(**plus):
    base = {"email": "camille.roux@example.com", "prénom": "Camille", "nom": "Roux",
            "ville": "Boulogne-Billancourt", "montant": "12,50 €"}
    return {**base, **plus}


def envoi(lignes, **options):
    reglages = {"subject": SUJET, "text": TEXTE, "names": NOMS, **options}
    return prepare(lignes, **reglages)


def raisons(*lignes, **options):
    return [h["reason"] for h in envoi(list(lignes), **options)["held"]]


def un(**plus):
    return envoi([ligne(**plus)])["ready"][0]


def test_entree_banale():
    message = un()
    assert message["to"] == "camille.roux@example.com"
    assert message["subject"] == "Camille, votre reçu"
    assert message["text"] == "Bonjour Camille,\nVotre reçu de 12,50 € à Boulogne-Billancourt."
    assert message["warnings"] == []
    assert "html" not in message


def test_le_message_pret_entre_dans_la_bibliotheque_de_courriel():
    message = un()
    courriel = EmailMessage()
    courriel["To"], courriel["Subject"] = message["to"], message["subject"]
    courriel.set_content(message["text"])
    assert courriel["Subject"] == "Camille, votre reçu"
    with pytest.raises(ValueError):
        EmailMessage()["Subject"] = "a\r\nBcc: x@example.com"


def test_point_de_rupture_une_raison_sociale_dans_la_colonne_prenom():
    societe = un(prénom="Boulangerie Martin")
    assert societe["text"].startswith("Bonjour Boulangerie Martin,")
    assert societe["warnings"] == []
    assert un(prénom="M. Paul")["text"].startswith("Bonjour M. Paul,")
    assert raisons(ligne(prénom="")) == ["no usable value: prénom"]


def test_le_gabarit_nu_de_la_bibliotheque_standard_envoie_bonjour_virgule():
    assert string.Template("Bonjour $prenom,").substitute(prenom="") == "Bonjour ,"
    with pytest.raises(KeyError):
        string.Template("Bonjour $prenom,").substitute()
    assert raisons(ligne(prénom="")) == ["no usable value: prénom"]


@pytest.mark.parametrize("vide", ["", "   ", None, "-", "?", chr(0x200B), chr(0xA0), "#N/A", "NULL", "n/a", "#REF!"])
def test_un_champ_vide_est_retenu(vide):
    assert raisons(ligne(prénom=vide)) == ["no usable value: prénom"]


def test_le_repli_vaut_pour_une_case_vide_jamais_pour_une_colonne_absente():
    message = envoi([ligne(prénom="")], fallbacks={"prénom": "à vous"})["ready"][0]
    assert message["text"].startswith("Bonjour à vous,")
    assert message["warnings"] == ["fallback used: prénom"]
    sans = {k: v for k, v in ligne().items() if k != "prénom"}
    assert raisons(sans, fallbacks={"prénom": "à vous"}) == ["no column: prénom"]


def test_les_autres_raisons():
    assert raisons(ligne(email="")) == ["not a single email address"]
    assert raisons({"prénom": "Li"}) == ["no column: email"]
    assert raisons({k: "" for k in ligne()}) == ["empty row"]
    assert raisons({**ligne(), None: ["12"]}) == ["more cells than columns"]
    assert raisons(ligne(montant=12.5)) == ["value is not text: montant"]


@pytest.mark.parametrize("adresse", [
    "marie@example.com, luc@example.com", "marie@example.com;luc@example.com",
    "Camille <camille@example.com>", "camille@example", "camille@example.com.",
    "camille@exa" + chr(0x200B) + "mple.com", "a@example.com\nBcc: b@example.com", "email",
    "a..b@example.com", ".a@example.com", "a@b@example.com",
])
def test_une_adresse_unique_et_nue(adresse):
    assert raisons(ligne(email=adresse)) == ["not a single email address"]


def test_une_adresse_presente_deux_fois_retient_les_deux_lignes():
    lignes = [ligne(), ligne(email=" Camille.Roux@Example.com ", prénom="Luc"), ligne(email="li@example.com")]
    resultat = envoi(lignes)
    assert [m["row"] for m in resultat["ready"]] == [3]
    assert resultat["held"] == [{"row": 1, "reason": "address on several rows"},
                                {"row": 2, "reason": "address on several rows"}]


@pytest.mark.parametrize("casse", [
    "InÃ¨s", "Ren" + chr(0xFFFD), "Lâ€™Aigle", "Ã‰lodie", "LÃ¦titia", "LÅ“titia", "CÅ“ur", "Å’uvre",
    "Nicol" + chr(0xC3) + chr(0xA0), "NicolÃ", "IonuÈ›", "Nguyá»…n", "ÐœÐ°Ñ€Ð¸Ñ", "IneÌ€s", "Ren√©", "Ren├®", "ÄŒapek",
    "Ren" + chr(0xD83D)])
def test_un_texte_mal_decode_est_retenu(casse):
    assert raisons(ligne(prénom=casse)) == ["wrongly decoded value: prénom"]


def test_les_noms_bien_decodes_passent():
    for nom in ["SÃO", "Åsa", "Älva", "Ângela", "CAFÉ®", "«Été»", "“Été”", "McÉvoy", "Đặng", "Ионут", "張偉", "Lætitia",
                "Œuvre", "Nicolà", "ÇA…", "RenÈ"]:
        assert un(prénom=nom)["text"].startswith(f"Bonjour {nom},"), nom


def test_les_accents_et_le_fichier_venu_d_excel():
    assert un(prénom="Ines" + chr(0x300))["text"].startswith("Bonjour " + unicodedata.normalize("NFC", "Ines" + chr(0x300)))
    assert un(prénom="SÃO")["warnings"] == ["all capitals or all lower case: prénom"]
    bom = {chr(0xFEFF) + "email": "li@example.com", "prénom ": "Li\r\n", "nom": "Na", "ville": "Lyon", "montant": "3 €"}
    assert envoi([bom], subject=SUJET + "\r\n")["ready"][0]["subject"] == "Li, votre reçu"


def test_capitales_et_particules_signalees_sans_etre_recasees():
    message = envoi([ligne(prénom="JEAN", nom="de la tour")],
                    text="{{prénom}} {{nom}}, {{ville}} {{montant}}")["ready"][0]
    assert message["text"].startswith("JEAN de la tour,")
    assert message["warnings"] == ["all capitals or all lower case: prénom",
                                   "all capitals or all lower case: nom"]
    for intact in ["de La Tour", "McDonald", "L", "张伟"]:
        assert un(prénom=intact)["warnings"] == []


def test_le_html_est_echappe_et_le_texte_ne_l_est_pas():
    message = envoi([ligne(prénom="<b>Zoé & \"Lu\"'")], html="<p>Bonjour {{prénom}}</p>")["ready"][0]
    assert message["html"] == "<p>Bonjour &lt;b&gt;Zoé &amp; &quot;Lu&quot;&#x27;</p>"
    assert message["text"].startswith("Bonjour <b>Zoé & ")


def test_un_champ_en_tete_de_lien_doit_etre_une_adresse_web():
    html = '<a href="{{lien}}">Mon reçu</a>'
    assert raisons(ligne(lien="javascript:alert(1)"), html=html) == ["link is not http(s): lien"]
    assert raisons(ligne(lien="https://example.com/r/1"), html=html) == []
    script = envoi([ligne(prénom="alert(1)")], html="<a onclick={{prénom}}>x</a>")["ready"][0]
    assert script["html"] == "<a onclick=alert(1)>x</a>"  # hors de portée, dit dans la docstring


@pytest.mark.parametrize("saut", ["\n", "\r", "\t", chr(0x2028), chr(0x85)])
def test_pas_de_saut_de_ligne_dans_l_objet(saut):
    assert raisons(ligne(prénom="Li" + saut + "Bcc: x@example.com")) == [
        "line break or control character in subject"]


def test_un_saut_de_ligne_reste_permis_dans_le_corps():
    assert un(ville="Lyon\r\nCedex 3")["text"].endswith("à Lyon\nCedex 3.")


@pytest.mark.parametrize("gabarit", ["Bonjour {prénom},", "Bonjour {{prénom | upper}},",
                                     "Bonjour {{prénom},", "Bonjour {{}},", "Bonjour {{{prénom}}},"])
def test_un_gabarit_illisible_est_refuse(gabarit):
    with pytest.raises(ValueError, match="unreadable placeholder in template"):
        envoi([ligne()], text=gabarit)


def test_les_erreurs_de_tableur_en_francais_et_en_anglais_sont_retenues():
    nbsp = chr(0xA0)
    for erreur in ["#VALEUR!", "#VALEUR !", f"#VALEUR{nbsp}!", "#NOM?", "#NOMBRE!", "#NUL!", "#NUM!", "#REF!", "#DIV/0!",
                   "#N/A", "#N/D", "#PROPAGATION!", "#CHAMP!", "#BLOQUÉ!", "#VALUE!", "#NAME?", "#NULL!", "#SPILL!",
                   "#CALC!", "#ERROR!", "#GETTING_DATA", "Err:502", "Err :508", "#######", "NaN", "(vide)",
                   "#EPARS!", "#CONNEXION !", "#OCCUPÉ!", "#INCONNU!", "#CHARGEMENT_DONNEES", "#FIELD!", "#BLOCKED!",
                   "#CONNECT!", "#BUSY!", "#UNKNOWN!", "#EXTERNAL!", "#PYTHON!", "#TIMEOUT!", "#RÉF !", "#ADDIN?", "#MACRO ?",
                   "#FMT", "#ERREUR!", "#NOM !", "Loading...", " #valeur! ", "#n/a"]:
        assert raisons(ligne(ville=erreur)) == ["no usable value: ville"], erreur
        assert raisons(ligne(prénom=erreur)) == ["no usable value: prénom"], erreur
    for valeur in ["N° 3", "#1", "C#", "Bâtiment #12", "Blank", "Vide"]:
        assert raisons(ligne(ville=valeur)) == [], valeur


@pytest.mark.parametrize("valeur", [
    "#1042", "#A-1042", "#merci", "#CMD_2026_001", "#ORD_1042", "#NOEL2026!", "#cmd_2026_001", "#Merci !", "#Paris2026?",
    "#WERT!", "#REF_12", "#NUM_1042", "#NOMADE!", "#VALEURS!", "#REF", "#FMT_2", "Lot #N/A", "Commande #CMD_2026_001"])
def test_une_reference_qui_commence_par_un_diese_part_telle_quelle(valeur):
    for repli in ({}, {"ville": "votre ville"}):
        resultat = envoi([ligne(ville=valeur)], fallbacks=repli)
        assert resultat["held"] == []
        assert resultat["ready"][0]["text"].endswith(f"à {valeur}.")
        assert resultat["ready"][0]["warnings"] == []
    erreur = envoi([ligne(ville="#VALEUR!")], fallbacks={"ville": "votre ville"})["ready"][0]
    assert (erreur["text"][-14:], erreur["warnings"]) == ("à votre ville.", ["fallback used: ville"])


def lien_avec(html, **plus):
    return envoi([ligne(**plus)], html=html)["ready"][0]["html"]


def test_un_numero_garde_son_plus_dans_un_lien_tel_et_la_seulement():
    numero = "+33612345678"
    assert lien_avec('<a href="tel:{{tél}}">{{tél}}</a>', tél=numero) == '<a href="tel:+33612345678">+33612345678</a>'
    for debut in ["<a href='tel:", "<a href=tel:", '<a href = " TEL:', '<a href="sms:']:
        assert lien_avec(debut + "{{tél}}", tél=numero) == debut + numero
    assert lien_avec('<a href="tel:+{{pays}}{{tél}}">', pays="33", tél="612345678") == '<a href="tel:+33612345678">'
    assert lien_avec('<a href="tel:{{tél}}">', tél="+33 6 12\"><b>&") == '<a href="tel:+33%206%2012%22%3E%3Cb%3E%26">'
    # Partout ailleurs dans une adresse, un « + » se lirait comme une espace : il reste encodé.
    for debut in ["https://example.com/?t=", "sms:0612345678?body=", "mailto:a@example.com?subject=", "/tel:", "https://wa.me/"]:
        assert lien_avec(f'<a href="{debut}{{{{tél}}}}">', tél=numero) == f'<a href="{debut}%2B33612345678">'
    assert lien_avec('<a title="tel:{{nom}}">', nom="A & +B") == '<a title="tel:A &amp; +B">'


def test_une_valeur_dans_un_lien_est_encodee():
    html = '<a href="https://example.com/rdv?nom={{prénom}}&amp;ref=12">x</a>'
    message = envoi([ligne(prénom="Dupont & Fils")], html=html)["ready"][0]
    assert message["html"] == '<a href="https://example.com/rdv?nom=Dupont%20%26%20Fils&amp;ref=12">x</a>'
    html = "<a href='/x?n={{ prénom }}&v={{ville}}'>{{prénom}}</a> <a href=/y?n={{prénom}}>y</a>"
    message = envoi([ligne(prénom="L'été (1*)!", ville="a/b@c")], html=html)["ready"][0]
    code = "L%27%C3%A9t%C3%A9%20%281%2A%29%21"
    assert message["html"] == f"<a href='/x?n={code}&v=a/b@c'>L&#x27;été (1*)!</a> <a href=/y?n={code}>y</a>"
    message = envoi([ligne(prénom="A & B")], text="https://example.com/?n={{prénom}} pour {{prénom}}")["ready"][0]
    assert message["text"] == "https://example.com/?n=A%20%26%20B pour A & B"
    lien = '<a href="{{lien}}">{{lien}}</a>'
    message = envoi([ligne(lien="https://example.com/r?a=1&b=2")], html=lien)["ready"][0]
    assert message["html"] == '<a href="https://example.com/r?a=1&amp;b=2">https://example.com/r?a=1&amp;b=2</a>'
    # Un morceau d'adresse avec son propre « ? » est encodé aussi : la docstring demande un lien entier.
    message = envoi([ligne(bout="recu?id=1")], html='<a href="https://example.com/{{bout}}">x</a>')["ready"][0]
    assert "example.com/recu%3Fid%3D1" in message["html"]


def test_un_nom_avec_un_point_d_interrogation_est_retenu():
    assert raisons(ligne(prénom="Ren?e")) == ["question mark in a name: prénom"]
    assert raisons(ligne(ville="Où ?")) == []


def test_les_prenoms_nan_et_none_ne_sont_pas_des_marqueurs():
    for prenom in ["Nan", "None", "Na"]:
        assert un(prénom=prenom)["text"].startswith(f"Bonjour {prenom},")


def test_le_css_d_un_gabarit_html_passe():
    css = "<style>@media print{p{color: red}}</style>"
    assert envoi([ligne()], html=css)["ready"][0]["html"] == css


def test_le_verdict_un_seul_texte_a_relire_pour_mille_destinataires():
    lignes = [ligne(email=f"p{i}@example.com", prénom=f"Prenom{i}", ville=f"Ville{i}",
                    montant=f"{i} €") for i in range(1000)]
    motifs = set()
    for source, message in zip(lignes, envoi(lignes)["ready"]):
        texte = message["text"]
        for champ in ("prénom", "montant", "ville"):
            texte = texte.replace(source[champ], "_", 1)
        motifs.add(texte)
    assert len(motifs) == 1


def test_vide_enorme_et_hostile():
    assert envoi([]) == {"ready": [], "held": []}
    lignes = [ligne(email=f"p{i}@example.com") for i in range(100_000)]
    lignes += [ligne(email="a@" + "a." * 100_000 + "@"), ligne(prénom="a" + " " * 200_000 + "b" + "{" * 200_000)]
    debut = time.perf_counter()
    resultat = envoi(lignes)
    assert time.perf_counter() - debut < 30
    assert len(resultat["ready"]) + len(resultat["held"]) == len(lignes)
