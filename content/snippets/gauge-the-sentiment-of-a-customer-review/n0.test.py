import time
import unicodedata

from n0 import MAX_CHARS, rating_label, read_review

IRONY = "Bravo, trois semaines pour recevoir un carton vide"
FAR = "Je ne pense pas que ce soit une bonne affaire"
ORDINARY = [
    ("Très bon produit, je recommande !", "positive"),
    ("Colis arrivé cassé, je suis très déçu.", "negative"),
    ("Livraison rapide mais l'emballage était abîmé", "mixed"),
    ("Pas mal du tout", "positive"),
    ("Rien à redire", "positive"),
    ("J'ai commandé le 3 mars et reçu le 12.", "unknown"),
    ("Ne fonctionne plus au bout de deux semaines", "negative"),
    ("Franchement pas terrible", "negative"),
    ("Je n'ai jamais été aussi satisfait", "positive"),
    ("Le serveur nous a ignorés toute la soirée", "unknown"),
    ("Aucun souci, nickel", "positive"),
    ("Great value, would buy again", "positive"),
]


def label(text, stars=None, scale=5):
    return read_review(text, stars, scale)["label"]


def test_point_de_rupture_sans_note_l_ironie_passe_pour_un_compliment():
    assert label(IRONY) == "positive"
    assert read_review(IRONY)["review"] is False
    assert label("Trois semaines de retard et un carton vide, je suis très déçu") == "negative"


def test_point_de_rupture_une_negation_a_plus_de_trois_mots_est_perdue():
    assert label(FAR) == "positive"
    assert label("Ce n'est pas une bonne affaire") == "negative"


def test_la_note_rattrape_l_ironie_et_signale_le_desaccord():
    got = read_review(IRONY, 1)
    assert (got["label"], got["source"], got["review"]) == ("negative", "stars", True)
    assert got["reason"] == "rating and listed words disagree"
    calm = read_review("Très bon produit", 5)
    assert (calm["review"], calm["reason"]) == (False, "rating given by the author")
    assert read_review("Rapide mais cher", 4)["review"] is False


def test_production_entrees_ordinaires():
    for text, expected in ORDINARY:
        assert label(text) == expected, text


def test_production_les_raisons_sans_note():
    assert read_review("On ne m'y reprendra pas.")["reason"] == "no rating: no listed word found"
    assert read_review("Rapide mais cher")["reason"] == "no rating: listed words point both ways"
    assert read_review("Parfait")["reason"] == "no rating: listed words point one way"
    for empty in ("", None, "  \n "):
        got = read_review(empty)
        assert (got["label"], got["source"], got["review"]) == ("unknown", None, True)
        assert got["reason"] == "no rating and no text"


def test_limites_de_l_echelle():
    assert [rating_label(s) for s in (1, 2, 2.5, 3, 3.5, 4, 5)] == [
        "negative", "negative", "mixed", "mixed", "mixed", "positive", "positive"]
    assert [rating_label(s, 10) for s in (3, 4, 7, 8)] == ["negative", "mixed", "mixed", "positive"]
    assert label("", 8, 10) == "positive"
    for scale in (1, 0):
        try:
            read_review("x", 1, scale)
            raise AssertionError("expected ValueError")
        except ValueError:
            pass


def test_une_note_inutilisable_est_dite_et_le_texte_est_lu():
    for stars in (0, 6, float("inf")):
        got = read_review("Parfait", stars)
        assert (got["source"], got["skipped"]) == ("words", "rating outside the scale, not used")
    for stars in ("4", float("nan"), True):
        got = read_review("Parfait", stars)
        assert (got["source"], got["skipped"]) == ("words", "rating is not a number, not used")


def test_production_encodages():
    zero, bom, nbsp = chr(0x200B), chr(0xFEFF), chr(0xA0)
    for text in (unicodedata.normalize("NFD", "Très déçu"), "tres decu", "TRÈS DÉÇU", f"dé{zero}çu",
                 f"{bom}déçu", f"très{nbsp}déçu 😡"):
        assert label(text) == "negative", repr(text)
    assert label("It doesn’t work, not good") == "negative"
    assert label("Je n'y retournerai pas\r\nBon courage") == "positive"


def test_les_mots_qui_ne_jugent_pas():
    assert label("Voici le bon de commande") == "unknown"
    assert label("Bien reçu") == "unknown"
    assert label("See the content of the box") == "unknown"


def test_production_entree_enorme_et_hostile():
    start = time.perf_counter()
    assert label("pas " * 5_000) == "unknown"
    assert label("a." * 10_000) == "unknown"
    assert time.perf_counter() - start < 10
    big = read_review("nul " * MAX_CHARS)
    assert (big["label"], big["reason"]) == ("unknown", "no rating: text too long to read")
    rated = read_review("nul " * MAX_CHARS, 5)
    assert (rated["label"], rated["skipped"]) == ("positive", "text too long, words not checked")
    assert read_review("a" * MAX_CHARS)["reason"] == "no rating: no listed word found"
