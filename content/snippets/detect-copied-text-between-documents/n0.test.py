import difflib
import time
import unicodedata

import pytest
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from n0 import MAX_DOCUMENT_WORDS, shared_passages

FILTRE = "Rincez le filtre à l’eau claire une fois par semaine, puis laissez-le sécher à l’air libre avant de le remettre en place. Ne branchez jamais l’appareil tant que le filtre est humide."
AVIS = "Ce document est fourni à titre d’information et ne remplace pas la notice du fabricant."
HUGO = "Demain, dès l’aube, à l’heure où blanchit la campagne, je partirai. Vois-tu, je sais que tu m’attends."
COMPOST = "Pour réussir son compost, il faut remuer le tas régulièrement afin de l’aérer. Le marc de café et les épluchures vont dedans. Évitez la viande, qui fait venir les rongeurs."


def report(text, *others, **options):
    return shared_passages(text, [{"id": f"d{n}", "text": other} for n, other in enumerate(others, 1)], **options)


def one(text, *others):
    found = report(text, *others)["passages"]
    assert len(found) == 1, found
    return found[0]


def changes(text, other):
    return [(c["here"], c["there"]) for c in one(text, other)["changes"]]


def test_entree_banale_un_paragraphe_repris_avec_sa_place_des_deux_cotes():
    other = "Bonjour à tous. " + FILTRE + " Bonne journée."
    found = one(FILTRE, other)
    assert (found["id"], found["words"], found["changes"], found["documents"]) == ("d1", 35, [], 1)
    assert found["here"] == {"start": 0, "end": len(FILTRE) - 1, "text": FILTRE[:-1], "quoted": 0}
    assert (found["there"]["start"], found["there"]["text"]) == (16, FILTRE[:-1])
    assert other[found["there"]["start"]:found["there"]["end"]] == FILTRE[:-1]


def test_entree_banale_quelques_mots_changes_ajoutes_ou_retires():
    other = "Rincez le filtre à l’eau tiède une fois par semaine, puis laissez-le bien sécher à l’air libre avant de le remettre en place. Ne branchez jamais tant que le filtre est humide."
    assert changes(FILTRE, other) == [("claire", "tiède"), ("", "bien"), ("l appareil", "")]


def test_point_de_rupture_un_passage_reformule_de_bout_en_bout_ou_traduit():
    phrase = "Rincez le filtre à l’eau claire une fois par semaine"
    for other in ("Chaque semaine, passez le filtre sous le robinet et attendez qu’il soit sec pour le remonter. Un appareil dont le filtre est mouillé doit rester débranché.",
                  "Rinse the filter under clear water once a week, then let it dry in the open air before putting it back in place. Never plug the device in while the filter is damp."):
        for text in (phrase, FILTRE):
            found = report(text, other)
            assert (found["passages"], found["reason"], found["compared"]) == ([], "no shared passage of min_words words", ["d1"])
    # Témoin : un seul mot changé, et la phrase ressort.
    assert changes(phrase, phrase.replace("claire", "tiède")) == [("claire", "tiède")]


def test_point_de_rupture_l_exemple_anglais():
    phrase = "Rinse the filter under clear water once a week and let it dry"
    assert report(phrase, "Every week, hold the filter under the tap and wait until it is dry before you refit it")["passages"] == []
    assert changes(phrase, phrase.replace("clear", "warm")) == [("clear", "warm")]


def test_une_citation_est_comptee_entre_guillemets_de_chaque_cote():
    for before, after in ("«»", "“”", "„“", '""', "‘’"):
        found = one(f"Le poète écrit : {before}{HUGO}{after} La suite parle d’autre chose.", HUGO + " Voilà ce que je voulais dire.")
        assert (found["words"], found["here"]["quoted"], found["there"]["quoted"]) == (20, 20, 0)
    # Un retrait sans guillemets compte zéro ; un pouce n'ouvre pas une citation.
    assert one("Le poète écrit :\n\n    " + HUGO, HUGO)["here"]["quoted"] == 0
    assert one('Un écran de 27" et ' + HUGO + ' puis un de 24" en plus', HUGO)["here"]["quoted"] == 0


def test_une_mention_commune_se_voit_au_nombre_de_documents():
    others = [f"{AVIS} {rest}" for rest in ("Le devis porte sur la toiture.", "La facture concerne deux fenêtres.", FILTRE)]
    found = report(f"{AVIS} Voici nos conseils du mois. {FILTRE}", *others)["passages"]
    assert [(p["id"], p["words"], p["documents"]) for p in found] == [("d1", 16, 3), ("d2", 16, 3), ("d3", 16, 3), ("d3", 35, 1)]


def test_un_paragraphe_deplace_est_vu_et_difflib_le_manque():
    first, second = FILTRE.split(". ")
    moved = f"{second} {first}."
    assert [p["words"] for p in report(FILTRE, moved)["passages"]] == [24, 11]
    blocks = difflib.SequenceMatcher(None, FILTRE.lower().split(), moved.lower().split(), autojunk=False).get_matching_blocks()
    assert len([b for b in blocks if b.size >= 5]) == 1


def test_dix_mots_identiques_au_moins_et_le_plus_long_ecarte():
    text = "un deux trois quatre cinq six sept huit neuf dix onze"
    assert one(text, "un deux trois quatre cinq six sept huit neuf dix A B C D")["words"] == 10
    short = report(text, "un deux trois quatre cinq six sept huit neuf A B C D")
    assert (short["passages"], short["longest_left_out"]) == ([], 9)
    assert report(text, "un deux trois quatre cinq six sept huit neuf A B C D", min_words=9)["passages"][0]["words"] == 9
    assert report(text, "un deux trois A B C D E F G H")["longest_left_out"] == 0
    with pytest.raises(ValueError, match="min_words must be at least 4"):
        report(text, text, min_words=3)


def test_trois_mots_changes_a_la_suite_quatre_non_et_trois_mots_identiques_apres():
    base = "a b c d e f g h i j {} k l m n o p q r s t"
    assert changes(base.format("x y z"), base.format("u v w")) == [("x y z", "u v w")]
    assert [p["words"] for p in report(base.format("x y z w"), base.format("1 2 3 4"))["passages"]] == [10, 10]
    assert one("a b c d e f g h i j x k l", "a b c d e f g h i j y k l")["words"] == 10


def test_un_changement_dans_les_quatre_premiers_mots_fait_commencer_apres():
    assert one(FILTRE, FILTRE.replace("Rincez le filtre", "Rincez ce filtre"))["here"]["text"].startswith("filtre à l’eau")


def test_un_accent_change_est_un_mot_change_pas_un_signe():
    assert changes(FILTRE, FILTRE.replace("sécher", "secher")) == [("sécher", "secher")]
    assert changes("la marge est de -5 % sur la côte nord cette année", "la marge est de 5 % sur la côte nord cette année") == []
    assert changes("la marge est de 1,5 point sur la côte nord cette année", "la marge est de 15 points sur la côte nord cette année") == [("1,5 point", "15 points")]


def test_production_mise_en_forme_encodage_et_cesures():
    other = "\N{ZERO WIDTH NO-BREAK SPACE}RINCEZ le ﬁltre à l'eau\N{NO-BREAK SPACE}claire une fois\r\npar se-\r\nmaine , puis laissez - le sé\xadcher à l´air li\xad\r\nbre avant de le re\N{ZERO WIDTH SPACE}mettre en place 🚚"
    for form in ("NFC", "NFD"):
        found = one(unicodedata.normalize(form, FILTRE), other)
        assert (found["words"], found["changes"]) == (23, [{"here": "laissezle", "there": "laissez le"}])
    assert changes("la mairie de Boulogne-Billancourt ouvre ses portes au public le lundi matin", "la mairie de Boulogne-\nBillancourt ouvre ses portes au public le lundi matin") == []


def test_un_en_tete_de_page_au_milieu():
    assert changes(FILTRE, FILTRE.replace("laissez-le", "laissez-le\nNotice – Page 3\n")) == [("", "notice page 3")]


def test_ce_qui_n_est_pas_trouve_dans_la_docstring():
    assert report(FILTRE, FILTRE.replace("e", "\N{CYRILLIC SMALL LETTER IE}"))["passages"] == []
    # Deux colonnes lues en travers de la page.
    here, there = FILTRE.split(), COMPOST.split()
    mixed = "\n".join(" ".join(here[i:i + 5] + there[i:i + 5]) for i in range(0, 35, 5))
    assert report(FILTRE, mixed)["passages"] == []
    chinese = "我们每周用清水冲洗过滤器一次" * 3
    assert report(chinese, chinese)["reason"] == "the document has fewer words than min_words"


def test_deux_formulaires_remplis_se_ressemblent_par_leurs_intitules():
    form = "Nom et prénom du client : {} Adresse de livraison : {} Date de la commande : {} Signature du client"
    assert one(form.format("Diallo", "Lyon", "lundi"), form.format("Martin", "Lille", "mardi"))["words"] == 15


def test_un_passage_present_deux_fois_dans_l_autre_document_est_montre_une_fois():
    assert one(FILTRE, f"{FILTRE} Entre les deux. {FILTRE}")["there"]["start"] == 0


def test_rien_trouve_n_est_pas_pas_regarde():
    assert report("", FILTRE)["reason"] == "the document has fewer words than min_words"
    assert report(FILTRE)["reason"] == "no other document was compared"
    found = report(FILTRE, "", "Merci pour votre commande.", COMPOST)
    assert (found["too_short"], found["compared"], found["reason"]) == (["d1", "d2"], ["d3"], "no shared passage of min_words words")
    assert report(FILTRE, "Merci.")["reason"] == "no other document was compared"


def test_production_limites_de_taille():
    huge = "mot " * MAX_DOCUMENT_WORDS
    assert MAX_DOCUMENT_WORDS == 100_000
    assert report(huge + "mot", FILTRE)["reason"] == "the document has more than 100,000 words"
    found = report(FILTRE, huge + "mot", FILTRE)
    assert (found["too_large"], found["compared"], len(found["passages"])) == (["d1"], ["d2"], 1)
    assert report(huge, huge)["passages"][0]["words"] == MAX_DOCUMENT_WORDS


def test_production_grand_volume_et_entree_hostile():
    started = time.monotonic()
    table = " ".join(f"le total du mois x{i} y{i} z{i} w{i}" for i in range(12_000))
    assert report(table, table.replace("x", "a").replace("y", "b").replace("z", "c").replace("w", "d"))["longest_left_out"] == 4
    for piece in ("«", '" ', "‘’", "-\n", "a-  ", "\xad", "1."):
        report(piece * 100_000, (piece + "mot ") * 50_000)
    assert time.monotonic() - started < 100


def test_le_niveau_un_ecarte_le_score_d_un_document_ne_montre_pas_la_copie():
    copied = "Le marc de café et les épluchures vont dans le compost, jamais la viande ni les produits laitiers."
    minutes = " ".join(f"La réunion du conseil porte sur le budget, le calendrier et les travaux de la salle numéro {i}." for i in range(30))
    vectors = TfidfVectorizer().fit_transform([copied, f"{minutes} {copied}", COMPOST])
    with_copy, same_subject = cosine_similarity(vectors[0], vectors[1:])[0]
    assert same_subject > with_copy
    assert [p["id"] for p in report(copied, f"{minutes} {copied}", COMPOST)["passages"]] == ["d1"]
