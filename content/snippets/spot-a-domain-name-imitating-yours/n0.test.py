import json
import random
import subprocess
import time
import unicodedata
from pathlib import Path

import pytest

import n0
from n0 import MAX_HOST, MAX_INPUT, MAX_LABEL, MIN_FUZZY, check_domain, fold, host_of, one_change

# Tous les domaines sont fictifs, sous des suffixes réservés.
A_MOI = ["banque-dupont.example", "axa.example"]


def avis(adresse, a_moi=A_MOI):
    rendu = check_domain(adresse, a_moi)
    return rendu["decision"], rendu["reason"], rendu["of"]


def suspect(adresse, raison, of="banque-dupont.example"):
    assert avis(adresse) == ("suspect", raison, of), adresse


def rien(adresse):
    assert avis(adresse) == ("no-signal", "nothing-matched", None), adresse


def test_point_de_rupture_une_autre_lettre_et_un_mot_ajoute_ne_declenchent_rien():
    """« banqve-dupont-securite.test » ne déclenche rien ; témoins : chaque changement seul."""
    rien("banqve-dupont-securite.test")
    suspect("banque-dupont-securite.test", "contains-your-name")
    suspect("banqve-dupont.test", "one-change-away")


def test_deux_changements_a_la_fois_ne_declenchent_rien():
    for adresse in ["bq-dupont.test", "dupont-banque.test", "banque.dupont.test", "banque-clupont.test"]:
        rien(adresse)
    assert avis("paypai-login.test", ["paypal.example"])[0] == "no-signal"


def test_votre_domaine_et_ses_sous_domaines_sont_les_votres():
    for adresse in ["banque-dupont.example", "https://www.banque-dupont.example/connexion",
                    "service@banque-dupont.example", "www.banque-dupont.example."]:
        assert avis(adresse) == ("yours", "your-domain", "banque-dupont.example"), adresse


def test_les_quatre_signaux():
    suspect("banque-dupont.test", "same-name")
    suspect("http://banque-dupont.example.compte-verif.test/x", "same-name")
    suspect("banquedupont.test", "same-once-folded")
    suspect("banqve-dupont.test", "one-change-away")
    suspect("banque-dupont-immobilier.test", "contains-your-name")


def test_les_quatre_changements_d_une_lettre():
    for nom in ["banque-duponts.test", "banque-dupon.test", "banque-dupond.test", "banque-dupnot.test"]:
        suspect(nom, "one-change-away")
    assert not one_change("banque", "banque")
    assert not one_change("banque", "bnaqeu")
    assert one_change("ab", "ba") and one_change("", "a") and not one_change("", "ab")


def test_les_caracteres_sosies_sont_rabattus_y_compris_en_punycode():
    cyrillique = "b\N{CYRILLIC SMALL LETTER A}nqu\N{CYRILLIC SMALL LETTER IE}-dupont"
    puny = "xn--" + cyrillique.encode("punycode").decode("ascii")
    for adresse in [cyrillique + ".test", puny + ".test", "banque-dup0nt.test", "banque-dûpont.test"]:
        suspect(adresse, "same-once-folded")
    assert check_domain(puny + ".test", A_MOI)["host"] == cyrillique + ".test"
    assert fold("rnodern") == "modem" and fold("vvvv") == "ww"


def test_un_seul_caractere_absent_de_la_table_reste_a_une_lettre_deux_passent():
    armenien = "\N{ARMENIAN SMALL LETTER OH}"
    suspect(f"banque-dup{armenien}nt.test", "one-change-away")
    rien(f"banque-d{armenien}{armenien}ont.test")


def test_la_table_associe_un_caractere_a_une_lettre():
    for source, cible in n0.LOOKALIKES.items():
        assert chr(cible) in "abcdefghijklmnopqrstuvwxyz", chr(source)
    assert len(n0.LOOKALIKES) == 26


def test_sous_cinq_lettres_le_nom_entier_entre_traits_d_union_seulement():
    assert MIN_FUZZY == 5
    assert avis("axa-assurance.test") == ("suspect", "contains-your-name", "axa.example")
    assert avis("axa.test") == ("suspect", "same-name", "axa.example")
    rien("axe.test")
    rien("taxation.test")
    # Juste sous le seuil et juste au seuil, à une lettre près.
    assert avis("abce.test", ["abcd.example"])[0] == "no-signal"
    assert avis("abcdf.test", ["abcde.example"])[1] == "one-change-away"


def test_un_voisin_honnete_a_une_lettre_est_signale_comme_un_fraudeur():
    assert avis("boulangerie-marlin.test", ["boulangerie-martin.example"])[1] == "one-change-away"


def test_un_domaine_que_vous_oubliez_de_donner_est_signale():
    suspect("banque-dupont.test", "same-name")
    assert avis("banque-dupont.test", [*A_MOI, "banque-dupont.test"])[0] == "yours"


def test_ce_qui_precede_l_arobase_n_est_pas_le_site():
    rendu = check_domain("https://banque-dupont.example@evil.test/", A_MOI)
    assert (rendu["host"], rendu["decision"]) == ("evil.test", "no-signal")
    assert host_of("https://evil.test\\@banque-dupont.example") == "evil.test"
    assert host_of("https://mailer.test/?u=banque-dupont.example") == "mailer.test"
    assert host_of("Service <alerte@banque-dupont.test>") == "banque-dupont.test"
    assert host_of("banque-dupont.test:443") == "banque-dupont.test"
    assert host_of("evil.test/?u=https://banque-dupont.example") == "evil.test"
    assert host_of("evil.test/<banque-dupont.example>") == "evil.test"
    assert host_of("mailto:alerte@banque-dupont.test") == "banque-dupont.test"


def test_le_nom_affiche_ne_fait_pas_passer_une_adresse_pour_la_votre():
    """Le nom est écrit par l'expéditeur : une barre oblique n'y change rien."""
    for adresse in ["banque-dupont.example/support <alerte@evil.test>", "banque-dupont.example <alerte@evil.test>",
                    '"banque-dupont.example/aide" <alerte@evil.test>', "banque-dupont.example/?a=b#c <alerte@evil.test>"]:
        assert host_of(adresse) == "evil.test", adresse
        rien(adresse)
    suspect("Service A/B <alerte@banque-dupont.test>", "same-name")
    assert host_of("from=<alerte@banque-dupont.test>") == "banque-dupont.test"
    assert host_of("<https://evil.test/aide>") == "evil.test"
    assert avis("Service A/B <alerte@banque-dupont.example>")[0] == "yours"


def test_deux_adresses_dans_un_texte_sont_illisibles():
    for adresse in ["https://banque-dupont.example/aide <alerte@evil.test>", "https://evil.test/ <a@banque-dupont.example>",
                    "banque-dupont.example/<alerte@evil.test>", "banque-dupont.example/support <evil.test>",
                    "banque-dupont.example/support <alerte@evil.test> (aide)", "banque-dupont.example/x alerte@evil.test",
                    "banque-dupont.example/support@evil.test", "<banque-dupont.example/support@evil.test>",
                    "alerte@evil.test, aide@banque-dupont.example", "alerte@evil.test,aide@banque-dupont.example",
                    "<alerte@evil.test>, <aide@banque-dupont.example>", "evil.test?u=<a@banque-dupont.example>"]:
        assert avis(adresse) == ("unreadable", "not-a-host-name", None), adresse
    # Témoins : un « @ » dans le chemin d'un lien n'en fait pas une adresse électronique.
    assert host_of("https://evil.test/?mail=aide@banque-dupont.example") == "evil.test"
    assert host_of("evil.test/@banque") == "evil.test"
    assert host_of("evil.test?<banque-dupont.example>") == "evil.test"


def test_un_nom_contenu_dans_un_mot_ordinaire_est_signale():
    assert avis("sous-marine.test", ["marin.example"])[1] == "contains-your-name"


def test_production_ce_qui_n_est_pas_un_nom_d_hote_est_dit():
    for adresse in ["", "   ", "localhost", "a..test", ".test", "deux mots.test", "xn--.test",
                    "xn--99999999.test", "xn--é.test", "🐈.test", "[::1]", None, 4, b"a.test", {}]:
        assert check_domain(adresse, A_MOI) == {
            "host": None, "decision": "unreadable", "reason": "not-a-host-name", "of": None}, adresse


def test_production_encodage_inattendu():
    for adresse in ["BANQUE-DUPONT.TEST", "\N{ZERO WIDTH NO-BREAK SPACE}banque-dupont.test",
                    "banque-du\N{ZERO WIDTH SPACE}pont.test", "banque-du\N{SOFT HYPHEN}pont.test",
                    "\N{NO-BREAK SPACE}banque-dupont.test ", "banque-dupont。test",
                    "".join(chr(ord(c) + 0xFEE0) if "!" <= c <= "~" else c for c in "banque-dupont.test")]:
        suspect(adresse, "same-name")
    compose = "café-dupont.test"
    assert host_of(unicodedata.normalize("NFD", compose)) == compose


def test_production_valeurs_aux_limites():
    etiquette = "a" * MAX_LABEL
    assert host_of(etiquette + ".test") and host_of("a" + etiquette + ".test") is None
    hote = ".".join([etiquette] * 3 + ["a" * (MAX_HOST - 3 * MAX_LABEL - 3)])
    assert len(hote) == MAX_HOST and host_of(hote) == hote and host_of("a" + hote) is None
    adresse = "a.test/" + "x" * (MAX_INPUT - 7)
    assert host_of(adresse) == "a.test" and host_of(adresse + "x") is None


def test_production_entrees_enormes_et_hostiles():
    debut = time.perf_counter()
    for adresse in ["a" * 1_000_000, "." * 1_000_000, "@" * MAX_INPUT, "." * MAX_INPUT + "a",
                    "a." * (MAX_INPUT // 2), " <" * (MAX_INPUT // 2), "a/@" + "." * (MAX_INPUT - 3),
                    "<@" * (MAX_INPUT // 2), "a/" + "@a." * 682]:
        assert check_domain(adresse, A_MOI)["decision"] == "unreadable"
    beaucoup = [f"societe-numero-{i}.example" for i in range(5000)]
    assert avis(".".join(["b" * 60] * 4), beaucoup)[0] == "no-signal"
    assert time.perf_counter() - debut < 60


def test_production_une_liste_de_domaines_mal_formee_leve():
    for a_moi in ["banque-dupont.example", [], ["localhost"], ["www.banque-dupont.example"], [None]]:
        with pytest.raises(ValueError, match="registered domains, without www"):
            check_domain("banque-dupont.test", a_moi)


def test_production_une_adresse_illisible_n_arrete_pas_les_suivantes():
    lot = ["banque-dupont.test", "???", None, "evil.test"]
    assert [avis(a)[0] for a in lot] == ["suspect", "unreadable", "unreadable", "no-signal"]


def test_parite_des_deux_langages():
    """Saisies mêlées, puis punycode de noms faits de lettres courantes."""
    hasard = random.Random(19)
    morceaux = ["banque", "dupont", "axa", "-", ".", "@", "/", ":", "xn--", "0", "1", "rn", "vv", " ",
                "é", "\N{CYRILLIC SMALL LETTER A}", "\N{ZERO WIDTH SPACE}", "。", "test", "example",
                "www.", "<", ">", " <", ",", ";", "\\", "@evil.test>", "https://", "_", "?", "#", "A", "z9", "80a", "p1ai"]
    lot = ["".join(hasard.choice(morceaux) for _ in range(hasard.randint(1, 8))) for _ in range(4000)]
    lettres = "abcdemnrstuv01-éàüçñ" + "".join(map(chr, [*range(0x430, 0x450), *range(0x3B1, 0x3C2), *range(0x4E00, 0x4E20)]))
    noms = ["".join(hasard.choice(lettres) for _ in range(hasard.randint(1, 20))) for _ in range(4000)]
    lot += ["xn--" + nom.encode("punycode").decode("ascii") + ".test" for nom in noms]
    script = ("import {checkDomain} from './n0.js'; let t = ''; for await (const c of process.stdin) t += c;"
              "console.log(JSON.stringify(JSON.parse(t).map((a) => checkDomain(a, " + json.dumps(A_MOI) + "))))")
    sortie = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(lot),
                            capture_output=True, text=True, check=True, cwd=Path(__file__).parent)
    ici = [check_domain(a, A_MOI) for a in lot]
    ecarts = [(a, x, y) for a, x, y in zip(lot, ici, json.loads(sortie.stdout)) if x != y]
    assert ecarts == []


def test_production_un_punycode_qu_aucun_registre_n_accepterait_est_illisible():
    for etiquette in ["ℌℌ", "ａｂｃ"]:
        puny = "xn--" + etiquette.encode("punycode").decode("ascii")
        assert host_of(puny + ".test") is None, etiquette
