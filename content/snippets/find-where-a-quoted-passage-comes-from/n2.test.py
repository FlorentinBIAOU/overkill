"""
Le modèle est remplacé par un double : ces tests prouvent la plomberie, pas
qu'un encodeur réel rapproche une reformulation de sa source.
"""

import sys
import time
import types

import pytest

from _harness.fake_model import FakeEncoder
from n2 import MAX_SENTENCES, MODEL_NAME, EncodingFailed, closest_sentences, default_encoder, sentences, unit

DOCS = [{"id": "cgv", "text": "Le client dispose de 14 jours. Le contrat n'est pas renouvelable."},
        {"id": "rapport", "text": "Rien ne montre que le produit est sans danger."}]


def encoder():
    return FakeEncoder(dimensions=1024)


def test_point_de_rupture_une_citation_venue_de_nulle_part_recoit_des_candidats():
    found = closest_sentences("les girafes dorment debout", DOCS, encoder())
    assert len(found) == 3
    assert {c["status"] for c in found} == {"candidate"}
    # Témoin : une phrase du fonds ressort en tête avec la similarité d'un texte identique.
    assert closest_sentences("Le client dispose de 14 jours.", DOCS, encoder())[0]["similarity"] == 1.0


def test_une_phrase_qui_dit_le_contraire_est_proposee_comme_les_autres():
    top = closest_sentences("le produit est sans danger", DOCS, encoder())[0]
    assert (top["id"], top["status"]) == ("rapport", "candidate")


def test_un_seul_appel_avec_la_citation_en_tete():
    fake = encoder()
    closest_sentences("le délai", DOCS, fake)
    assert len(fake.calls) == 1
    assert fake.calls[0][0] == "le délai" and len(fake.calls[0]) == 4


def test_les_longues_phrases_sont_coupees_a_soixante_mots():
    assert [len(p.split()) for p in sentences("mot " * 130)] == [60, 60, 10]


def test_le_chargement_par_defaut(monkeypatch):
    module = types.ModuleType("sentence_transformers")
    names = []

    def build(name):
        names.append(name)
        return encoder()

    module.SentenceTransformer = build
    monkeypatch.setitem(sys.modules, "sentence_transformers", module)
    default_encoder.cache_clear()
    assert len(closest_sentences("le délai", DOCS)) == 3
    closest_sentences("le délai", DOCS)
    assert names == [MODEL_NAME]
    default_encoder.cache_clear()


class Returning:
    def __init__(self, value):
        self.value = value

    def encode(self, texts):
        if isinstance(self.value, Exception):
            raise self.value
        return self.value


@pytest.mark.parametrize("value", [RuntimeError("boom"), [[1.0]], [[1.0]] * 3 + [[1.0, 2.0]], [[float("nan")]] * 4, None])
def test_un_encodeur_inutilisable_leve(value):
    with pytest.raises(EncodingFailed):
        closest_sentences("le délai", DOCS, Returning(value))


def test_production_vide_limite_et_volume():
    assert closest_sentences("  ", DOCS, encoder()) == []
    assert closest_sentences("x", [], encoder()) == []
    assert closest_sentences("x", [{"id": "d", "text": ""}], encoder()) == []
    assert closest_sentences("le délai", DOCS, encoder(), limit=0) == []
    with pytest.raises(ValueError, match="too many sentences"):
        closest_sentences("x", [{"id": "d", "text": "a. " * (MAX_SENTENCES + 1)}], encoder())
    started = time.monotonic()
    closest_sentences("é 🚚\N{NO-BREAK SPACE}", [{"id": "d", "text": "Une phrase. " * MAX_SENTENCES}], FakeEncoder(32))
    assert time.monotonic() - started < 30


def test_un_vecteur_nul_ne_divise_pas():
    assert unit([0, 0]) == [0.0, 0.0]
