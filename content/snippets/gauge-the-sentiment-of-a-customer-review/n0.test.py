import time
import unicodedata

from n0 import MAX_CHARS, rating_label, read_review

IRONY = "Bravo, trois semaines pour recevoir un carton vide"
SOLVED = "Problème réglé, merci"
ORDINARY = [
    ("Très bon produit, je recommande !", "unknown"),
    ("Colis arrivé cassé, je suis très déçu.", "negative"),
    ("Livraison rapide mais l'emballage était abîmé", "mixed"),
    ("Pas mal du tout", "unknown"),
    ("Rien à redire", "unknown"),
    ("J'ai commandé le 3 mars et reçu le 12.", "unknown"),
    ("Ne fonctionne plus au bout de deux semaines", "negative"),
    ("Franchement pas terrible", "negative"),
    ("Je n'ai jamais été aussi satisfait", "unknown"),
    ("Le serveur nous a ignorés toute la soirée", "unknown"),
    ("Aucun souci, nickel", "unknown"),
    ("Great value, would buy again", "unknown"),
]
# Reproaches and praise that a first version read the wrong way round.
MISREAD = [
    ("Produit non conforme à la commande", "negative"),
    ("Article non conforme, je demande le remboursement", "negative"),
    ("I cannot recommend this product", "negative"),
    ("Pas mal de problèmes avec cet appareil", "negative"),
    ("C'est sans doute le pire achat de l'année", "negative"),
    ("Peu efficace contre les moustiques", "negative"),
    ("Service client peu agréable", "negative"),
    ("A fonctionné deux jours", "unknown"),
    ("Arrived without any problem", "unknown"),
    ("Cher vendeur, merci pour votre sérieux", "unknown"),
]
# Written after the code was final, to see what it makes of them. Invented: not a measure of accuracy.
NEW = [
    ("Bouilloire rapide et silencieuse, on en est contents", "unknown"),
    ("Merci pour le petit mot dans le colis, ça fait plaisir", "unknown"),
    ("Aucun défaut, coutures impeccables", "unknown"),
    ("Trois ans que je l'ai, il tourne toujours", "unknown"),
    ("Je recommande les yeux fermés", "unknown"),
    ("Aide précieuse de la vendeuse, je repasserai", "unknown"),
    ("Pas de mauvaise surprise, conforme aux photos", "unknown"),
    ("Sac décousu au bout de deux sorties", "unknown"),
    ("Efficace pour vider mon compte, ça oui", "unknown"),
    ("On m'a facturé deux fois la même chambre", "unknown"),
    ("Chambre bruyante, impossible de dormir", "unknown"),
    ("La peinture s'écaille déjà, c'est du mauvais travail", "negative"),
    ("Ne répond ni au téléphone ni aux mails", "unknown"),
    ("Produit périmé à la réception", "unknown"),
    ("Jolie robe mais la fermeture coince", "unknown"),
    ("Bon goût, portions trop petites", "unknown"),
    ("Une erreur dans ma commande, corrigée le jour même", "unknown"),
    ("Honnête sans être exceptionnel", "unknown"),
    ("Exactly what I needed, thank you", "unknown"),
    ("Third pair I have bought, still the best", "unknown"),
    ("The driver was polite and early", "unknown"),
    ("Soft, warm and easy to wash", "unknown"),
    ("No regrets, great purchase", "unknown"),
    ("Stopped charging after a week", "unknown"),
    ("The colour washed out the first time", "unknown"),
    ("Customer service hung up on me", "unknown"),
    ("Fast at draining my battery", "unknown"),
    ("Missing screws, no manual, waste of money", "negative"),
    ("Lovely room, noisy street", "unknown"),
    ("Good sound but the strap snapped", "unknown"),
    ("Late by a day but the seller refunded the shipping", "negative"),
    ("It was fine, I guess", "unknown"),
]


def label(text, stars=None, scale=5):
    return read_review(text, stars, scale)["label"]


def test_point_de_rupture_sans_note_presque_tout_revient_inconnu():
    assert label("Très bon produit, je recommande") == "unknown"
    assert label("Très bon produit, je recommande", 5) == "positive"
    assert label(SOLVED) == "negative"


def test_sans_note_un_compliment_n_est_jamais_rendu_positif():
    for text in (IRONY, "Bravo pour le carton vide", "Excellent pour caler une porte", "Parfait"):
        got = read_review(text)
        assert (got["label"], got["review"]) == ("unknown", True)
        assert got["reason"] == "no rating: listed praise only, not taken as positive"
    for text, _ in ORDINARY + MISREAD + NEW:
        assert label(text) != "positive", text


def test_trente_deux_avis_nouveaux_29_restent_inconnus():
    labels = [label(text) for text, _ in NEW]
    assert labels == [expected for _, expected in NEW]
    assert (len(labels), labels.count("unknown"), labels.count("negative")) == (32, 29, 3)


def test_les_avis_mal_lus_par_une_premiere_version():
    for text, expected in MISREAD:
        assert label(text) == expected, text


def test_le_cote_de_chaque_mot():
    for text, side in (
        ("Aucun souci", "positive"),
        ("Arrived without any problem", "positive"),
        ("Cher vendeur, merci pour votre sérieux", "positive"),
        ("Pas mal du tout", "positive"),
        ("Il ne manque rien", "none"),
        ("Un peu cher", "negative"),
        ("Pas mal de retard", "negative"),
        ("Je n'ai jamais été aussi déçu", "negative"),
        ("Je ne vous le recommande pas", "negative"),
        ("Loin d'être parfait", "negative"),
        ("Ils n'ont pas réglé mon problème", "none"),
        ("The top was cracked", "none"),
        ("Bon courage", "none"),
    ):
        assert {s for _, s in read_review(text)["words"]} == ({side} - {"none"}), text


def test_cinq_etoiles_et_un_reproche_signale_seulement_avec_les_mots_de_la_liste():
    for text, flagged in (
        ("Doesn't work", True),
        ("Escroquerie, à fuir", True),
        ("Remboursement refusé après trois mails", True),
        ("Produit non conforme à la commande", True),
        ("Personne ne décroche au service client", False),
    ):
        got = read_review(text, 5)
        assert (got["label"], got["review"]) == ("positive", flagged), text
    assert sum(read_review(text, 5)["review"] for text, _ in NEW) == 3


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
    assert read_review("On ne m'y reprendra pas.")["reason"] == "no rating: no listed word that counts"
    assert read_review("Rapide mais cher")["reason"] == "no rating: listed words point both ways"
    assert read_review("Parfait")["reason"] == "no rating: listed praise only, not taken as positive"
    assert read_review("Nul")["reason"] == "no rating: listed complaints only"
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
        got = read_review("Nul", stars)
        assert (got["source"], got["skipped"]) == ("words", "rating outside the scale, not used")
    for stars in ("4", float("nan"), True):
        got = read_review("Nul", stars)
        assert (got["source"], got["skipped"]) == ("words", "rating is not a number, not used")


def test_production_encodages():
    zero, bom, nbsp = chr(0x200B), chr(0xFEFF), chr(0xA0)
    for text in (unicodedata.normalize("NFD", "Très déçu"), "tres decu", "TRÈS DÉÇU", f"dé{zero}çu",
                 f"{bom}déçu", f"très{nbsp}déçu 😡"):
        assert label(text) == "negative", repr(text)
    assert label("It doesn’t work, not good") == "negative"
    assert label("Produit reçu\r\nPas conforme") == "negative"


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
    assert read_review("a" * MAX_CHARS)["reason"] == "no rating: no listed word that counts"
