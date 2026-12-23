import json
import time
import unicodedata

from n0 import MAX_PERIOD, MAX_STEPS, REPEATS, VOLATILE, check

# Aucun outil n'est appelé : les étapes sont des valeurs que check() lit.

MEME = "the same call keeps giving the same result, apart from colours, line ends and the values listed as volatile"
SUITE = "the same calls and results keep coming back, apart from colours, line ends and the values listed as volatile"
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
        ("2026-12-22T22:04:03Z ERROR down", "2026-12-23T01:00:00+01:00 ERROR down"),
        ("[22:04:03] ERROR down", "[22:05:41] ERROR down"),
        ("<object object at 0x79294bd8c1f0>", "<object object at 0x7d0b7c9801f0>"),
    ]
    for un, autre in paires:
        etapes = [recherche("x", un), recherche("x", autre), recherche("x", un)]
        assert check(etapes)["decision"] == "stop", un


# Le même échec, à la durée près. Jest, Vitest, Mocha, Gradle, Vite, npm, curl, wget et le shell :
# formats relevés sur de vraies sorties ; les autres d'après le format de l'outil.
MEME_ECHEC = {
    "Jest": ["Time:        0.412 s", "Time:        0.398 s", "Time:        0.405 s, estimated 1 s"],
    "go test": ["FAIL example.com/total 0.003s", "FAIL example.com/total 0.002s", "FAIL example.com/total 0.004s"],
    "go test, tabulations": ["--- FAIL: TestTotal (0.00s)\nFAIL\texample.com/total\t0.003s", "--- FAIL: TestTotal (0.01s)\nFAIL\texample.com/total\t0.012s", "--- FAIL: TestTotal (0.00s)\nFAIL\texample.com/total\t0.004s"],
    "Vitest": ["Duration  312ms", "Duration  298ms", "Duration  305ms"],
    "Vitest, sortie complète": [" ❯ total.test.mjs (1 test | 1 failed) 11ms\n   × total 10ms\n   Start at  22:41:00\n   Duration  466ms (transform 45%, tests 12%)", " ❯ total.test.mjs (1 test | 1 failed) 37ms\n   × total 24ms\n   Start at  22:41:03\n   Duration  276ms (tests 44%, transform 33%)", " ❯ total.test.mjs (1 test | 1 failed) 9ms\n   × total 8ms\n   Start at  22:41:06\n   Duration  1.20s (tests 40%, transform 30%)"],
    "RSpec": ["Finished in 0.00212 seconds", "Finished in 0.00198 seconds", "Finished in 0.00205 seconds"],
    "Maven": ["Time elapsed: 0.05 s", "Time elapsed: 0.041 s", "Time elapsed: 0.06 s"],
    "PHPUnit": ["Time: 00:00.012", "Time: 00:00.010", "Time: 00:00.014"],
    "curl": ["Connection timed out after 2002 milliseconds", "Connection timed out after 2004 milliseconds", "Connection timed out after 2002 milliseconds"],
    "Mocha": ["  1 passing (70ms)\n  1 failing", "  1 passing (65ms)\n  1 failing", "  1 passing (1s)\n  1 failing"],
    "Gradle": ["BUILD FAILED in 5s", "BUILD FAILED in 3s", "BUILD FAILED in 1m 2s"],
    "Cargo": ["test result: FAILED. 0 passed; 1 failed; finished in 0.00s", "test result: FAILED. 0 passed; 1 failed; finished in 0.01s", "test result: FAILED. 0 passed; 1 failed; finished in 0.02s"],
    "Vite": ["✓ built in 171ms", "✓ built in 75ms", "✓ built in 1.02s"],
    "npm": ["up to date in 2s", "up to date in 1s", "up to date in 900ms"],
    "shell": ["real\t0m0.013s", "real\t0m0.012s", "real\t0m1.200s"],
    "wget": ["--2026-12-22 22:41:00--  http://127.0.0.1:9/", "--2026-12-22 22:41:01--  http://127.0.0.1:9/", "--2026-12-22 22:41:02--  http://127.0.0.1:9/"],
    "valeur dans un objet": [{"exit_code": 1, "duration_ms": 412, "stdout": "FAIL\n1 failed in 0.42s\n"}, {"exit_code": 1, "duration_ms": 398, "stdout": "FAIL\n1 failed in 0.39s\n"}, {"exit_code": 1, "duration_ms": 405, "stdout": "FAIL\n1 failed in 0.40s\n"}],
}

MEME_ECHEC["pytest en couleur"] = [f"\x1b[31m\x1b[1m1 failed\x1b[0m\x1b[31m in 0.4{n}s\x1b[0m" for n in (2, 0, 9)]
MEME_ECHEC["Jest, ligne d'un test"] = [f"  ✕ total ({n} ms)" for n in (3, 4, 5)]
MEME_ECHEC["Cargo dans un journal"] = [f"2026-12-22 22:04:0{n} ERROR 1 failed; finished in 0.0{n}s" for n in (1, 2, 3)]
MEME_ECHEC["unittest"] = [f"F\n======\nFAIL: test_total\n\n------\nRan 1 test in {n}s\n\nFAILED (failures=1)\n" for n in ("0.018", "0.012", "0.018")]
MEME_ECHEC["journal"] = [f"2026-12-22 22:04:0{n} ERROR connection refused" for n in (1, 2, 3)]
MEME_ECHEC["pytest, aucun test"] = [f"no tests ran in 0.3{n}s" for n in (1, 2, 3)]
MEME_ECHEC["pytest, sous-tests"] = [f"1 failed, 2 subtests passed in 0.1{n}s" for n in (1, 2, 3)]
MEME_ECHEC["npm, retrait"] = [f"removed 1 package, and audited 12 packages in {n}s" for n in (2, 1, 3)]
MEME_ECHEC["npm, changement"] = [f"changed 1 package, and audited 13 packages in {n}s" for n in (2, 1, 3)]
MEME_ECHEC["npm, installation"] = [f"added 12 packages, and audited 13 packages in {n}s" for n in (2, 1, 3)]

# Des résultats qui avancent : aucun ne doit être pris pour une répétition.
PROGRES = {
    "compte à rebours": ["pending, ready in 45s", "pending, ready in 30s", "pending, ready in 15s"],
    "date au milieu": ["importing, last row dated 2026-12-20 10:00:00", "importing, last row dated 2026-12-21 10:00:00", "importing, last row dated 2026-12-22 10:00:00"],
    "heure au milieu": ["copied up to 08:00:00", "copied up to 12:00:00", "copied up to 16:00:00"],
    "date seule": ["2026-12-20 10:00:00", "2026-12-21 10:00:00", "2026-12-22 10:00:00"],
    "ligne datée sans niveau": ["2026-12-20 10:00:00 imported", "2026-12-21 10:00:00 imported", "2026-12-22 10:00:00 imported"],
    "réessai annoncé": ["retry after 45s", "retry after 30s", "retry after 15s"],
    "fin annoncée": ["will be done in 45s", "will be done in 30s", "will be done in 15s"],
    "temps restant": ["Time remaining: 45 s", "Time remaining: 30 s", "Time remaining: 15 s"],
    "file d’attente": [{"id": "123e4567-e89b-12d3-a456-426614174000", "state": "open"}, {"id": "123e4567-e89b-12d3-a456-426614174001", "state": "open"}, {"id": "123e4567-e89b-12d3-a456-426614174002", "state": "open"}],
    "lecture en mémoire": ["read block at 0x1000", "read block at 0x2000", "read block at 0x3000"],
    "échecs qui diminuent": ["3 failed in 0.42s", "2 failed in 0.42s", "1 failed in 0.42s"],
    "créneaux": ["Time: 08:00", "Time: 08:30", "Time: 09:00"],
    "position audio": ["transcribed up to 00:01:10.500", "transcribed up to 00:02:10.500", "transcribed up to 00:03:10.500"],
    "copie en secondes": ["ok, 45s left", "ok, 30s left", "ok, 15s left"],
    "étapes finies": ["Finished step 1 in 1.2s", "Finished step 2 in 1.1s", "Finished step 3 in 1.3s"],
    "octets reçus": ["timed out after 2002 milliseconds with 0 bytes received", "timed out after 2001 milliseconds with 512 bytes received", "timed out after 2003 milliseconds with 900 bytes received"],
    "page suivante": [{"next": "?after=2026-12-20T10:00:00Z", "rows": 50}, {"next": "?after=2026-12-21T10:00:00Z", "rows": 50}, {"next": "?after=2026-12-22T10:00:00Z", "rows": 50}],
    "journal, étapes": ["2026-12-22 22:04:03 INFO step 1", "2026-12-22 22:04:04 INFO step 2", "2026-12-22 22:04:05 INFO step 3"],
    "température": ["21.5", "21.7", "22.0"],
    "pourcentage de déploiement": ["rollout 1 of 3 updated", "rollout 2 of 3 updated", "rollout 3 of 3 updated"],
    "délai mesuré": ["latency 120 ms", "latency 80 ms", "latency 40 ms"],
    "clé suivante": ["running, 45s remaining", "running, 30s remaining", "running, 15s remaining"],
}
PROGRES["file, compte à rebours"] = [f"added to queue, starts in {n}s" for n in (45, 30, 15)]
PROGRES["prochain contrôle"] = [f"up to date, next check in {n}s" for n in (45, 30, 15)]
PROGRES["npm, puis autre chose"] = [f"changed 3 packages, {n} left" for n in (3, 2, 1)]
PROGRES["deux lignes"] = [f"Finished copying\nnext in {n}.5s" for n in (45, 30, 15)]


def formes_json(valeur):
    """Le même résultat, rendu en chaîne JSON comme le font LangGraph et FastMCP, puis dans un bloc de texte."""
    objet = {"exit_code": 1, "stderr": valeur}
    return [json.dumps(objet), json.dumps(objet, indent=2, ensure_ascii=False), json.dumps([valeur]) + "\n", json.dumps(json.dumps(valeur)),
            {"type": "text", "text": json.dumps(objet)}, json.dumps([{"type": "text", "text": json.dumps(objet)}])]


def test_une_chaine_json_donne_la_meme_decision_que_le_texte():
    for attendu, series in ((3, MEME_ECHEC), (None, PROGRES)):
        for nom, suite in series.items():
            for forme in zip(*(formes_json(r) for r in suite), strict=True):
                assert premier_arret([recherche("x", r) for r in forme]) == attendu, (nom, forme[0])
    # Un nombre que sa clé nomme est effacé ; une clé, ou un grand nombre, ne l'est pas.
    assert premier_arret([recherche("x", f'{{"code":1,"duration_ms":{n}}}') for n in (412, 398, 405)]) == 3
    assert premier_arret([recherche("x", f'{{"Finished in 1.{n}s":1}}') for n in (1, 2, 3)]) is None
    assert premier_arret([recherche("x", f'{{"id":900719925474099{n}}}') for n in (3, 4, 5)]) is None


def test_un_texte_entre_crochets_qui_nest_pas_du_json_est_lu_comme_un_texte():
    for suite in ([f'[22:04:0{n}] ERROR down {{"code": 1}}' for n in (1, 2, 3)], [f'{{"a": "x\\q", 1 failed in 0.{n}s }}' for n in (1, 2, 3)]):
        assert premier_arret([recherche("x", r) for r in suite]) == 3, suite


def test_limite_du_json_au_milieu_dun_texte_cache_la_boucle():
    suite = [f'Result: {{"stderr": "Ran 1 test in 0.01{n}s\\n"}}' for n in (1, 2, 3)]
    assert check([recherche("x", r) for r in suite])["reason"] == RIEN
    assert check([recherche("x", r.removeprefix("Result: ")) for r in suite])["reason"] == MEME


def lignes(valeur, fin):
    """La même valeur, avec une autre fin de ligne."""
    if isinstance(valeur, dict):
        return {nom: lignes(v, fin) for nom, v in valeur.items()}
    return (valeur + "\n").replace("\n", fin) if isinstance(valeur, str) else valeur


def test_les_fins_de_ligne_ne_changent_rien():
    """Docstring : \\r\\n d'une sortie Windows, \\r seul ou séparateur Unicode."""
    for fin in ("\r\n", "\r", chr(0x2028), chr(0x2029)):
        for outil, suite in MEME_ECHEC.items():
            assert premier_arret([recherche("x", lignes(r, fin)) for r in suite]) == 3, (outil, fin)
        for cas, suite in PROGRES.items():
            assert premier_arret([recherche("x", lignes(r, fin)) for r in suite]) is None, (cas, fin)
    for suite in ([f"FAIL\texample.com/total\t0.00{n}s\r\n" for n in (1, 2, 3)], [f"  ✕ total ({n} ms)\r\n" for n in (3, 4, 5)],
                  ["a\r\nb", "a\nb", "\x1b[31ma\x1b[0m\nb"]):
        assert premier_arret([recherche("x", r) for r in suite]) == 3, suite


def test_les_deux_langages_lisent_les_memes_lettres():
    """Une lettre accentuée ou un emoji devant le bilan d'un outil : même décision en Python et en JavaScript."""
    for debut, rang in (("é ", 3), ("🎉🎉🎉 ", 3), ("abc ", None)):
        assert premier_arret([recherche("x", f"{debut}Finished in 1.{n}s") for n in (1, 2, 3)]) == rang, debut


def test_le_meme_echec_a_la_duree_pres_est_arrete_a_la_troisieme():
    for outil, suite in MEME_ECHEC.items():
        assert premier_arret([recherche("x", r) for r in suite]) == 3, outil
        # La même sortie, rendue par un outil qui répond un objet.
        assert premier_arret([recherche("x", {"code": 1, "stdout": r}) for r in suite]) == 3, outil


def test_un_progres_date_ou_minute_continue():
    for cas, suite in PROGRES.items():
        assert premier_arret([recherche("x", r) for r in suite]) is None, cas
        assert premier_arret([recherche("x", {"code": 0, "stdout": r}) for r in suite]) is None, cas


def test_limite_une_ligne_de_journal_dont_seule_lheure_avance_est_arretee():
    etapes = [recherche("x", f"{h}:00:00 INFO row imported") for h in (10, 11, 12)]
    assert check(etapes)["reason"] == MEME
    assert check(etapes, patience={"search": 20})["decision"] == "continue"
    assert check(etapes, volatile=VOLATILE[1:])["decision"] == "continue"


def test_limite_une_valeur_inconnue_cache_la_boucle_jusqua_ce_que_son_motif_soit_ajoute():
    for motif, suite in [(r"req_[0-9a-f]+", [f"503, request id req_{n}" for n in ("704bb5", "76fcbc", "9a01de")]),
                         (r'("timestamp": ")[^"]+', [f'{{"timestamp": "2026-12-22T22:04:0{n}Z", "error": "down"}}' for n in (3, 4, 5)])]:
        etapes = [recherche("x", r) for r in suite]
        assert check(etapes)["reason"] == RIEN
        assert check(etapes, volatile=[*VOLATILE, motif])["reason"] == MEME
    # Sans aucun motif, seule l'égalité stricte compte.
    assert check([recherche("x")] * 3, volatile=[])["reason"] == MEME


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
    for hostile in ("ok " * 100_000, "✓" + " " * 200_000, " " * 200_000, "Finished in " * 50_000, "10:00:00 " * 50_000,
                    "1" * 200_000, "Time: " + "1" * 200_000, "added " * 50_000 + " in " * 50_000):
        # Trois fins différentes : l'égalité brute ne suffit pas, chaque motif est exécuté.
        for forme in (str, lambda texte: json.dumps([texte])):
            assert check([pas("read", {}, forme(f"{hostile} fin {n}")) for n in "abc"])["reason"] == RIEN
    for brut in ('{"' + '\\"' * 100_000, "[" + '"a' * 100_000, '{"a": "' + "\\\\" * 100_000, "{" * 200_000, '["' + "a" * 1_000_000):
        assert check([pas("read", {}, f"{brut}{n}}}") for n in "abc"])["reason"] == RIEN
    assert time.perf_counter() - debut < 120


def test_production_valeurs_aux_limites_du_plafond():
    etapes = [pas("q", {"i": i}) for i in range(MAX_STEPS)]
    assert check(etapes[:-1])["decision"] == "continue"
    assert check(etapes)["reason"] == PLAFOND
    assert check(etapes[:2], max_steps=2)["reason"] == PLAFOND
    assert check([recherche("x")] * 2)["decision"] == "continue"
