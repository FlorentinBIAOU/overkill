"""Tests de N2 : le moteur de lecture est un double, qui rend le texte qu'on lui donne."""
import time

import pytest

from fixtures import CACHE, VISIBLE, ligne, pdf, photo
from n0 import find_hidden_text
from n2 import OCRUnavailable, TesseractEngine, find_unread_text, unread

SOUS_PHOTO = pdf(ligne(VISIBLE) + ligne(CACHE, y=400) + photo(40, 380, 520, 60))


class Moteur:
    """Rend la même lecture à chaque page, et garde les images reçues."""

    def __init__(self, lecture):
        self.lecture, self.images = lecture, []

    def read(self, picture):
        self.images.append(picture)
        if isinstance(self.lecture, Exception):
            raise self.lecture
        return self.lecture


def test_n2_signale_sous_une_photo_ce_que_n0_laisse_passer():
    """Le point de rupture de N0, passé aux deux niveaux."""
    assert find_hidden_text(SOUS_PHOTO)["findings"] == []
    assert find_unread_text(SOUS_PHOTO, Moteur(VISIBLE)) == {
        "checked": True, "findings": [{"where": "page 1", "text": CACHE}]}


def test_point_de_rupture_une_phrase_faite_des_mots_de_la_page_passe():
    """« Le rapport compte trois annexes. » sous la photo : chaque mot se lit ailleurs. Témoin : l'autre phrase."""
    reprise = pdf(ligne(VISIBLE) + ligne("Le rapport compte trois annexes.", y=400) + photo(40, 380, 520, 60))
    assert find_unread_text(reprise, Moteur(VISIBLE))["findings"] == []
    assert len(find_unread_text(SOUS_PHOTO, Moteur(VISIBLE))["findings"]) == 1


def test_un_texte_visible_que_le_moteur_ne_lit_pas_est_signale():
    """« a formula or a sideways table heading » : la fausse alerte annoncée."""
    entetes = "Robustesse Fidélité Exactitude Couverture"
    assert find_unread_text(pdf(ligne(entetes)), Moteur("| : _"))["findings"] == [{"where": "page 1", "text": entetes}]


def test_entree_ordinaire_un_mot_mal_lu_ne_signale_rien():
    assert find_unread_text(pdf(ligne(VISIBLE)), Moteur(VISIBLE.replace("annuel", "annue1")))["findings"] == []


def test_valeurs_limites_quatre_mots():
    assert unread("un deux trois sous".split(), "") == []  # « un » est trop court pour compter
    assert unread("deux trois sous quatre".split(), "") == ["deux trois sous quatre"]
    assert unread("deux 12 trois le sous quatre".split(), "") == ["deux 12 trois le sous quatre"]
    assert unread([], "") == []


def test_production_accents_et_casse():
    assert unread("ÉTÉ À NÎMES PAYÉ HIER".split(), "été à nîmes payé hier") == []


def test_production_page_sans_texte_le_moteur_n_est_pas_appele():
    moteur = Moteur("")
    assert find_unread_text(pdf(photo(0, 0, 595, 842)), moteur) == {"checked": True, "findings": []}
    assert moteur.images == []


def test_production_plafond_de_pages():
    moteur = Moteur(VISIBLE)
    assert find_unread_text(pdf(*[ligne(VISIBLE)] * 3), moteur, max_pages=2)["checked"] is False
    assert len(moteur.images) == 2
    assert find_unread_text(pdf(*[ligne(VISIBLE)] * 2), moteur, max_pages=2)["checked"] is True


@pytest.mark.parametrize("lecture", [RuntimeError("arrêt"), None, {"text": "x"}])
def test_production_moteur_en_panne_ou_reponse_inattendue(lecture):
    with pytest.raises(OCRUnavailable):
        find_unread_text(SOUS_PHOTO, Moteur(lecture))


def test_le_moteur_par_defaut_appelle_pytesseract(monkeypatch):
    import sys
    import types

    appels = []
    faux = types.SimpleNamespace(image_to_string=lambda image, lang: appels.append((image, lang)) or VISIBLE)
    monkeypatch.setitem(sys.modules, "pytesseract", faux)
    assert TesseractEngine().read("image") == VISIBLE
    assert appels == [("image", "fra+eng")]


def test_production_tres_long():
    debut = time.monotonic()
    assert len(unread(["dissimulé"] * 200_000, VISIBLE * 1000)) == 1
    assert time.monotonic() - debut < 20
