import random
import time
import unicodedata

import pytest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from n0 import MAX_DOCUMENT_WORDS, MAX_QUOTE_WORDS, find_source

CGV = ("Article 4. Le client dispose d’un délai de rétractation de 14 jours à compter de la livraison. "
       "Passé ce délai, aucune réclama-\ntion n’est acceptée.\nArticle 5. Le contrat n’est pas renouvelable "
       "par tacite reconduction. Les frais s’élèvent à 12 500 € hors taxes.")
RAPPORT = ("Rien ne montre que le produit est sans danger pour les enfants. La société de Boulogne-Billancourt "
           "a relevé son chiffre d’affaires de 3,5 % en 2024, selon le rapport annuel.")
DOCS = [{"id": "cgv", "text": CGV}, {"id": "rapport", "text": RAPPORT}]


def one(quote, docs=DOCS):
    report = find_source(quote, docs)
    assert len(report["matches"]) == 1, report
    return report["matches"][0]


def diffs(quote, docs=DOCS):
    return [(d["quoted"], d["source"]) for d in one(quote, docs)["differences"]]


@pytest.mark.parametrize("quote, doc, status", [
    ("Le client dispose d’un délai de rétractation de 14 jours", "cgv", "found"),
    ("« le client dispose d'un délai de rétractation de 14 jours. »", "cgv", "found"),
    ("aucune réclamation n'est acceptée", "cgv", "found"),
])
def test_entree_banale(quote, doc, status):
    match = one(quote)
    assert (match["id"], match["status"]) == (doc, status)


def test_point_de_rupture_un_fragment_tire_d_une_phrase_qui_dit_le_contraire():
    match = one("le produit est sans danger pour les enfants")
    assert (match["status"], match["differences"]) == ("found", [])
    assert "Rien ne montre que le produit" in match["context"]
    # Témoin : la phrase entière est retrouvée aussi, et son sens est là.
    assert one("Rien ne montre que le produit est sans danger pour les enfants")["passage"].startswith("Rien ne")


def test_contexte_de_deux_cents_caracteres():
    docs = [{"id": "d", "text": "a " * 300 + "voici le passage cherché " + "b " * 300}]
    match = one("voici le passage cherché", docs)
    assert len(match["context"]) == len(match["passage"]) + 400


def test_production_vide():
    assert find_source("", DOCS)["reason"] == "the quote holds no word"
    assert MAX_DOCUMENT_WORDS == 100_000
    assert find_source("… […] ...", DOCS)["reason"] == "the quote holds no word"
    assert find_source("un passage à chercher", [])["reason"] == "no document was searched"
    report = find_source("un passage à chercher", [{"id": "scan", "text": " \n "}])
    assert (report["empty"], report["searched"], report["reason"]) == (["scan"], 0, "no document was searched")


def test_production_limites_de_taille():
    assert MAX_QUOTE_WORDS == 120
    assert find_source("mot " * 121, DOCS)["reason"] == "quote longer than 120 words: search it in parts"
    assert find_source("mot " * 120, DOCS)["reason"] == "no passage within the tolerance"
    huge = {"id": "gros", "text": "x " * (MAX_DOCUMENT_WORDS + 1)}
    report = find_source("un passage à chercher", [huge, *DOCS])
    assert (report["too_large"], report["searched"]) == (["gros"], 2)


def test_production_encodage_inattendu():
    quote = unicodedata.normalize("NFD", "\N{ZERO WIDTH NO-BREAK SPACE}LE CLIENT\N{NO-BREAK SPACE}dispose d'un délai de rétrac\xadtation 🚚")
    assert one(quote)["status"] == "found"
    docs = [{"id": "d", "text": "La ﬁche dé\N{ZERO WIDTH SPACE}crit le proﬁl complet"}]
    assert one("la fiche décrit le profil complet", docs)["status"] == "found"


def test_production_entree_hostile():
    started = time.monotonic()
    find_source("[" * 100_000 + " " * 100_000 + "(.." * 10_000, DOCS)
    find_source("a-" * 50, [{"id": "d", "text": "a-\n" * 100_000}])
    assert time.monotonic() - started < 20


def test_tous_les_documents_qui_portent_le_passage_sont_rendus():
    docs = [{"id": "a", "text": "le délai est de 14 jours"}, {"id": "b", "text": "Le délai est de 14 jours."}]
    assert [m["id"] for m in find_source("le délai est de 14 jours", docs)["matches"]] == ["a", "b"]


def test_entree_banale_un_chiffre_change():
    quote = "Le client dispose d'un délai de rétractation de 30 jours à compter de la livraison"
    assert one(quote)["status"] == "altered"
    assert diffs(quote) == [("30", "14")]


def test_une_negation_retiree_est_listee():
    assert diffs("Le contrat est renouvelable par tacite reconduction") == [("", "n"), ("", "pas")]


def test_les_nombres_les_signes_et_les_accents_ecrits_autrement_sont_des_differences():
    assert diffs("Les frais s'élèvent à 12500 € hors taxes") == [("12500", "12 500")]
    assert diffs("relevé son chiffre d'affaires de 3.5 % en 2024") == [("3.5", "3,5")]
    docs = [{"id": "d", "text": "La marge est de -5 % sur la côte nord"}]
    assert diffs("La marge est de 5 % sur la côte nord", docs) == [("5", "-5")]
    assert diffs("La marge est de -5 % sur la cote nord", docs) == [("cote", "côte")]


def test_point_de_rupture_la_meme_idee_dite_autrement_n_est_pas_trouvee():
    report = find_source("L'acheteur peut annuler sa commande pendant deux semaines après réception", DOCS)
    assert (report["matches"], report["reason"], report["searched"]) == ([], "no passage within the tolerance", 2)


def test_la_tolerance_est_de_trois_mots_sur_dix():
    docs = [{"id": "d", "text": "un deux trois quatre cinq six sept huit neuf dix"}]
    assert one("un deux A B C six sept huit neuf dix", docs)["edits"] == 3
    assert find_source("un deux A B C D sept huit neuf dix", docs)["matches"] == []


def test_la_version_la_plus_proche_l_emporte():
    docs = [{"id": "v1", "text": "le délai est de 30 jours ouvrés"}, {"id": "v2", "text": "le délai est de 14 jours ouvrés"}]
    assert [m["id"] for m in find_source("le délai est de 14 jours ouvrés", docs)["matches"]] == ["v2"]


def test_point_de_rupture_l_exemple_de_la_fiche():
    docs = [{"id": "d", "text": "Rien ne montre que le produit est sans danger."}]
    assert one("le produit est sans danger", docs)["status"] == "found"


def test_une_citation_coupee_par_des_points_de_suspension_est_signalee():
    for quote in ("Le client dispose d’un délai […] à compter de la livraison", "le délai ... la livraison"):
        report = find_source(quote, DOCS)
        assert report["reason"] == "the quote is cut with an ellipsis: search each part on its own"
        assert (report["matches"], report["searched"]) == ([], 0)
    # Témoin : chaque morceau seul est trouvé, comme une citation arrêtée en route.
    assert one("Le client dispose d’un délai")["status"] == "found"
    assert one("à compter de la livraison")["status"] == "found"


def test_moins_de_quatre_mots_et_nombres_entiers():
    report = find_source("de 30 jours", DOCS)
    assert report["reason"] == "a quote of fewer than four words is only searched word for word"
    assert one("de rétractation de 30 jours")["edits"] == 1
    assert find_source("4 jours", DOCS)["matches"] == []
    docs = [{"id": "d", "text": "La marge est de -5 %"}]
    assert one("de \N{MINUS SIGN}5 %", docs)["status"] == "found"


def test_tous_les_documents_a_egalite_sont_rendus_et_la_premiere_occurrence():
    docs = [{"id": "a", "text": "le délai est de 14 jours. Le délai est de 14 jours !"}, {"id": "b", "text": "Le délai est de 14 jours."}]
    matches = find_source("le délai est de 14 jours", docs)["matches"]
    assert [(m["id"], m["passage"]) for m in matches] == [("a", "le délai est de 14 jours"), ("b", "Le délai est de 14 jours")]


def test_le_niveau_un_ecarte_les_sacs_de_mots_ne_voient_pas_l_ordre():
    texts = ["Le client paie le fournisseur.", "Le fournisseur paie le client."]
    vectors = TfidfVectorizer().fit_transform(texts)
    assert cosine_similarity(vectors[0], vectors[1])[0, 0] == pytest.approx(1.0)
    # N0 ne rend pas l'une pour l'autre.
    assert find_source(texts[1], [{"id": "d", "text": texts[0]}])["reason"] == "no passage within the tolerance"


def test_production_grand_volume():
    words = "le la de des un une contrat client délai jours est pas à compter livraison frais".split()
    chosen = random.Random(1).choices(words, k=MAX_DOCUMENT_WORDS)
    quote = chosen[5000:5030]
    quote[3] = "autre"
    started = time.monotonic()
    assert one(" ".join(quote), [{"id": "d", "text": " ".join(chosen)}])["edits"] == 1
    assert time.monotonic() - started < 60
