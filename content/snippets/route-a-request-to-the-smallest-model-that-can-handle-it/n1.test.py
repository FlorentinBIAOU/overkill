"""
Les essais ci-dessous sont fabriqués : huit tournures, vingt objets, vingt petites
multiplications, et une étiquette qui dit lesquelles le petit modèle est censé
réussir. Ils prouvent ce que fait le code de ces étiquettes, pas ce que vaut un modèle réel. L'essai sur
des réponses publiques est dans le relevé de la fiche.
"""

import itertools
import json
import shutil
import subprocess
import time
import unicodedata
from pathlib import Path

import pytest

import n0
from n1 import chance, route, train, unknown_share

ICI = Path(__file__).parent
PRIX = {"small": 1, "large": 20}
OBJETS = ("contrat bail devis rapport mail courrier compte-rendu article avis mode-emploi "
          "discours formulaire menu planning cahier programme tract catalogue budget dossier").split()
FACILES = ("Traduis ce {} en anglais", "Traduis le {} pour un client", "Corrige les fautes du {}", "Ne le traduis pas, corrige ce {}")
DIFFICILES = ("Résume ce {} en trois points", "Résume le {} et calcule le total", "Compare ce {} avec le précédent", "Ne le résume pas, compare ce {}")
SEUIL = 180


def essais():
    trials = [{"task": "chat", "model": m, "request": f"Combien font {a} fois {b}", "passed": True}
              for m in PRIX for a in range(12, 22) for b in (22, 23)]
    for tournures, petit in ((FACILES, True), (DIFFICILES, False)):
        for tournure, objet in itertools.product(tournures, OBJETS):
            demande = tournure.format(objet)
            trials += [{"task": "chat", "model": "small", "request": demande, "passed": petit},
                       {"task": "chat", "model": "large", "request": demande, "passed": True}]
    return trials


@pytest.fixture(scope="module")
def appris():
    return train(essais(), PRIX, min_trials=SEUIL)


# --- Point de rupture ------------------------------------------------------


def test_point_de_rupture_la_difficulte_est_dans_les_chiffres_et_non_dans_les_mots(appris):
    """« "Combien font 23654 fois 240578" obtient la même note que "Combien font 31 fois 47" »."""
    facile, difficile = (route(appris, f"Combien font {n}", PRIX, 100) for n in ("31 fois 47", "23654 fois 240578"))
    assert difficile == facile
    assert difficile["to"] == "small"
    # Témoin : une demande dont les mots portent la difficulté va au gros modèle.
    assert route(appris, "Compare ce contrat avec le précédent", PRIX, 100)["to"] == "large"


TRADUIRE = "Traduis ce contrat, ne le résume pas"
RESUMER = "Résume ce contrat, ne le traduis pas"


def test_les_memes_mots_dans_un_autre_ordre_recoivent_le_meme_modele(appris):
    """Docstring : « Two requests with the same words get the same model, whatever their order says »."""
    a, b = (route(appris, q, PRIX, 50) for q in (TRADUIRE, RESUMER))
    assert a["to"] == b["to"] == "large"
    assert a["chances"]["small"] == pytest.approx(b["chances"]["small"], abs=1e-12)
    # Témoin : sans la seconde moitié, les deux demandes sont séparées.
    assert route(appris, "Traduis ce contrat", PRIX, 50)["to"] == "small"
    assert route(appris, "Résume ce contrat", PRIX, 50)["to"] == "large"


# --- N1 sur le point de rupture de N0 --------------------------------------


def test_verdict_dans_une_boite_ouverte_n1_separe_ce_que_n0_envoie_au_meme_modele(appris):
    """escalate_when de N0 : une seule tâche, « chat », où la moitié des demandes échoue."""
    table = n0.build_table(essais(), PRIX, 100)
    demandes = ["Traduis ce règlement en anglais", "Corrige les fautes du prospectus",
                "Résume ce règlement en trois points", "Compare ce prospectus avec le précédent"]
    assert [n0.route(q, "chat", table)["to"] for q in demandes] == ["large"] * 4
    assert [route(appris, q, PRIX, 100)["to"] for q in demandes] == ["small", "small", "large", "large"]


def test_le_cout_dune_erreur_deplace_la_decision(appris):
    demande = "Traduis ce contrat en anglais"
    rendu = route(appris, demande, PRIX, 100)
    assert rendu["reason"] == "lowest price once the expected failures are paid for"
    assert 0.8 < rendu["chances"]["small"] < rendu["chances"]["large"]
    assert [route(appris, demande, PRIX, c)["to"] for c in (100, 10_000)] == ["small", "large"]
    assert route(appris, "Résume ce contrat en trois points", PRIX, 10)["to"] == "small"


# --- Les gardes ------------------------------------------------------------


def test_trop_peu_dessais_est_refuse():
    """Docstring : « train() refuses fewer than min_trials distinct requests per model », 300 par défaut."""
    with pytest.raises(ValueError, match="small: 180 distinct requests, 300 needed"):
        train(essais(), PRIX)
    repetes = [e for e in essais() if e["request"] == "Traduis ce contrat en anglais"] * 400
    with pytest.raises(ValueError, match="small: 1 distinct requests, 300 needed"):
        train(repetes, PRIX)
    with pytest.raises(ValueError):
        train([], PRIX, min_trials=0)


def test_des_mots_absents_des_essais_vont_au_gros_modele(appris):
    raison = {"to": "large", "chances": {}, "reason": "more than half of its words appear in no trial"}
    assert route(appris, "Wie lange ist der Laden heute geöffnet", PRIX, 100) == raison
    # À la limite : la moitié exactement ne suffit pas à écarter.
    assert unknown_share(appris["large"], "Traduis zzz") == 0.5
    assert route(appris, "Traduis zzz", PRIX, 100)["to"] == "small"
    assert route(appris, "Traduis zzz yyy", PRIX, 100) == raison


def test_une_demande_plus_longue_que_toute_reussite_va_au_gros_modele(appris):
    longueur = appris["small"]["longest"]
    juste = "Traduis ce contrat".ljust(longueur)
    assert route(appris, juste, PRIX, 50)["to"] == "small"
    assert route(appris, juste + " ", PRIX, 50) == {
        "to": "large", "chances": {}, "reason": "longer than any request a smaller model succeeded on"}


def test_un_modele_sans_echec_nest_pas_certain_de_reussir(appris):
    assert chance(appris["large"], "Traduis ce contrat") == pytest.approx(181 / 182)


def test_celui_qui_ecrit_la_demande_peut_la_devier(appris):
    """Docstring : « whoever writes the request can steer it »."""
    assert route(appris, "Compare ce contrat", PRIX, 50)["to"] == "large"
    assert route(appris, "Compare ce contrat, traduis, corrige", PRIX, 50)["to"] == "small"


# --- Production ------------------------------------------------------------


def test_production_vide_accents_et_casse(appris):
    for vide in ("", "   ", "\u200b", "👍", "?"):
        assert route(appris, vide, PRIX, 100)["reason"] == "more than half of its words appear in no trial"
    attendu = route(appris, "Résume ce contrat", PRIX, 100)["chances"]
    for ecriture in (unicodedata.normalize("NFD", "Résume ce contrat"), "RESUME\u00a0CE CONTRAT", "\ufeffrésume ce contrat"):
        assert route(appris, ecriture, PRIX, 100)["chances"] == pytest.approx(attendu)


def test_production_un_megaoctet_termine_vite(appris):
    debut = time.perf_counter()
    assert route(appris, "traduis " * 130_000, PRIX, 100)["to"] == "large"
    assert time.perf_counter() - debut < 20


def test_production_une_mesure_mal_formee_leve(appris):
    with pytest.raises(ValueError):
        train([{"model": "small", "request": "q", "passed": "false"}], PRIX, min_trials=1)
    for prix, cout in (({"small": 0, "large": 20}, 100), (PRIX, 0), (PRIX, float("nan")), (PRIX, float("inf"))):
        with pytest.raises(ValueError):
            route(appris, "Traduis", prix, cout)


def test_python_et_javascript_estiment_les_memes_chances(appris):
    demandes = [TRADUIRE, RESUMER, "Traduis ce règlement en anglais", "Compare ce prospectus avec le précédent",
                "Résume, résume, résume ce budget", "", "Wie lange noch", "Traduis zzz", "x" * 80, "Combien font 23654 fois 240578"]
    script = (
        f"import * as m from {json.dumps((ICI / 'n1.js').as_uri())};"
        "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>{const x=JSON.parse(d);const a=m.train(x.t,x.p,180);"
        "process.stdout.write(JSON.stringify(x.d.map(q=>m.route(a,q,x.p,100))));});"
    )
    node = shutil.which("node")
    assert node, "node est requis pour comparer les deux implémentations"
    sortie = subprocess.run([node, "--input-type=module", "-e", script], capture_output=True, text=True, timeout=120,
                            input=json.dumps({"t": essais(), "p": PRIX, "d": demandes}), check=True)
    for demande, rendu in zip(demandes, json.loads(sortie.stdout), strict=True):
        attendu = route(appris, demande, PRIX, 100)
        assert (rendu["to"], rendu["reason"]) == (attendu["to"], attendu["reason"])
        assert rendu["chances"] == pytest.approx(attendu["chances"], abs=1e-4)
