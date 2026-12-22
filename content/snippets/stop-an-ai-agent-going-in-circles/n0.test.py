import time
import unicodedata

from n0 import MAX_PERIOD, MAX_STEPS, REPEATS, check

# Aucun outil n'est appelé : les étapes sont des valeurs que check() lit.

MEME = "the same call gave the same result again and again"
SUITE = "the same sequence of calls and results keeps coming back"
PLAFOND = "the step cap is reached"
RIEN = "no repeat long enough at the end of the run"
VIDE = "there is no step yet"
ILLISIBLE = "a step cannot be read"


def pas(tool, args=None, result=""):
    return {"tool": tool, "args": args, "result": result}


def premier_arret(etapes, fonction=check):
    """Rejoue le travail étape par étape et rend le rang du premier arrêt."""
    for rang in range(1, len(etapes) + 1):
        if fonction(etapes[:rang])["decision"] == "stop":
            return rang
    return None


def recherche(texte, resultat="no result"):
    return pas("search", {"query": texte}, resultat)


REFORMULEES = ["refund policy", "policy for refunds", "refunds rules", "how to refund", "money back"]


# --- Point de rupture -------------------------------------------------------


def test_point_de_rupture_une_recherche_reformulee_nest_arretee_que_par_le_plafond():
    etapes = [recherche(REFORMULEES[i % 2] + " " * (i // 2)) for i in range(MAX_STEPS)]
    assert check(etapes[:2]) == {"decision": "continue", "reason": RIEN, "cycle": None, "repeats": None}
    assert premier_arret(etapes) == MAX_STEPS == 50
    assert check(etapes)["reason"] == PLAFOND
    assert premier_arret([recherche(t) for t in REFORMULEES]) is None


def test_point_de_rupture_un_numero_de_requete_dans_lerreur_cache_la_boucle():
    etapes = [recherche("refund policy", f"503, request id req_{n}") for n in ("704bb5", "76fcbc", "9a01de")]
    assert premier_arret(etapes) is None


def test_point_de_rupture_temoin_la_meme_recherche_est_arretee_a_la_troisieme():
    etapes = [recherche("refund policy")] * 10
    assert premier_arret(etapes) == REPEATS == 3
    assert check(etapes[:3]) == {"decision": "stop", "reason": MEME, "cycle": 1, "repeats": 3}


def test_limite_une_etape_differente_entre_deux_repetitions_cache_la_boucle():
    a = recherche("refund policy")
    autres = [pas("note", {"n": i}, "ok") for i in range(3)]
    assert premier_arret([a, a, autres[0], a, a, autres[1], a, a, autres[2]]) is None


# --- Verdict : le plafond seul contre les deux règles ------------------------


def plafond_seul(etapes):
    return {"decision": "stop" if len(etapes) >= MAX_STEPS else "continue"}


def appels_seuls(etapes):
    """L'autre raccourci : comparer les appels sans regarder les résultats."""
    return check([{**e, "result": ""} for e in etapes])


def test_verdict_la_boucle_arretee_bien_avant_le_plafond():
    etapes = [recherche("refund policy")] * MAX_STEPS
    assert premier_arret(etapes, plafond_seul) == 50
    assert premier_arret(etapes) == 3


def test_verdict_une_attente_qui_avance_passe_ici_pas_en_comparant_les_appels():
    etapes = [pas("job_status", {"id": 7}, f"running, {p}%") for p in (10, 40, 70, 90)]
    assert premier_arret(etapes) is None
    assert premier_arret(etapes, appels_seuls) == 3


# --- Réessai légitime --------------------------------------------------------


def test_deux_echecs_puis_une_reussite_passent():
    echec = pas("fetch", {"url": "/orders"}, "timeout")
    assert premier_arret([echec, echec, pas("fetch", {"url": "/orders"}, "200 OK")]) is None


def test_trois_echecs_identiques_sont_arretes_sauf_patience_declaree():
    echec = pas("fetch", {"url": "/orders"}, "timeout")
    assert check([echec] * 3)["reason"] == MEME
    assert check([echec] * 3, patience={"fetch": 5})["decision"] == "continue"
    assert check([echec] * 5, patience={"fetch": 5}) == {"decision": "stop", "reason": MEME, "cycle": 1, "repeats": 5}


def test_attente_declaree_dans_un_cycle():
    tour = [pas("sleep", {"s": 5}), pas("job_status", {"id": 7}, "pending")]
    assert check(tour * 3)["reason"] == SUITE
    assert premier_arret(tour * 10, lambda e: check(e, patience={"job_status": 30})) is None


def test_un_outil_qui_repond_ok_a_une_action_repetee_est_arrete_sans_patience():
    descente = [pas("scroll", {"by": "page"}, "ok")] * 4
    assert premier_arret(descente) == 3
    assert premier_arret(descente, lambda e: check(e, patience={"scroll": 20})) is None


# --- Cycles ------------------------------------------------------------------


def test_cycle_de_deux_etapes_modifier_puis_tester():
    tour = [pas("edit", {"file": "total.py"}, "saved"), pas("run", {"cmd": "pytest"}, "1 failed in 0.42s")]
    autre = [tour[0], pas("run", {"cmd": "pytest"}, "1 failed in 0.39s")]
    etapes = tour + autre + tour
    assert premier_arret(etapes) == 6
    assert check(etapes) == {"decision": "stop", "reason": SUITE, "cycle": 2, "repeats": 3}


def test_limite_de_longueur_de_cycle():
    def tour(n):
        return [pas(f"outil{i}", {}, "x") for i in range(n)]

    assert check(tour(MAX_PERIOD) * 3)["cycle"] == MAX_PERIOD == 5
    assert check(tour(MAX_PERIOD + 1) * 3)["decision"] == "continue"


# --- Ce qui change sans rien signifier ---------------------------------------


def test_les_valeurs_volatiles_sont_effacees():
    paires = [
        ("1 failed in 0.42s", "1 failed in 12s"),
        ("duration_ms: 0.741333", "duration_ms: 1.098846"),
        ("# duration_ms 35.317731", "# duration_ms 51.165464"),
        ("ok (1.2ms)", "ok (3ms)"),
        ("2026-12-22 22:04:03,445 connection refused", "2026-12-22 22:04:04,592 connection refused"),
        ("2026-12-22T22:04:03Z down", "2026-12-23T01:00:00+01:00 down"),
        ("[22:04:03] down", "[22:05:41] down"),
        ("<object object at 0x79294bd8c1f0>", "<object object at 0x7d0b7c9801f0>"),
        ("error 123e4567-e89b-12d3-a456-426614174000", "error 00000000-0000-0000-0000-000000000000"),
    ]
    for un, autre in paires:
        etapes = [recherche("x", un), recherche("x", autre), recherche("x", un)]
        assert check(etapes)["decision"] == "stop", un


def test_les_valeurs_qui_disent_un_progres_restent():
    for suite in (["1 failed", "2 failed", "3 failed"], ["page 1", "page 2", "page 3"],
                  ["balance 0x1f", "balance 0x2f", "balance 0x3f"], ["45%", "46%", "47%"]):
        assert premier_arret([recherche("x", r) for r in suite]) is None, suite


# --- Production --------------------------------------------------------------


def test_production_entree_vide():
    for vide in ([], None):
        assert check(vide) == {"decision": "continue", "reason": VIDE, "cycle": None, "repeats": None}


def test_production_lordre_des_cles_ne_change_pas_lappel():
    a = pas("q", {"a": 1, "b": 2}, {"x": 1, "y": 2})
    b = pas("q", {"b": 2, "a": 1}, {"y": 2, "x": 1})
    assert check([a, b, a])["decision"] == "stop"


def test_production_encodage_une_forme_decomposee_est_un_autre_appel():
    etapes = [recherche(unicodedata.normalize(f, "café\xa0👍")) for f in ("NFC", "NFD", "NFC")]
    assert premier_arret(etapes) is None
    invisibles = chr(0xFEFF) + "café" + chr(0x200B) + " 👍"
    assert premier_arret([recherche(invisibles)] * 3) == 3


def test_production_etape_illisible_arrete_et_le_dit():
    boucle = {}
    boucle["soi"] = boucle
    for mauvais in (None, "texte", {"args": {}}, {"tool": 3}, pas("q", boucle)):
        assert check([mauvais] * 3) == {"decision": "stop", "reason": ILLISIBLE, "cycle": None, "repeats": None}


def test_production_tres_grande_entree():
    etapes = [pas("q", {"i": i}, "r") for i in range(100_000)]
    gros = pas("read", {}, ("0" * 50 + " in " + "1" * 50 + " (") * 20_000)
    debut = time.perf_counter()
    assert check(etapes)["reason"] == PLAFOND
    assert check([gros] * 3)["reason"] == MEME
    assert time.perf_counter() - debut < 5


def test_production_valeurs_aux_limites_du_plafond():
    etapes = [pas("q", {"i": i}) for i in range(MAX_STEPS)]
    assert check(etapes[:-1])["decision"] == "continue"
    assert check(etapes)["reason"] == PLAFOND
    assert check(etapes[:2], max_steps=2)["reason"] == PLAFOND
    assert check([recherche("x")] * 2)["decision"] == "continue"
