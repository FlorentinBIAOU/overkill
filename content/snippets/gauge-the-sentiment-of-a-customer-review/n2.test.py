"""A local double stands for the model: these tests prove the plumbing, not the answers."""

import pytest

from n2 import MAX_CHARS, MODEL, UnusableAnswer, classify


def double(label="4 stars", score=0.5):
    calls = []

    def run(text):
        calls.append(text)
        return [{"label": label, "score": score}]

    run.calls = calls
    return run


def test_point_de_rupture_une_phrase_sans_opinion_recoit_des_etoiles():
    got = classify("J'ai commandé le 3 mars.", double("3 stars"))
    assert (got["label"], got["reason"]) == ("mixed", "stars predicted by the model")


def test_point_de_rupture_un_texte_trop_long_n_est_pas_lu():
    run = double()
    got = classify("a" * (MAX_CHARS + 1), run)
    assert (got["label"], got["reason"]) == ("unknown", "text too long for this model, not read")
    assert run.calls == [] and MAX_CHARS == 1500
    assert classify("a" * MAX_CHARS, run)["label"] == "positive"


def test_les_cinq_etoiles():
    labels = [classify("x", double("1 star" if n == 1 else f"{n} stars"))["label"] for n in range(1, 6)]
    assert labels == ["negative", "negative", "mixed", "positive", "positive"]
    assert "multilingual" in MODEL


def test_vide():
    for empty in ("", None, " \r\n"):
        assert classify(empty, double())["reason"] == "no text"


@pytest.mark.parametrize("answer", [[], None, [{}], [{"label": "POSITIVE", "score": 1}],
                                    [{"label": "9 stars", "score": 1}], [{"label": "4 stars"}]])
def test_reponse_inutilisable(answer):
    with pytest.raises(UnusableAnswer):
        classify("Bien", lambda text: answer)
