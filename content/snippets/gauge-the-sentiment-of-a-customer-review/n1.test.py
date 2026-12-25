import time

import pytest

from n1 import MAX_CHARS, features, predict, train

# Invented reviews, written for this test.
RATED = [
    ("Produit super, très content", 5),
    ("Parfait, je recommande", 5),
    ("Excellent, livraison rapide", 4),
    ("Très bon rapport qualité prix", 4),
    ("Colis reçu cassé", 1),
    ("Jamais reçu, service client absent", 1),
    ("Qualité médiocre, très déçu", 2),
    ("Pas terrible, je ne recommande pas", 2),
    ("Correct sans plus", 3),
    ("Moyen, la taille est petite", 3),
]
MODEL = train(RATED)
FACT = "Le colis est arrivé"


def label(text):
    return predict(MODEL, text)["label"]


def test_point_de_rupture_une_phrase_sans_opinion_recoit_un_avis():
    got = predict(MODEL, FACT)
    assert (got["label"], got["reason"]) == ("negative", "most probable label")
    assert predict(MODEL, "Ordinateur portable")["reason"] == "no word seen in training"


def test_une_tournure_apprise_est_lue():
    assert label("Pas terrible") == "negative"
    assert label("Je recommande, parfait") == "positive"
    assert "pas terrible" in features("Pas terrible")
    assert "cher bon" not in features("Cher. Bon")


def test_la_marge_fait_taire_le_modele():
    got = predict(MODEL, FACT, min_margin=50)
    assert (got["label"], got["reason"]) == ("unknown", "two labels too close")


def test_une_etiquette_sans_exemple_n_est_jamais_rendue():
    model = train([row for row in RATED if row[1] != 3])
    assert predict(model, "Correct sans plus")["label"] != "mixed"
    assert label("Correct sans plus") == "mixed"


def test_entrainement_il_faut_les_deux_cotes():
    for rows in ([], [("Parfait", 5)], [("Nul", 1)]):
        with pytest.raises(ValueError):
            train(rows)


def test_les_lignes_inutilisables_sont_sautees():
    model = train(RATED + [("", 5), (None, 1), ("zzz", 0), ("zzz", 9), ("zzz", "5"), ("zzz", True)])
    assert "zzz" not in model["vocabulary"]
    assert model["documents"] == MODEL["documents"]


def test_production_vide_encodage_taille():
    for empty in ("", None, "👍"):
        assert predict(MODEL, empty)["reason"] == "no word seen in training"
    assert label("PARFAIT\r\nJE RECOMMANDE") == "positive"
    assert features(f"dé{chr(0x200B)}çu") == ["decu"]
    assert predict(MODEL, "a" * (MAX_CHARS + 1))["reason"] == "text too long to read"
    start = time.perf_counter()
    assert label("parfait " * 2_000) == "positive"
    assert time.perf_counter() - start < 10
