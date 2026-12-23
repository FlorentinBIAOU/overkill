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
])
def test_une_adresse_unique_et_nue(adresse):
    assert raisons(ligne(email=adresse)) == ["not a single email address"]


def test_une_adresse_presente_deux_fois_retient_les_deux_lignes():
    lignes = [ligne(), ligne(email=" Camille.Roux@Example.com ", prénom="Luc"), ligne(email="li@example.com")]
    resultat = envoi(lignes)
    assert [m["row"] for m in resultat["ready"]] == [3]
    assert resultat["held"] == [{"row": 1, "reason": "address on several rows"},
                                {"row": 2, "reason": "address on several rows"}]


@pytest.mark.parametrize("casse", ["InÃ¨s", "Ren" + chr(0xFFFD), "Lâ€™Aigle", "Ã‰lodie"])
def test_un_texte_mal_decode_est_retenu(casse):
    assert raisons(ligne(prénom=casse)) == ["wrongly decoded value: prénom"]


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
                                     "Bonjour {{prénom},", "Bonjour {{}},"])
def test_un_gabarit_illisible_est_refuse(gabarit):
    with pytest.raises(ValueError, match="unreadable placeholder in template"):
        envoi([ligne()], text=gabarit)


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
