"""Tests du niveau N0 : la bonne page, dans les droits de la personne, mot pour mot."""

import time
import unicodedata

import pytest

from n0 import MAX_PASSAGE, MAX_TERMS, build_index, find, split, terms

BASE = [
    {"id": "teletravail", "title": "Télétravail", "updated": "2026-03-02", "readers": ["tous"],
     "text": "Le télétravail est ouvert après six mois d’ancienneté, à raison de 2 jours par semaine.\n"
             "Le télétravail n’est pas ouvert aux stagiaires."},
    {"id": "conges", "title": "Congés payés", "updated": "2025-11-10", "readers": ["tous"],
     "text": "Chaque salarié acquiert 2,5 jours ouvrables par mois travaillé.\n"
             "La demande se dépose 15 jours avant le départ."},
    {"id": "frais", "title": "Notes de frais", "updated": "2026-01-15", "readers": ["tous"],
     "text": "Les notes de frais se déposent avant le 5 du mois suivant.\nUn repas est remboursé jusqu’à 20 €."},
    {"id": "salaires", "title": "Grille des salaires", "updated": "2026-02-01", "readers": ["rh"],
     "text": "La prime de télétravail des cadres est fixée par la direction."},
]

INDEX = build_index(BASE)


def ids(question, groups=("tous",), index=INDEX, limit=3):
    return [p["id"] for p in find(question, index, list(groups), limit)["passages"]]


def test_point_de_rupture_la_page_partage_les_mots_sans_repondre():
    """« Quel est le montant de la prime de télétravail ? » : la page Télétravail ne parle d'aucune prime."""
    found = find("Quel est le montant de la prime de télétravail ?", INDEX, ["tous"])["passages"]
    assert [p["id"] for p in found] == ["teletravail"]
    assert "prime" not in found[0]["text"] and "montant" not in found[0]["text"]
    # Témoin : une question à laquelle la base répond rend la phrase qui répond.
    assert "2,5 jours" in find("Combien de jours de congés par mois ?", INDEX, ["tous"])["passages"][0]["text"]


def test_point_de_rupture_vacances_ne_trouve_pas_conges_payes():
    """« Combien de vacances par an ? » ne trouve rien ; avec « congés », la page sort."""
    assert find("Combien de vacances par an ?", INDEX, ["tous"]) == {"searched": 3, "passages": []}
    assert ids("Combien de congés par an ?") == ["conges"]


def test_le_verbe_ne_trouve_pas_le_nom():
    """Docstring : « peut-on télétravailler ? » ne trouve pas la page qui dit « télétravail »."""
    assert find("Peut-on télétravailler ?", INDEX, ["tous"]) == {"searched": 3, "passages": []}
    page = build_index([{"id": "a", "title": "Teleworking", "text": "Teleworking is open to all.", "readers": ["tous"]}])
    assert find("Can I telework?", page, ["tous"])["passages"] == []
    assert len(find("teleworking", page, ["tous"])["passages"]) == 1


def test_le_passage_revient_mot_pour_mot_avec_sa_source():
    assert find("stagiaires", INDEX, ["tous"])["passages"] == [
        {"id": "teletravail", "title": "Télétravail", "updated": "2026-03-02", "readers": ["tous"],
         "text": BASE[0]["text"]}]


def test_droits_un_passage_interdit_n_est_ni_classe_ni_compte_ni_mentionne():
    question = "prime de télétravail des cadres"
    assert ids(question, ["tous", "rh"])[0] == "salaires"
    without = build_index([d for d in BASE if d["id"] != "salaires"])
    # Le même résultat que si le document n'existait pas.
    assert find(question, INDEX, ["tous"]) == find(question, without, ["tous"])
    assert find("grille des salaires", INDEX, ["tous"])["passages"] == []


def test_droits_sans_groupe_rien_n_est_regarde():
    assert find("congés", INDEX, []) == {"searched": 0, "passages": []}
    assert find("congés", INDEX, ["inconnu"]) == {"searched": 0, "passages": []}


def test_droits_un_groupe_donne_en_chaine_est_refuse():
    """Une chaîne se lirait lettre par lettre."""
    with pytest.raises(TypeError, match="groups must be a list of group names"):
        find("congés", INDEX, "tous")


def test_un_document_sans_groupe_ou_sans_texte_est_signale_et_les_autres_passent():
    index = build_index([
        {"id": "a", "title": "A", "text": "secret"},
        {"id": "b", "title": "B", "text": "secret", "readers": []},
        {"id": "c", "title": "C", "text": "secret", "readers": "rh"},
        {"id": "scan", "title": "Scan", "text": " \r\n ", "readers": ["tous"]},
        {"id": "vide", "title": "Vide", "text": None, "readers": ["tous"]},
        BASE[1],
    ])
    refused = "no list of groups allowed to read it"
    assert index["not_indexed"] == [
        {"id": "a", "reason": refused}, {"id": "b", "reason": refused}, {"id": "c", "reason": refused},
        {"id": "scan", "reason": "no text in it"}, {"id": "vide", "reason": "no text in it"}]
    assert ids("secret congés", ["tous", "rh", "r", "h"], index) == ["conges"]


def test_rien_trouve_ne_se_confond_pas_avec_pas_regarde():
    assert find("piscine", INDEX, ["tous"]) == {"searched": 3, "passages": []}
    for question in ("", "   ", "?", "Qu’est-ce que c’est ?"):
        assert find(question, INDEX, ["tous"]) == {"searched": 0, "passages": []}
    assert find("congés", build_index([]), ["tous"]) == {"searched": 0, "passages": []}


def test_deux_versions_d_une_regle_sortent_toutes_les_deux_avec_leur_date():
    old = {**BASE[2], "id": "frais-2019", "updated": "2019-05-01"}
    found = find("remboursement des repas : notes de frais", build_index([old, BASE[2]]), ["tous"])["passages"]
    assert [(p["id"], p["updated"]) for p in found] == [("frais-2019", "2019-05-01"), ("frais", "2026-01-15")]
    undated = {key: value for key, value in BASE[2].items() if key != "updated"}
    assert find("frais", build_index([undated]), ["tous"])["passages"][0]["updated"] is None


def test_it_en_capitales_est_un_service_it_en_minuscules_un_pronom():
    index = build_index([{"id": "it", "title": "Support", "text": "Appelez l’IT au 4512.", "readers": ["tous"]},
                         {"id": "autre", "title": "Printer", "text": "Restart it twice.", "readers": ["tous"]}])
    assert ids("Comment joindre l’IT ?", index=index) == ["it"]
    assert ids("is it?", index=index) == []


def test_mots_accents_pluriels_et_caracteres_invisibles():
    assert terms("Les CONGÉS de l’équipe, 5 jours") == ["conge", "equipe", "5", "jour"]
    assert terms("con\u00adgés \ufeffpayés") == ["conge", "paye"]
    assert ids(unicodedata.normalize("NFD", "congé payé")) == ["conges"]
    assert ids("notes\u00a0de\u202ffrais 😀") == ["frais"]


def test_le_decoupage_respecte_lignes_et_phrases():
    sentence = "a" * 98 + ". "
    assert [len(p) for p in split(sentence * 13)] == [MAX_PASSAGE - 1, 99]
    long = "a" * (MAX_PASSAGE + 1)
    assert split(long) == [long]  # une phrase plus longue reste entière
    assert split("\ufeffUn.\r\nDeux.\rTrois.") == ["Un.\nDeux.\nTrois."]
    emoji = "😀" * 700 + "\n" + "b" * 499
    assert split(emoji) == [emoji]


def test_l_exception_peut_tomber_dans_le_passage_suivant():
    text = "Le parking est ouvert à tous. " + "Il se trouve rue Basse. " * 60 + "Sauf le dimanche."
    index = build_index([{"id": "p", "title": "Parking", "text": text, "readers": ["tous"]}])
    first = find("Le parking est ouvert à qui ?", index, ["tous"])["passages"][0]
    assert "ouvert à tous" in first["text"] and "dimanche" not in first["text"]


def test_limites():
    assert len(ids("frais congés télétravail", limit=1)) == 1
    assert ids("frais", limit=0) == ids("frais", limit=-1) == []
    # À score égal, l'ordre de l'index.
    twins = [{"id": i, "title": "", "text": "même texte", "readers": ["tous"]} for i in range(3)]
    assert ids("texte", index=build_index(twins)) == [0, 1, 2]


def test_production_question_enorme_seuls_cent_mots_differents_comptent():
    index = build_index([{"id": "x", "title": "", "text": "dernier", "readers": ["tous"]}])
    padding = " ".join(f"mot{i}" for i in range(MAX_TERMS))
    assert ids(padding + " dernier", index=index) == []
    assert ids(padding[:-6] + " dernier", index=index) == ["x"]
    started = time.monotonic()
    find("congés " * 200_000, INDEX, ["tous"])
    assert time.monotonic() - started < 30


def test_production_une_base_de_plusieurs_milliers_de_passages():
    documents = [{"id": i, "title": f"Page {i}", "text": f"Procédure numéro {i} du service {i % 7}. " * 40,
                  "readers": ["tous"]} for i in range(3000)]
    index = build_index(documents)
    started = time.monotonic()
    assert ids("procédure numéro 1234", index=index)[0] == 1234
    assert time.monotonic() - started < 10
