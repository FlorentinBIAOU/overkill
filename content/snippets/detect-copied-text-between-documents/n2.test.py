"""
Le modèle est remplacé par un double : ces tests prouvent la plomberie, pas
qu'un encodeur réel rapproche une traduction de sa source.
"""

import sys
import time
import types

import pytest

from _harness.fake_model import FakeEncoder
from n0 import shared_passages
from n2 import MAX_SENTENCES, MODEL_NAME, EncodingFailed, candidate_pairs, default_encoder, sentences

FILTRE = "Rincez le filtre à l’eau claire une fois par semaine, puis laissez-le sécher à l’air libre avant de le remettre en place. Ne branchez jamais l’appareil tant que le filtre est humide."
REFORMULE = "Chaque semaine, passez le filtre sous le robinet et attendez qu’il soit sec pour le remonter. Un appareil dont le filtre est mouillé doit rester débranché."
COMPOST_A = "Le compost se retourne une fois par mois pour laisser entrer l’air. On y met les épluchures, le marc de café et les feuilles mortes. La viande attire les rats et n’y a pas sa place."
COMPOST_B = "Pour réussir son compost, il faut remuer le tas régulièrement afin de l’aérer. Le marc de café et les épluchures vont dedans. Évitez la viande, qui fait venir les rongeurs."


def encoder():
    return FakeEncoder(1024)


def test_point_de_rupture_deux_conseils_ecrits_a_part_donnent_des_paires():
    """Avec le double comme avec le vrai modèle (voir le relevé), une paire du compost dépasse une vraie reformulation."""
    apart, reworded = candidate_pairs(COMPOST_A, COMPOST_B, encoder()), candidate_pairs(FILTRE, REFORMULE, encoder())
    assert (len(apart), len(reworded)) == (3, 2)
    assert {p["status"] for p in apart + reworded} == {"candidate"}
    assert apart[0]["similarity"] > reworded[-1]["similarity"]
    # Témoin : une phrase identique ressort en tête.
    assert candidate_pairs(FILTRE, COMPOST_A + " " + FILTRE, encoder())[0]["similarity"] == 1.0


def test_la_reformulation_que_n0_manque_donne_des_paires_ici():
    assert shared_passages(FILTRE, [{"id": "d", "text": REFORMULE}])["passages"] == []
    assert candidate_pairs(FILTRE, REFORMULE, encoder())[0]["there"].startswith("Chaque semaine, passez le filtre")


def test_une_paire_exige_que_chaque_phrase_soit_la_plus_proche_de_l_autre():
    pairs = candidate_pairs("Rincez le filtre à grande eau. Rincez le filtre à grande eau tiède.", "Rincez le filtre à grande eau.", encoder())
    assert [(p["here"], p["similarity"]) for p in pairs] == [("Rincez le filtre à grande eau.", 1.0)]


def test_un_seul_appel_les_phrases_courtes_sautees_les_longues_coupees():
    fake = encoder()
    candidate_pairs("Merci à vous. " + "mot " * 130, "Une phrase de cinq mots.\r\n\r\nTitre", fake)
    assert [[len(t.split()) for t in call] for call in fake.calls] == [[60, 60, 10, 5]]
    assert sentences("quatre mots font peu") == []


def test_le_chargement_par_defaut(monkeypatch):
    module, names = types.ModuleType("sentence_transformers"), []

    def build(name):
        names.append(name)
        return encoder()

    module.SentenceTransformer = build
    monkeypatch.setitem(sys.modules, "sentence_transformers", module)
    default_encoder.cache_clear()
    for _ in range(2):
        assert len(candidate_pairs(FILTRE, REFORMULE)) == 2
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
        candidate_pairs(FILTRE, REFORMULE, Returning(value))


def test_production_vide_limite_et_volume():
    assert candidate_pairs("", FILTRE, encoder()) == candidate_pairs(FILTRE, " \n ", encoder()) == []
    assert candidate_pairs(FILTRE, REFORMULE, encoder(), limit=0) == []
    assert len(candidate_pairs(FILTRE, REFORMULE, Returning([[0.0, 0.0]] * 4))) == 1
    line = "Une phrase de cinq mots. "
    with pytest.raises(ValueError, match="more than 2,000 sentences: compare the documents in parts"):
        candidate_pairs(line * (MAX_SENTENCES + 1), FILTRE, encoder())
    started = time.monotonic()
    candidate_pairs(line * MAX_SENTENCES, "É\N{NO-BREAK SPACE}🚚 a b c d. " * MAX_SENTENCES, FakeEncoder(32))
    assert time.monotonic() - started < 60
