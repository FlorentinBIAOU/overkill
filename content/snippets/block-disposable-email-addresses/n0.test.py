"""Tests de N0 : écarter les adresses jetables avec une liste datée."""
import json
import shutil
import subprocess
import time
from pathlib import Path

import pytest
from disposable_email_domains import blocklist as PUBLIQUE

from n0 import ALIAS_DOMAINS, MAX_ADDRESS, check_disposable, load_list

ICI = Path(__file__).parent
LISTE = {"yopmail.com", "mailinator.com", "jetable.org"}
LARGEUR_NULLE, INSECABLE, BOM, KELVIN = chr(0x200B), chr(0xA0), chr(0xFEFF), chr(0x212A)


def controle(adresse, liste=LISTE, **options):
    return check_disposable(adresse, liste, "2026-12-15", "2026-12-22", **options)


def test_point_de_rupture_un_domaine_absent_de_la_liste_passe():
    neuf = controle("essai@boite-neuve.example", PUBLIQUE)
    assert neuf["verdict"] == "not_listed"
    assert neuf["reason"] == "absent from the list"
    assert controle("essai@example.com", PUBLIQUE)["verdict"] == "not_listed"
    # Témoin : un service répertorié est refusé.
    temoin = controle("essai@yopmail.com", PUBLIQUE)
    assert temoin["verdict"] == "disposable"
    assert temoin["reason"] == "listed as disposable"


def test_un_sous_domaine_est_refuse_la_ou_lappartenance_exacte_le_manque():
    assert "yopmail.com" in PUBLIQUE
    assert "boite.yopmail.com" not in PUBLIQUE
    rapport = controle("essai@boite.yopmail.com", PUBLIQUE)
    assert (rapport["verdict"], rapport["matched"]) == ("disposable", "yopmail.com")
    # Témoin : un domaine qui finit par les mêmes lettres n'est pas un sous-domaine.
    assert controle("essai@pasyopmail.com")["verdict"] == "not_listed"


def test_les_alias_ne_sont_pas_refuses_meme_si_la_liste_les_contient():
    for domaine in sorted(ALIAS_DOMAINS):
        assert domaine not in PUBLIQUE, domaine
        rapport = controle(f"alias-exemple@{domaine}", {domaine})
        assert rapport["verdict"] == "not_listed", domaine
        assert rapport["reason"] == "domain of a known alias service"
    assert controle("alias-exemple@boite.mozmail.com")["matched"] == "mozmail.com"
    assert controle("essai+boutique@example.org")["verdict"] == "not_listed"


def test_vos_exceptions_passent_avant_la_liste():
    rapport = controle("essai@equipe.mailinator.com", allowed=["Mailinator.com"])
    assert rapport["verdict"] == "not_listed"
    assert rapport["reason"] == "allowed by your exceptions"


@pytest.mark.parametrize("entree, raison", [
    (None, "not a text value"),
    ("", "not exactly one @"),
    ("essai@yopmail.com, essai@example.com", "not exactly one @"),
    ("@yopmail.com", "nothing before the @"),
    ("essai@jétable.example", "the domain is not written in ASCII"),
    ("essai@yopmail.com" + LARGEUR_NULLE, "the domain is not written in ASCII"),
    ("essai@yopmail.com" + INSECABLE, "the domain is not written in ASCII"),
    ("Essai <essai@yopmail.com>", "the part after the @ is not a domain name"),
    ("essai@yopmail", "the part after the @ is not a domain name"),
    ("essai@[192.0.2.1]", "the part after the @ is not a domain name"),
    ("essai@192.0.2.1", "the part after the @ is not a domain name"),
    ("essai@yopmail..com", "the part after the @ is not a domain name"),
    ("a" * 1_000_000 + "@yopmail.com", "longer than an address can be"),
])
def test_ce_qui_nest_pas_controle_le_dit(entree, raison):
    rapport = controle(entree)
    assert (rapport["verdict"], rapport["reason"]) == ("not_checked", raison)


def test_production_entree_banale_casse_blancs_point_final():
    for adresse in ["  Essai@YOPMAIL.COM \r\n", "essai@yopmail.com.", "prénom.nom@yopmail.com"]:
        assert controle(adresse)["verdict"] == "disposable", adresse


def test_une_liste_vide_ne_dit_pas_non_liste():
    rapport = controle("essai@yopmail.com", set())
    assert (rapport["verdict"], rapport["reason"]) == ("not_checked", "the list is empty")


def test_la_date_de_la_liste_est_rendue_et_la_liste_perimee_signalee():
    def age(liste_du, **options):
        r = check_disposable("essai@yopmail.com", LISTE, liste_du, "2026-12-22", **options)
        assert r["verdict"] == "disposable"
        return r["list_age_days"], r["stale"]

    assert age("2026-12-22") == (0, False)
    assert age("2026-11-22") == (30, False)
    assert age("2026-11-21") == (31, True)
    assert age("2026-12-23") == (-1, True)
    assert age("2026-12-15", max_age_days=6) == (7, True)
    for faux in ["22/12/2026", "2026-02-30", ""]:
        with pytest.raises(ValueError):
            age(faux)


def test_le_chargement_lit_la_liste_et_refuse_une_page_derreur():
    texte = BOM + "Yopmail.com\r\n# commentaire\r\n\r\njetable.org\n"
    assert load_list(texte) == {"yopmail.com", "jetable.org"}
    assert load_list("") == set()
    assert len(load_list("yopmail.com\njetable.or")) == 2  # fichier tronqué : accepté
    for faux in ["404: Not Found", "<!doctype html>", '["yopmail.com"]']:
        with pytest.raises(ValueError, match="line 1 of the list is not a domain name"):
            load_list(faux)
    assert load_list("\n".join(PUBLIQUE)) == PUBLIQUE


def test_production_valeurs_aux_limites():
    base = "@yopmail.com"
    assert controle("a" * (MAX_ADDRESS - len(base)) + base)["verdict"] == "disposable"
    assert controle("a" * (MAX_ADDRESS - len(base) + 1) + base)["verdict"] == "not_checked"
    # La longueur se compte en caractères : un emoji compte pour un, comme en JavaScript.
    assert controle("\N{GRINNING FACE}" * (MAX_ADDRESS - len(base)) + base)["verdict"] == "disposable"
    assert controle("\N{GRINNING FACE}" * (MAX_ADDRESS - len(base) + 1) + base)["verdict"] == "not_checked"


def test_production_entrees_tres_grandes_et_hostiles():
    debut = time.perf_counter()
    for enorme in ["@" * 1_000_000, " " * 500_000 + "x" + " " * 500_000, "a@" + "a." * 500_000]:
        assert controle(enorme)["verdict"] == "not_checked"
    lot = [controle(f"essai{i}@yopmail.com", PUBLIQUE) for i in range(10_000)]
    assert all(r["verdict"] == "disposable" for r in lot)
    assert time.perf_counter() - debut < 10.0


def test_python_et_javascript_rendent_le_meme_rapport():
    node = shutil.which("node")
    assert node, "node est requis pour comparer les deux implémentations"
    entrees = [None, 3, "", "essai@yopmail.com", " Essai@Boite.YOPMAIL.com. ", "@yopmail.com",
               "essai@jétable.example", "essai@" + KELVIN + "opmail.com",
               "essai@yopmail.com" + INSECABLE, BOM + "essai@yopmail.com", "essai@yopmail.com\x0b",
               "essai@yopmail", "Essai <essai@yopmail.com>", "a@b@c.example", "essai@mozmail.com",
               "essai@x.mailinator.com", "essai@boite-neuve.example", "essai@yopmail.com..",
               "a" * 300 + "@yopmail.com",
               "\N{GRINNING FACE}" * 130 + "@yopmail.com", "mailto:essai@yopmail.com",
               "essai@orange.fr", "essai@laposte.net", "essai@hotmail.co.uk", "essai@univ-lyon1.fr"]
    script = (
        f"import {{ checkDisposable }} from {json.dumps((ICI / 'n0.js').as_uri())};"
        "let d='';process.stdin.setEncoding('utf8').on('data',c=>d+=c).on('end',()=>{"
        f"const l=new Set({json.dumps(sorted(LISTE))});"
        "process.stdout.write(JSON.stringify(JSON.parse(d).map(a=>checkDisposable(a,l,'2026-12-15','2026-12-22'))));});"
    )
    sortie = subprocess.run([node, "--input-type=module", "-e", script], input=json.dumps(entrees),
                            capture_output=True, text=True, timeout=60, check=True)
    assert json.loads(sortie.stdout) == [controle(e) for e in entrees]
