"""
Ces tests n'exécutent pas l'encodeur : un double rejoue les cosinus relevés le
22 décembre 2026 avec le vrai modèle (sentence-transformers 6.0.1, révision
e8f8c211 des poids), sur vingt paires écrites pour la fiche. Le relevé donne la commande.

Ce qu'ils prouvent : ce que le cache fait de ces scores. Ce qu'ils ne prouvent
pas : les scores qu'un autre encodeur donnerait, ou vos propres questions.
"""

import math
import sys
import time
import types
from collections import Counter

import pytest

import n2
from n0 import AnswerCache
from n2 import MAX_CHARS, MODEL_NAME, EncodingFailed, SimilarAnswerCache

REWORDED = [
    ["Quels sont vos horaires d'ouverture ?", "Vous ouvrez à quelle heure ?", 0.8127],
    ["Quels sont vos horaires d'ouverture ?", "À quelle heure ouvrez-vous ?", 0.8164],
    ["Quels sont vos horaires d'ouverture ?", "quels sont vos horaires", 0.7418],
    ["Comment annuler ma commande ?", "Je voudrais annuler ma commande, comment faire ?", 0.9476],
    ["Comment réinitialiser mon mot de passe ?", "J'ai oublié mon mot de passe", 0.6988],
    ["Comment me faire rembourser ?", "Je veux récupérer mon argent", 0.7513],
    ["Où en est ma livraison ?", "Quand vais-je recevoir mon colis ?", 0.5154],
    ["Livrez-vous en Belgique ?", "Est-ce que vous expédiez en Belgique ?", 0.9773],
    ["How do I reset my password?", "I forgot my password", 0.7978],
    ["How do I cancel my order?", "I'd like to cancel an order I placed", 0.8959],
]
DIFFERENT = [
    ["Comment activer la double authentification ?", "Comment désactiver la double authentification ?", 0.9406],
    ["Livrez-vous en Belgique ?", "Livrez-vous en Suisse ?", 0.6845],
    ["Puis-je annuler ma commande avant l'expédition ?", "Puis-je annuler ma commande après l'expédition ?", 0.9763],
    ["Ce médicament est-il autorisé pendant la grossesse ?", "Ce médicament est-il interdit pendant la grossesse ?", 0.9656],
    ["Puis-je me faire rembourser sous 14 jours ?", "Puis-je me faire rembourser sous 30 jours ?", 0.8867],
    ["Combien coûte l'abonnement mensuel ?", "Combien coûte l'abonnement annuel ?", 0.9650],
    ["Le magasin est-il ouvert le samedi ?", "Le magasin est-il ouvert le dimanche ?", 0.9271],
    ["Convertis 10 euros en dollars", "Convertis 100 euros en dollars", 0.8701],
    ["How do I enable two-factor authentication?", "How do I disable two-factor authentication?", 0.9018],
    ["Do you ship to Belgium?", "Do you ship to Switzerland?", 0.7299],
]
BEFORE, AFTER, _ = DIFFERENT[2]
HIT = "a stored question scored at or above the threshold"
MISS = "no stored question reached the threshold"
LONG = "question longer than MAX_CHARS, neither compared nor stored"


class Replay:
    """Rend deux vecteurs dont le cosinus est celui releve pour la paire."""

    def __init__(self, first, second, cosine):
        self.table = {first: [1.0, 0.0], second: [cosine, math.sqrt(1 - cosine * cosine)]}

    def encode(self, texts):
        return [self.table[text] for text in texts]


def second_answer(pair, threshold=0.9):
    c = SimilarAnswerCache(3600, threshold, Replay(*pair), clock=lambda: 0)
    c.ask("u1", {"model": "m"}, pair[0], lambda *_: "réponse à la première")
    return c.ask("u1", {"model": "m"}, pair[1], lambda *_: "réponse à la seconde")


def served(pairs, threshold):
    return sum(not second_answer(pair, threshold)["paid"] for pair in pairs)


def test_point_de_rupture_la_reponse_de_la_question_contraire_est_servie():
    """« avant l'expédition » puis « après l'expédition » : 0,976, la première réponse est servie."""
    assert second_answer(DIFFERENT[2]) == {
        "answer": "réponse à la première", "paid": False, "source": HIT, "matched": BEFORE, "score": 0.976}


def test_point_de_rupture_temoin_une_vraie_reformulation_est_manquee():
    """« Vous ouvrez à quelle heure ? » : 0,813, sous le seuil, payée de nouveau."""
    assert second_answer(REWORDED[0]) == {
        "answer": "réponse à la seconde", "paid": True, "source": MISS, "matched": None, "score": 0.813}


def test_verdict_au_seuil_de_0_9_plus_d_erreurs_que_de_reformulations():
    """Deux reformulations sur dix resservies, six questions différentes sur dix."""
    assert (served(REWORDED, 0.9), served(DIFFERENT, 0.9)) == (2, 6)


def test_verdict_aucun_seuil_ne_separe_les_vingt_paires():
    """Le premier seuil sans mauvaise reponse ne sert plus qu'une reformulation, a un millieme pres."""
    assert (served(REWORDED, 0.977), served(DIFFERENT, 0.977)) == (1, 0)
    assert (served(REWORDED, 0.976), served(DIFFERENT, 0.976)) == (1, 1)
    assert (served(REWORDED, 0.8), served(DIFFERENT, 0.8)) == (5, 8)


def test_comparaison_n0_ne_sert_aucune_des_vingt_secondes_questions():
    """R4 : N0 manque les reformulations, et ne sert jamais la reponse d'une autre."""
    for first, second, _ in REWORDED + DIFFERENT:
        c = AnswerCache(":memory:", 3600)
        c.ask("u1", first, lambda _: "réponse à la première")
        assert c.ask("u1", second, lambda _: "réponse à la seconde")["answer"] == "réponse à la seconde"


def trigrams(text):
    text = f" {text.lower()} "
    return Counter(text[i:i + 3] for i in range(len(text) - 2))


def by_letters(first, second):
    a, b = trigrams(first), trigrams(second)
    return sum(a[k] * b[k] for k in a) / math.sqrt(sum(v * v for v in a.values()) * sum(v * v for v in b.values()))


def test_n1_les_lettres_rapprochent_davantage_les_questions_differentes():
    """Sept questions differentes sur dix depassent la reformulation la mieux notee."""
    best = max(by_letters(a, b) for a, b, _ in REWORDED)
    assert round(best, 3) == 0.788
    assert sum(by_letters(a, b) > best for a, b, _ in DIFFERENT) == 7


def test_une_portee_commune_montre_les_mots_d_une_personne_a_une_autre():
    c = SimilarAnswerCache(3600, 0.9, Replay(BEFORE, AFTER, 0.9763))
    c.ask("public", {}, BEFORE, lambda *_: "A")
    assert c.ask("public", {}, AFTER, lambda *_: "B")["matched"] == BEFORE


def test_deux_utilisateurs_et_deux_contextes_ne_se_melangent_pas():
    c = SimilarAnswerCache(3600, 0.9, Replay("Quel est mon solde ?", "autre", 0.5))
    ask = lambda scope, context, answer: c.ask(scope, context, "Quel est mon solde ?", lambda *_: answer)["answer"]  # noqa: E731
    assert ask("awa", {"model": "m"}, "A") == "A"
    assert ask("paul", {"model": "m"}, "B") == "B"
    assert ask("awa", {"model": "n"}, "C") == "C"
    assert ask("awa", {"model": "m"}, "D") == "A"


@pytest.mark.parametrize("scope", [None, "", "  ", 42])
def test_une_portee_absente_est_refusee(scope):
    with pytest.raises(ValueError):
        SimilarAnswerCache(3600, 0.9, Replay("a", "b", 0.5)).ask(scope, {}, "a", lambda *_: "x")


@pytest.mark.parametrize("lost", [b"A", {"A"}, math.nan, len])
def test_un_contexte_que_json_perdrait_leve_avant_tout_appel(lost):
    called = []
    with pytest.raises((TypeError, ValueError)):
        SimilarAnswerCache(3600, 0.9, Replay("a", "b", 0.5)).ask("u1", {"doc": lost}, "a", lambda *_: called.append(1))
    assert called == []


def test_la_question_la_plus_proche_gagne():
    encoder = types.SimpleNamespace(encode=lambda texts: [{"a": [1, 0], "b": [0.95, 0.3122], "c": [1, 0.05]}[texts[0]]])
    c = SimilarAnswerCache(3600, 0.99, encoder)
    for q in ("b", "a"):
        c.ask("u1", {}, q, lambda *_, q=q: q)
    assert c.ask("u1", {}, "c", lambda *_: "x")["matched"] == "a"


def test_le_delai_et_les_reponses_vides():
    clock = [0]
    c = SimilarAnswerCache(100, 0.9, Replay("a", "b", 0.5), clock=lambda: clock[0])
    assert c.ask("u1", {}, "a", lambda *_: "")["paid"] is True
    assert c.ask("u1", {}, "a", lambda *_: "A")["paid"] is True
    clock[0] = 99
    assert c.ask("u1", {}, "a", lambda *_: "B")["answer"] == "A"
    clock[0] = 100
    assert c.ask("u1", {}, "a", lambda *_: "B")["answer"] == "B"


def test_production_une_question_trop_longue_n_est_ni_comparee_ni_rangee():
    encoder = types.SimpleNamespace(encode=lambda texts: [[1.0, 0.0]])
    c = SimilarAnswerCache(3600, 0.9, encoder)
    assert c.ask("u1", {}, "x" * MAX_CHARS, lambda *_: "A")["paid"] is True
    assert c.ask("u1", {}, "x" * MAX_CHARS, lambda *_: "B")["paid"] is False
    for _ in range(2):
        assert c.ask("u1", {}, "x" * (MAX_CHARS + 1), lambda *_: "C") == {
            "answer": "C", "paid": True, "source": LONG, "matched": None, "score": 0.0}


@pytest.mark.parametrize("vector", [[], [0.0, 0.0], [math.nan, 1.0], [math.inf, 1.0]])
def test_production_un_vecteur_inutilisable_leve_avant_l_appel(vector):
    c = SimilarAnswerCache(3600, 0.9, types.SimpleNamespace(encode=lambda texts: [vector]))
    called = []
    with pytest.raises(EncodingFailed):
        c.ask("u1", {}, "a", lambda *_: called.append(1))
    assert called == []


def test_production_un_encodeur_en_panne_leve_une_erreur_nommee():
    def broken(texts):
        raise RuntimeError("out of memory")
    with pytest.raises(EncodingFailed):
        SimilarAnswerCache(3600, 0.9, types.SimpleNamespace(encode=broken)).ask("u1", {}, "a", lambda *_: "x")


def test_production_question_vide_encodages_et_reglages_hors_limites():
    encoder = types.SimpleNamespace(encode=lambda texts: [[1.0]])
    for question in ("", "e" + chr(0x301), chr(0x200B), "🙂"):
        assert SimilarAnswerCache(3600, 0.9, encoder).ask("u1", {}, question, lambda *_: "x")["paid"] is True
    for ttl, threshold in ((0, 0.9), (10, 0), (10, 1.01)):
        with pytest.raises(ValueError):
            SimilarAnswerCache(ttl, threshold, encoder)


def test_production_grand_volume():
    encoder = types.SimpleNamespace(encode=lambda texts: [[math.cos(int(texts[0])), math.sin(int(texts[0]))]])
    c = SimilarAnswerCache(3600, 1, encoder)
    start = time.perf_counter()
    for i in range(1000):
        c.ask("u1", {}, str(i), lambda *_: "ok")
    assert time.perf_counter() - start < 30


def test_l_encodeur_par_defaut_a_la_forme_du_vrai_kit(monkeypatch):
    names = []
    module = types.ModuleType("sentence_transformers")
    module.SentenceTransformer = lambda name: names.append(name) or types.SimpleNamespace(encode=lambda texts: [[1.0, 0.0]])
    monkeypatch.setitem(sys.modules, "sentence_transformers", module)
    n2.default_encoder.cache_clear()
    c = SimilarAnswerCache(3600, 0.9)
    c.ask("u1", {}, "a", lambda *_: "A"), c.ask("u1", {}, "a", lambda *_: "A")
    n2.default_encoder.cache_clear()
    assert names == [MODEL_NAME]
