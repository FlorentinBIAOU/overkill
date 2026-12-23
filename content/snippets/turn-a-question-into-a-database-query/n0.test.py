"""
Les tests exécutent l'extrait, puis la requête qu'il écrit, sur une base SQLite
en mémoire : cinq commandes, trois clients, deux villes.
"""

import json
import sqlite3
import time

from sklearn.feature_extraction.text import TfidfVectorizer

from n0 import MAX_LENGTH, prepare, translate, words

BASE = """
CREATE TABLE customers (id INTEGER, city TEXT, email TEXT);
CREATE TABLE orders (id INTEGER, customer_id INTEGER, ordered_on TEXT, total_cents INTEGER);
CREATE TABLE order_lines (order_id INTEGER, product TEXT, quantity INTEGER);
INSERT INTO customers VALUES (1, 'Paris', 'un@example.test'), (2, 'Lyon', 'deux@example.test'), (3, 'Paris', 'trois@example.test');
INSERT INTO orders VALUES (1, 1, '2026-03-04', 12000), (2, 2, '2026-03-18', 8000), (3, 3, '2026-03-31', 3000),
  (4, 1, '2026-04-01', 5000), (5, 2, '2025-03-10', 7000);
INSERT INTO order_lines VALUES (1, 'lampe', 1), (1, 'chaise', 2), (2, 'table', 1), (3, 'lampe', 4), (4, 'chaise', 1), (5, 'table', 1);
CREATE VIEW sales AS SELECT o.id, o.customer_id, c.city, o.ordered_on, substr(o.ordered_on, 1, 7) AS month, o.total_cents
  FROM orders o JOIN customers c ON c.id = o.customer_id;
"""

MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
        "septembre", "octobre", "novembre", "décembre"]


def calendrier(premiere, derniere):
    periodes = {}
    for annee in range(premiere, derniere + 1):
        periodes[str(annee)] = (f"{annee}-01-01", f"{annee + 1}-01-01")
        for i, mois in enumerate(MOIS, start=1):
            suite = f"{annee}-{i + 1:02d}-01" if i < 12 else f"{annee + 1}-01-01"
            periodes[f"{mois} {annee}"] = (f"{annee}-{i:02d}-01", suite)
    return periodes


CATALOGUE = {
    "source": "sales",
    "date": "ordered_on",
    "measures": {
        "chiffre d'affaires": "SUM(total_cents) / 100.0",
        "montant des commandes": "SUM(total_cents) / 100.0",
        "commandes": "COUNT(*)",
        "clients": "COUNT(DISTINCT customer_id)",
    },
    "groups": {"par ville": "city", "par mois": "month"},
    "filters": {"Paris": ("city", "Paris"), "Lyon": ("city", "Lyon")},
    "periods": calendrier(2025, 2026),
    "ignore": [
        "quel", "quelle", "est", "sont", "le", "la", "les", "l", "de", "du", "des", "d", "à", "en", "et",
        "combien", "avons-nous", "a-t-on", "y a-t-il"],
}


def lignes(question, catalogue=CATALOGUE):
    reponse = translate(question, prepare(catalogue))
    assert reponse["sql"], reponse
    db = sqlite3.connect(":memory:")
    db.executescript(BASE)
    return db.execute(reponse["sql"], reponse["params"]).fetchall()


def refus(question, catalogue=CATALOGUE):
    reponse = translate(question, prepare(catalogue))
    assert reponse["sql"] is None, reponse
    return reponse["reason"], reponse["words"]


HORS = "words outside the catalogue"


def test_point_de_rupture_la_meme_question_avec_un_autre_verbe_est_refusee():
    """« Combien a-t-on encaissé » : refusé ; « Chiffre d'affaires » : compris."""
    assert refus("Combien a-t-on encaissé à Paris en mars 2026 ?") == (HORS, ["encaisse"])
    # Témoin
    assert lignes("Chiffre d'affaires à Paris en mars 2026") == [(150,)]


def test_verdict_n0_rend_le_bon_total_la_ou_une_requete_de_n3_compte_double():
    """Même mois que le point de rupture de N3 : 230 ici, 350 là-bas."""
    assert lignes("Quel est le chiffre d'affaires de mars 2026 ?") == [(230,)]
    # Les deux mesures à la fois, comme dans l'exemple de N3 : N0 refuse.
    assert refus("Chiffre d'affaires et commandes de mars 2026") == (
        "several measures named", ["chiffre d affaires", "commandes"])


def test_dix_questions_ordinaires_quatre_comprises_six_refusees_aucune_fausse():
    assert lignes("Quel est le chiffre d'affaires de mars 2026 ?") == [(230,)]
    assert lignes("Combien de commandes à Paris en 2026 ?") == [(3,)]
    assert lignes("Chiffre d'affaires par ville en 2026") == [("Lyon", 80), ("Paris", 200)]
    assert lignes("Combien de clients avons-nous à Lyon ?") == [(1,)]
    for question, mots in {
        "Quel est le meilleur client ?": ["meilleur", "client"],
        "Combien a-t-on encaissé à Paris en mars 2026 ?": ["encaisse"],
        "Ventes du mois dernier": ["ventes", "mois", "dernier"],
        "Which country's customers spent the most?": ["which", "country", "s", "customers", "spent", "the", "most"],
        "Combien de commandes depuis janvier 2026 ?": ["depuis"],
        "Y a-t-il plus de commandes à Paris qu'à Lyon ?": ["plus", "qu"],
    }.items():
        assert refus(question) == (HORS, mots)


def test_un_mot_qui_change_le_sens_est_refuse_pas_ignore():
    """docstring : « Orders outside Paris » est refusé, pas lu « orders in Paris »."""
    for question, mots in {
        "Combien de commandes hors Paris ?": ["hors"],
        "Combien de commandes sauf Paris ?": ["sauf"],
        "Combien de commandes non-Paris ?": ["non"],
        "Chiffre d'affaires moyen à Paris": ["moyen"],
        "Commandes < 2026": ["<"],
        "Commandes en mars": ["mars"],
        "Commandes de mars et avril 2026": ["mars"],
        "Commandes du 1er mars 2026": ["1er"],
        "Commandes de mars 2031": ["mars", "2031"],
        "Commandes à Bordeaux": ["bordeaux"],
    }.items():
        assert refus(question) == (HORS, mots), question


def test_un_mot_de_sens_mis_dans_ignore_fausse_la_reponse():
    """docstring : ne jamais mettre dans `ignore` un mot qui change la réponse."""
    imprudent = {**CATALOGUE, "ignore": [*CATALOGUE["ignore"], "hors"]}
    assert lignes("Combien de commandes hors Paris ?", imprudent) == lignes("Combien de commandes à Paris ?")


def test_les_autres_refus_disent_ce_qui_a_ete_lu():
    assert refus("Paris en mars 2026") == ("no measure named", [])
    assert refus("Commandes de mars 2026 et de 2025") == ("several periods named", ["mars 2026", "2025"])
    assert refus("Commandes à Paris et à Lyon") == ("two values for the same filter", ["paris", "lyon"])


def test_une_expression_a_deux_sens_est_refusee_les_autres_passent():
    """docstring : une valeur sale ne bloque pas les autres."""
    sale = {**CATALOGUE, "filters": {**CATALOGUE["filters"], "PARIS": ("city", "PARIS"), "?": ("city", "?")}}
    assert refus("Commandes à Paris", sale) == ("phrases with two meanings", ["paris"])
    assert lignes("Commandes à Lyon", sale) == [(2,)]


def test_la_lecture_dit_ce_qui_a_ete_compris_et_l_absence_de_periode():
    reponse = translate("Montant des commandes par ville et par mois", prepare(CATALOGUE))
    assert reponse["reading"] == {
        "measures": ["montant des commandes"], "groups": ["par ville", "par mois"], "filters": [], "periods": []}
    assert lignes("Montant des commandes par ville et par mois") == [
        ("Lyon", "2025-03", 70), ("Lyon", "2026-03", 80), ("Paris", "2026-03", 150), ("Paris", "2026-04", 50)]
    # « No period named means every date » : la commande de 2025 est comptée.
    assert lignes("Combien de commandes ?") == [(5,)]


def test_la_question_ne_devient_jamais_du_sql():
    reponse = translate("Chiffre d'affaires à Paris en mars 2026", prepare(CATALOGUE))
    assert reponse["sql"] == (
        "SELECT SUM(total_cents) / 100.0 FROM sales WHERE city = ? AND ordered_on >= ? AND ordered_on < ?")
    assert reponse["params"] == ["Paris", "2026-03-01", "2026-04-01"]
    assert refus("Commandes à Paris' OR 1=1") == (HORS, ["or", "1=1"])


def test_une_vue_a_plusieurs_lignes_par_commande_fausse_la_somme():
    """docstring : « one row per thing measured, or sums will count the same row several times »."""
    vue = "(SELECT o.* FROM orders o JOIN order_lines l ON l.order_id = o.id)"
    assert lignes("Chiffre d'affaires de mars 2026", {**CATALOGUE, "source": vue}) == [(350,)]


def test_production_question_vide_et_catalogue_vide():
    for question in ("", "   ", "?!"):
        assert refus(question) == ("no measure named", [])
    assert refus("commandes", {"source": "sales", "date": "ordered_on"}) == (HORS, ["commandes"])


def test_production_longueur_limite():
    assert lignes("commandes".ljust(MAX_LENGTH)) == [(5,)]
    assert refus("commandes".ljust(MAX_LENGTH + 1)) == ("question too long", [])


def test_production_encodage_accents_decomposes_insecables_majuscules():
    assert lignes(
        "CHIFFRE D’AFFAIRES A\N{COMBINING GRAVE ACCENT} PARIS EN MARS\N{NO-BREAK SPACE}2026\N{NARROW NO-BREAK SPACE}?"
    ) == [(150,)]
    assert lignes("\N{ZERO WIDTH NO-BREAK SPACE}Commandes à Paris") == [(3,)]
    assert words("Fe\N{COMBINING ACUTE ACCENT}vrier") == words("février") == ["fevrier"]
    assert refus("Commandes à Pa\N{ZERO WIDTH SPACE}ris")[0] == HORS


def test_production_trente_six_mille_valeurs_de_filtre():
    """docstring : le catalogue se prépare une fois ; chaque question le relit sans le refaire."""
    villes = {f"Ville {i}": ("city", f"Ville {i}") for i in range(36_000)}
    prepare_une_fois = prepare({**CATALOGUE, "filters": villes})
    debut = time.perf_counter()
    for i in range(1000):
        assert translate(f"Commandes à Ville {i}", prepare_une_fois)["params"] == [f"Ville {i}"]
    assert time.perf_counter() - debut < 10


def test_production_les_signes_du_traitement_de_texte_ne_bloquent_pas():
    assert lignes("“Commandes” à Paris…") == [(3,)]
    assert lignes("Commandes — Paris – ‘Paris’") == [(3,)]


def test_n1_la_question_preparee_la_plus_proche_ne_voit_pas_hors():
    """unavailable_reason de N1 : « commandes hors Paris » est rapprochée de « commandes à Paris »."""
    preparees = ["Combien de commandes à Paris en mars 2026 ?", "Chiffre d'affaires par ville en 2026",
                 "Combien de clients à Lyon ?"]
    modele = TfidfVectorizer().fit(preparees)
    posee = modele.transform(["Combien de commandes hors Paris en mars 2026 ?"])
    notes = (posee @ modele.transform(preparees).T).toarray()[0]
    assert notes.argmax() == 0
    assert notes[0] > 0.99


def test_deterministe():
    question = "Chiffre d'affaires par ville en 2026"
    assert json.dumps(translate(question, prepare(CATALOGUE))) == json.dumps(translate(question, prepare(CATALOGUE)))
