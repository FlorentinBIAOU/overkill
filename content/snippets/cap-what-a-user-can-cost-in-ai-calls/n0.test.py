import json
import shutil
import sqlite3
import subprocess
import threading
import time
import unicodedata
from pathlib import Path

import pytest

from n0 import MAX_AMOUNT, open_ledger, reserve, settle, spent_or_held, worst_case

ICI = Path(__file__).parent
HELD = "the estimate is now held"
NO_ROOM = "the estimate does not fit in what is left of the cap"
USED = "this call id was already used, nothing more is held"
REPLACED = "the hold was replaced by the billed amount"
ABOVE = "the billed amount is above the amount that was held"
AGAIN = "this call was already settled, the first amount stays"
UNKNOWN = "no hold exists for this call id"


def ledger():
    return open_ledger(":memory:")


def at_once(path, count, work):
    """Run `work(db, i)` in `count` threads released together, one connection each."""
    open_ledger(path).close()
    gate, out = threading.Barrier(count), [None] * count

    def run(i):
        db = open_ledger(path)
        gate.wait()
        out[i] = work(db, i)
        db.close()

    threads = [threading.Thread(target=run, args=(i,)) for i in range(count)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return out


def burst(path, estimate, billed=40):
    """Ten calls launched together under a cap of 100, each billed `billed`."""
    answers = at_once(path, 10, lambda db, i: reserve(db, "u", f"c{i}", estimate, 100))
    db = open_ledger(path)
    for i, answer in enumerate(answers):
        if answer["allowed"]:
            settle(db, f"c{i}", billed)
    return sum(a["allowed"] for a in answers), spent_or_held(db, "u")


def test_point_de_rupture_une_reservation_trop_basse_laisse_depasser(tmp_path):
    """10 reserves pour 40 factures : dix appels passent sous 100 et le portent a 400."""
    assert burst(str(tmp_path / "bas.db"), 10) == (10, "400")


def test_point_de_rupture_temoin_au_pire_cas_deux_passent(tmp_path):
    """Reserves a 40 : deux passent et la depense reste a 80."""
    assert burst(str(tmp_path / "haut.db"), 40) == (2, "80")


def test_appels_simultanes_le_plafond_n_est_pas_depasse(tmp_path):
    path = str(tmp_path / "l.db")
    answers = at_once(path, 20, lambda db, i: reserve(db, "u", f"c{i}", 10, 100))
    assert sum(a["allowed"] for a in answers) == 10
    assert {a["reason"] for a in answers} == {HELD, NO_ROOM}
    assert spent_or_held(open_ledger(path), "u") == "100"


def test_scenario_lire_puis_ecrire_laisse_passer_tous_les_appels():
    """Le temoin du besoin : verifier la depense enregistree, appeler, puis ecrire."""
    spent, gate, passed = [0], threading.Barrier(20), []

    def naive():
        if spent[0] + 10 <= 100:
            gate.wait()  # every call has checked before any of them records
            passed.append(1)
            spent[0] += 10

    threads = [threading.Thread(target=naive) for _ in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert len(passed) == 20


def test_le_meme_appel_rejoue_en_parallele_n_est_reserve_qu_une_fois(tmp_path):
    path = str(tmp_path / "l.db")
    answers = at_once(path, 10, lambda db, i: reserve(db, "u", "c", 10, 100))
    assert sum(a["allowed"] for a in answers) == 1
    assert {a["reason"] for a in answers} == {HELD, USED}
    assert spent_or_held(open_ledger(path), "u") == "10"


def test_reserver_puis_regler_au_montant_facture():
    db = ledger()
    assert reserve(db, "u", "c", "795", "2000000") == {"allowed": True, "remaining": "1999205", "reason": HELD}
    assert settle(db, "c", 312) == {"settled": True, "reason": REPLACED}
    assert spent_or_held(db, "u") == "312"
    assert settle(db, "c", 999) == {"settled": False, "reason": AGAIN}
    assert spent_or_held(db, "u") == "312"
    assert reserve(db, "u", "c", 795, 2000000) == {"allowed": False, "remaining": "1999688", "reason": USED}
    assert settle(db, "nope", 1) == {"settled": False, "reason": UNKNOWN}


def test_une_facture_au_dessus_de_la_reservation_est_enregistree_et_dite():
    db = ledger()
    reserve(db, "u", "c", 10, 100)
    assert settle(db, "c", 130) == {"settled": True, "reason": ABOVE}
    assert reserve(db, "u", "d", 1, 100) == {"allowed": False, "remaining": "-30", "reason": NO_ROOM}


def test_une_reservation_jamais_reglee_reste_retenue_et_zero_la_libere():
    db = ledger()
    reserve(db, "u", "c", 100, 100)
    assert reserve(db, "u", "d", 1, 100)["allowed"] is False
    settle(db, "c", 0)
    assert reserve(db, "u", "e", 100, 100)["allowed"] is True


def test_la_periode_dans_la_cle_ouvre_un_budget_neuf():
    db = ledger()
    assert reserve(db, "u42:2026-12", "a", 100, 100)["allowed"] is True
    assert reserve(db, "u42:2027-01", "b", 100, 100)["allowed"] is True


def test_le_pire_cas_arrondit_une_fois_apres_la_somme():
    assert worst_case(1200, 1024, "150000", "600000") == "795"
    assert worst_case(1, 1, "400000", "400000") == "1"
    assert worst_case(0, 0, "400000", "400000") == "0"


@pytest.mark.parametrize("bad", [0.0123, 10.0, "12,500", "1.5", "-1", -1, "", None, True,
                                 chr(0x661) + chr(0x662), " 12", MAX_AMOUNT + 1, "9" * 5000])
def test_production_un_montant_qui_n_est_pas_un_entier_est_refuse(bad):
    db = ledger()
    with pytest.raises(ValueError):
        reserve(db, "u", "c", bad, 100)
    with pytest.raises(ValueError):
        settle(db, "c", bad)
    assert spent_or_held(db, "u") == "0"


def test_production_valeurs_aux_limites():
    db = ledger()
    assert reserve(db, "u", "a", 101, 100)["allowed"] is False
    assert reserve(db, "u", "b", 100, 100) == {"allowed": True, "remaining": "0", "reason": HELD}
    assert reserve(db, "u", "c", 1, 100)["allowed"] is False
    assert reserve(db, "v", "d", 1, 0)["allowed"] is False
    assert reserve(db, "w", "e", MAX_AMOUNT, MAX_AMOUNT)["allowed"] is True
    assert spent_or_held(db, "w") == "1000000000000000"
    with pytest.raises(ValueError):
        reserve(db, "u", "f", 0, 100)


def test_production_entree_vide_et_identifiants_trop_longs():
    db = ledger()
    for user, call in (("", "c"), ("u", ""), ("u" * 201, "c"), (None, "c")):
        with pytest.raises(ValueError):
            reserve(db, user, call, 1, 100)
    assert spent_or_held(db, "personne") == "0"


def test_production_deux_ecritures_d_un_identifiant_font_deux_budgets():
    """Accents composes ou decomposes, largeur nulle : passez l'identifiant interne."""
    db = ledger()
    users = ["zoé", unicodedata.normalize("NFD", "zoé"), "zoé" + chr(0x200B), "Zoé", "🙂"]
    for i, user in enumerate(users):
        assert reserve(db, user, f"c{i}", 100, 100)["allowed"] is True


def test_production_un_identifiant_hostile_reste_une_donnee():
    db = ledger()
    hostile = "u'; DROP TABLE account; --"
    assert reserve(db, hostile, hostile, 10, 100)["allowed"] is True
    assert spent_or_held(db, hostile) == "10"


def test_production_base_verrouillee_leve_et_ne_reserve_rien(tmp_path):
    path = str(tmp_path / "l.db")
    db, other = open_ledger(path), open_ledger(path)
    db.execute("PRAGMA busy_timeout = 50")
    other.execute("BEGIN IMMEDIATE")
    with pytest.raises(sqlite3.OperationalError):
        reserve(db, "u", "c", 10, 100)
    other.execute("ROLLBACK")
    assert spent_or_held(db, "u") == "0"


def test_production_grand_volume():
    db = ledger()
    start = time.perf_counter()
    for i in range(20000):
        reserve(db, "u", f"c{i}", 1, 10000)
    assert spent_or_held(db, "u") == "10000"
    assert time.perf_counter() - start < 30


@pytest.mark.skipif(shutil.which("node") is None, reason="node absent")
def test_parite_les_deux_langages_repondent_pareil():
    steps = [["reserve", "u", "a", "795", "1000"], ["reserve", "u", "b", 300, 1000], ["settle", "a", 312],
             ["settle", "a", 1], ["reserve", "u", "a", 1, 1000], ["reserve", "u", "b", 300, 1000],
             ["settle", "b", 900], ["settle", "z", 1], ["reserve", "u", "c", 1, 1000]]
    db = ledger()
    calls = {"reserve": reserve, "settle": settle}
    here = [calls[step[0]](db, *step[1:]) for step in steps]
    code = (f"import * as m from {json.dumps((ICI / 'n0.js').as_uri())};"
            "const db = m.openLedger(':memory:');"
            f"console.log(JSON.stringify({json.dumps(steps)}.map(([f, ...a]) => m[f](db, ...a))));")
    there = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, check=True)
    assert json.loads(there.stdout) == here
