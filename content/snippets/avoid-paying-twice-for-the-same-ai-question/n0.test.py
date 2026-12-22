import json
import shutil
import sqlite3
import subprocess
import threading
import time
import unicodedata
from datetime import date
from pathlib import Path

import pytest

from n0 import AnswerCache

ICI = Path(__file__).parent
STORED = "new call, answer stored"
AGAIN = "the same request was answered before"


class Model:
    """Un modele double : il compte ses appels et garde ce qu'il a recu."""

    def __init__(self, *answers):
        self.answers, self.seen = list(answers), []

    def __call__(self, request):
        self.seen.append(request)
        answer = self.answers.pop(0) if self.answers else f"réponse {len(self.seen)}"
        if isinstance(answer, Exception):
            raise answer
        return answer


def ask_for(question, **extra):
    return {"model": "m", "temperature": 0, "messages": [{"role": "user", "content": question}], **extra}


def cache(ttl=3600, path=":memory:"):
    clock = [0]
    return AnswerCache(path, ttl, clock=lambda: clock[0]), clock


def test_point_de_rupture_une_reponse_perimee_est_resservie():
    """« Êtes-vous ouverts aujourd'hui ? », samedi puis dimanche : le oui de samedi."""
    c, clock = cache(ttl=2 * 86400)
    model = Model("Oui, jusqu'à 19 h.", "Non, nous sommes fermés.")
    question = ask_for("Êtes-vous ouverts aujourd'hui ?")
    c.ask("u1", question, model)
    clock[0] = 86400
    assert c.ask("u1", question, model) == {
        "answer": "Oui, jusqu'à 19 h.", "paid": False, "source": AGAIN, "age_seconds": 86400}


def test_point_de_rupture_temoin_la_date_dans_la_demande():
    c, clock = cache(ttl=2 * 86400)
    model = Model("Oui, jusqu'à 19 h.", "Non, nous sommes fermés.")
    c.ask("u1", ask_for("Êtes-vous ouverts aujourd'hui ?", date="samedi"), model)
    clock[0] = 86400
    got = c.ask("u1", ask_for("Êtes-vous ouverts aujourd'hui ?", date="dimanche"), model)
    assert (got["answer"], got["paid"]) == ("Non, nous sommes fermés.", True)


def test_point_de_rupture_une_reformulation_est_payee_de_nouveau():
    c, _ = cache()
    model = Model()
    for question in ("Quels sont vos horaires ?", "Vous ouvrez à quelle heure ?", "Quels sont vos horaires?",
                     "quels sont vos horaires ?", "Quels sont vos horaires ? ", "Quels sont vos horaires" + chr(160) + "?"):
        assert c.ask("u1", ask_for(question), model)["paid"] is True
    assert len(model.seen) == 6


def test_entree_banale_la_meme_demande_n_est_payee_qu_une_fois():
    c, _ = cache()
    model = Model()
    assert c.ask("u1", ask_for("Quels sont vos horaires ?"), model) == {
        "answer": "réponse 1", "paid": True, "source": STORED, "age_seconds": 0}
    assert c.ask("u1", ask_for("Quels sont vos horaires ?"), model) == {
        "answer": "réponse 1", "paid": False, "source": AGAIN, "age_seconds": 0}
    assert len(model.seen) == 1


def test_l_ordre_des_champs_ne_change_pas_la_demande():
    c, _ = cache()
    model = Model()
    c.ask("u1", {"model": "m", "options": {"a": 1, "b": 2}}, model)
    assert c.ask("u1", {"options": {"b": 2, "a": 1}, "model": "m"}, model)["paid"] is False


def test_tout_reglage_modifie_fait_une_autre_question():
    c, _ = cache()
    model = Model()
    base = ask_for("Bonjour")
    for request in (base, {**base, "model": "autre"}, {**base, "temperature": 0.7}, {**base, "system": "Sois bref."},
                    {**base, "messages": [{"role": "user", "content": "Salut"}, *base["messages"]]}):
        assert c.ask("u1", request, model)["paid"] is True


def test_deux_utilisateurs_ne_partagent_jamais_une_reponse():
    c, _ = cache()
    model = Model("Le solde de Awa.", "Le solde de Paul.")
    question = ask_for("Quel est mon solde ?")
    assert c.ask("awa", question, model)["answer"] == "Le solde de Awa."
    assert c.ask("paul", question, model)["answer"] == "Le solde de Paul."
    assert c.ask("awa", question, model)["answer"] == "Le solde de Awa."


def test_une_portee_collee_a_la_demande_ne_fabrique_pas_la_cle_d_une_autre():
    c, _ = cache()
    model = Model()
    c.ask("a", "b", model)
    for scope, request in (('a", "b', ""), ("a ", "b"), ("ab", ""), ("A", "b")):
        assert c.ask(scope, request, model)["paid"] is True


@pytest.mark.parametrize("scope", [None, "", "   ", 42])
def test_une_portee_absente_est_refusee_avant_tout_appel(scope):
    c, _ = cache()
    model = Model()
    with pytest.raises(ValueError):
        c.ask(scope, ask_for("Bonjour"), model)
    assert model.seen == []


def test_l_appel_recoit_une_copie_de_ce_qui_a_servi_a_la_cle():
    c, _ = cache()
    request = ask_for("Bonjour")

    def model(received):
        request["messages"][0]["content"] = "modifié pendant l'appel"
        return received["messages"][0]["content"]

    assert c.ask("u1", request, model)["answer"] == "Bonjour"


def test_des_demandes_identiques_lancees_ensemble_font_un_seul_appel(tmp_path):
    c = AnswerCache(str(tmp_path / "c.db"), 3600)
    entered, release, seen, got = threading.Event(), threading.Event(), [], []

    def model(request):
        seen.append(request)
        entered.set()
        release.wait(10)
        return "une seule"

    threads = [threading.Thread(target=lambda: got.append(c.ask("u1", ask_for("Bonjour"), model))) for _ in range(20)]
    threads[0].start()
    assert entered.wait(10)
    for thread in threads[1:]:
        thread.start()
    time.sleep(0.2)
    release.set()
    for thread in threads:
        thread.join(10)
    assert len(seen) == 1
    assert [r["answer"] for r in got] == ["une seule"] * 20
    assert sum(r["paid"] for r in got) == 1
    assert {r["source"] for r in got if not r["paid"]} <= {"an identical request was already under way", AGAIN}
    assert "an identical request was already under way" in {r["source"] for r in got}
    assert c.pending == {}


def test_deux_caches_sur_le_meme_fichier_paient_chacun_un_appel_simultane(tmp_path):
    """« deux processus peuvent encore payer chacun une fois »."""
    path = str(tmp_path / "c.db")
    one, two = AnswerCache(path, 3600), AnswerCache(path, 3600)
    inner = []

    def slow(request):
        inner.append(two.ask("u1", request, lambda r: "B"))
        return "A"

    assert one.ask("u1", ask_for("Bonjour"), slow)["paid"] is True
    assert inner[0]["paid"] is True
    assert two.ask("u1", ask_for("Bonjour"), Model())["paid"] is False


def test_une_exception_ne_range_rien():
    c, _ = cache()
    model = Model(RuntimeError("fournisseur en panne"), "enfin")
    with pytest.raises(RuntimeError):
        c.ask("u1", ask_for("Bonjour"), model)
    assert c.pending == {}
    assert c.ask("u1", ask_for("Bonjour"), model)["answer"] == "enfin"


def test_ceux_qui_attendaient_recoivent_la_meme_erreur():
    c, _ = cache()
    entered, release, seen, got = threading.Event(), threading.Event(), [], []

    def model(request):
        seen.append(request)
        entered.set()
        release.wait(10)
        raise RuntimeError("fournisseur en panne")

    def one():
        try:
            c.ask("u1", ask_for("Bonjour"), model)
        except RuntimeError as error:
            got.append(str(error))

    first, second = threading.Thread(target=one), threading.Thread(target=one)
    first.start()
    assert entered.wait(10)
    second.start()
    time.sleep(0.2)
    release.set()
    first.join(10), second.join(10)
    assert got == ["fournisseur en panne"] * 2
    assert len(seen) == 1


@pytest.mark.parametrize("empty", ["", "  ", None, {"text": "x"}])
def test_une_reponse_vide_n_est_pas_rangee(empty):
    c, _ = cache()
    model = Model(empty, "pleine")
    assert c.ask("u1", ask_for("Bonjour"), model) == {
        "answer": empty, "paid": True, "source": "new call, not stored: the answer is empty or not text", "age_seconds": 0}
    assert c.ask("u1", ask_for("Bonjour"), model)["answer"] == "pleine"


def test_une_reponse_coupee_que_call_laisse_passer_est_rangee():
    c, _ = cache()
    model = Model("Pour annuler, il faut d'ab")
    c.ask("u1", ask_for("Bonjour"), model)
    assert c.ask("u1", ask_for("Bonjour"), model)["answer"] == "Pour annuler, il faut d'ab"


def test_si_le_stockage_tombe_la_reponse_est_rendue():
    c, _ = cache()
    c.db.execute("DROP TABLE answer")
    model = Model()
    for expected in ("réponse 1", "réponse 2"):
        assert c.ask("u1", ask_for("Bonjour"), model) == {
            "answer": expected, "paid": True, "source": "new call, not stored: the store raised an error", "age_seconds": 0}


def test_forget_efface_une_portee_et_elle_seule():
    c, _ = cache()
    model = Model()
    c.ask("u1", ask_for("a"), model), c.ask("u1", ask_for("b"), model), c.ask("u2", ask_for("a"), model)
    assert c.forget("u1") == 2
    assert c.ask("u1", ask_for("a"), model)["paid"] is True
    assert c.ask("u2", ask_for("a"), model)["paid"] is False


def test_les_reponses_sont_en_clair_et_survivent_au_redemarrage(tmp_path):
    path = tmp_path / "c.db"
    AnswerCache(str(path), 3600).ask("u1", ask_for("Bonjour"), Model("une réponse lisible"))
    assert "une réponse lisible".encode() in path.read_bytes()
    assert AnswerCache(str(path), 3600).ask("u1", ask_for("Bonjour"), Model())["paid"] is False


@pytest.mark.parametrize("lost", [b"contrat A", bytearray(b"A"), {"A"}, date(2026, 1, 1), object(), len, float("nan"), float("inf")])
def test_ce_que_json_perdrait_leve_avant_tout_appel(lost):
    c, _ = cache()
    model = Model()
    with pytest.raises((TypeError, ValueError)):
        c.ask("u1", ask_for("Résume", piece=lost), model)
    assert model.seen == [] and c.pending == {}


def test_un_nombre_en_nom_de_champ_devient_du_texte():
    c, _ = cache()
    model = Model()
    c.ask("u1", {1: "a"}, model)
    assert model.seen == [{"1": "a"}]


def test_forget_ne_laisse_aucun_texte_dans_le_fichier(tmp_path):
    path = tmp_path / "c.db"
    c, _ = cache(path=str(path))
    # Des tailles variées : un simple DELETE, même avec secure_delete, en laissait parfois une trace.
    for i in range(300):
        who = "awa" if i % 3 else "paul"
        c.ask(who, f"q{i}", lambda _, who=who, i=i: f"SECRET-DE-{who} " * (1 + i * 7919 % 900))
    assert b"SECRET-DE-awa" in path.read_bytes()
    assert c.forget("awa") == 200
    assert b"SECRET-DE-awa" not in path.read_bytes()
    assert b"SECRET-DE-paul" in path.read_bytes()


def test_forget_leve_si_le_fichier_est_occupe_et_reussit_au_rappel(tmp_path):
    path = str(tmp_path / "c.db")
    c, other = AnswerCache(path, 3600), AnswerCache(path, 3600)
    c.ask("u1", "a", Model())
    c.db.execute("PRAGMA busy_timeout = 0")
    other.db.execute("BEGIN IMMEDIATE")
    with pytest.raises(sqlite3.OperationalError, match="locked"):
        c.forget("u1")
    other.db.execute("ROLLBACK")
    assert c.forget("u1") == 1


def test_une_reponse_perimee_est_ecrasee_au_rangement_suivant(tmp_path):
    path = tmp_path / "c.db"
    c, clock = cache(ttl=100, path=str(path))
    c.ask("u1", "a", Model("SECRET-PERIME"))
    clock[0] = 100
    c.ask("u1", "b", Model("autre"))
    assert b"SECRET-PERIME" not in path.read_bytes()
    assert c.db.execute("PRAGMA secure_delete").fetchone() == (1,)


def test_un_fichier_impossible_a_ouvrir_leve_a_la_construction(tmp_path):
    with pytest.raises(sqlite3.OperationalError):
        AnswerCache(str(tmp_path / "absent" / "c.db"), 3600)


def test_production_valeurs_aux_limites_du_delai():
    c, clock = cache(ttl=100)
    model = Model()
    c.ask("u1", ask_for("a"), model)
    clock[0] = 99
    assert c.ask("u1", ask_for("a"), model)["paid"] is False
    clock[0] = -1  # une horloge qui recule ne rend pas une reponse eternelle
    assert c.ask("u1", ask_for("a"), model)["paid"] is True
    clock[0] = 99
    assert c.ask("u1", ask_for("a"), model)["paid"] is True
    for bad in (0, -1):
        with pytest.raises(ValueError):
            AnswerCache(":memory:", bad)


def test_production_les_reponses_perimees_quittent_le_fichier():
    c, clock = cache(ttl=100)
    c.ask("u1", ask_for("a"), Model())
    clock[0] = 100
    c.ask("u1", ask_for("b"), Model())
    assert c.db.execute("SELECT COUNT(*) FROM answer").fetchone() == (1,)


def test_production_entree_vide():
    c, _ = cache()
    model = Model()
    for request in ("", {}, [], None):
        assert c.ask("u1", request, model)["paid"] is True
        assert c.ask("u1", request, model)["paid"] is False


def test_production_encodages_inattendus():
    """Accents composes et decomposes : deux demandes, donc deux appels, jamais une erreur."""
    c, _ = cache()
    model = Model()
    for q in ("Zoé", unicodedata.normalize("NFD", "Zoé"), "Zoé" + chr(0x200B), chr(0xFEFF) + "Zoé", "🙂", chr(0xD800), chr(0xD801)):
        assert c.ask("u1", ask_for(q), model)["paid"] is True
        assert c.ask("u1", ask_for(q), model)["paid"] is False


def test_production_une_entree_hostile_reste_une_donnee():
    c, _ = cache()
    hostile = "u'; DROP TABLE answer; --"
    c.ask(hostile, ask_for(hostile), Model(hostile))
    assert c.ask(hostile, ask_for(hostile), Model())["answer"] == hostile


def test_production_grand_volume():
    c, _ = cache()
    start = time.perf_counter()
    for i in range(5000):
        c.ask("u1", ask_for(f"question {i}"), lambda r: "ok")
    big = ask_for("mot " * 500_000)
    assert c.ask("u1", big, lambda r: "ok")["paid"] is True
    assert c.ask("u1", big, lambda r: "ok")["paid"] is False
    assert time.perf_counter() - start < 30


@pytest.mark.skipif(shutil.which("node") is None, reason="node absent")
def test_parite_les_deux_langages_repondent_pareil():
    steps = [["u1", ask_for("a")], ["u1", ask_for("a")], ["u2", ask_for("a")], ["u1", ask_for("a", temperature=1)],
             ["u1", {"b": 1, "a": 2}], ["u1", {"a": 2, "b": 1}], ["u1", ""], ["u1", ""]]
    c, _ = cache()
    model = Model()
    here = [c.ask(scope, request, model) for scope, request in steps]
    code = (f"import {{ AnswerCache }} from {json.dumps((ICI / 'n0.js').as_uri())};"
            "const c = new AnswerCache(':memory:', 3600, () => 0); let n = 0; const out = [];"
            f"for (const [s, r] of {json.dumps(steps)}) out.push(await c.ask(s, r, async () => 'réponse ' + ++n));"
            "console.log(JSON.stringify(out));")
    there = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, check=True)
    assert json.loads(there.stdout) == here
