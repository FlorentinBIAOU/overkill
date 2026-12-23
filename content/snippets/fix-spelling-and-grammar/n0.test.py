"""
Le serveur LanguageTool est remplacé par ses propres réponses, enregistrées le
23 décembre 2026 sur la version 6.6 (règles françaises d'origine) : elles sont
recopiées ici, réduites aux champs que l'extrait lit.

Ce que ces tests prouvent : ce que l'extrait fait de ces réponses. Ce qu'ils ne
prouvent pas : ce que répondra une autre version de LanguageTool.
"""

import io
import json
import time
import unicodedata
import urllib.error

import n0
import pytest
from _harness.fake_llm import FakeLLM
from n0 import MAX_CHARACTERS, CheckUnavailable, apply, check
from n3 import correct

# [texte, [[place, longueur, règle, type, propositions, message]]]
RECORDED = [
    ["J'ai envoyer le colis.",[[5,7,"R_VAVOIR_VINF","uncategorized",["envoyé"],"Un participe passé est attendu après l’auxiliaire avoir."]]],
    ["La place sera attribuer demain.",[]],
    ["Angélique Kidjo est née à Ouidah.",[[26,6,"FR_SPELLING_RULE","misspelling",["Guida","Quidam","Oudan","Ouides","Oujda"],"Faute de frappe possible trouvée."]]],
    ["Le client a rembourser 150 000 FCFA.",[[10,12,"A_INFINITIF","uncategorized",["à rembourser"],"La préposition « à » est généralement placée avant un verbe à l’infinitif."]]],
    ["Les enfant joue 😀.\r\nIl à mangé.",[[0,10,"D_N","uncategorized",["L'enfant","Les enfants"],"Le déterminant s’accorde avec le nom « enfant »."],[24,7,"A_INFINITIF","uncategorized",["a mangé","à manger"],"Un verbe conjugué ou un infinitif semble plus approprié."]]],
    ["Les clients sont satisfaits.",[]],
    ["Les clientes est satisfait.",[[13,3,"ACCORD_SUJET_VERBE","uncategorized",["sont"],"Le verbe devrait être à la 3ᵉ personne du pluriel."],[17,9,"ETRE_VPPA_OU_ADJ","uncategorized",["satisfaite"],"Vérifiez l’accord en genre et en nombre de « satisfait », le féminin semble plus probable."]]],
    ["L'école est fermé.",[[12,5,"ETRE_VPPA_OU_ADJ","uncategorized",["fermée"],"Le mot masculin « fermé » n’est pas accordé en genre avec le mot féminin « école »."]]],
    ["Koffi N'Guessan habite à Abomey-Calavi.",[[0,5,"FR_SPELLING_RULE","misspelling",["Bouffi","Coffin","Kiffis","Sofi","Kiffa"],"Faute de frappe possible trouvée."],[8,7,"FR_SPELLING_RULE","misspelling",["Gaussan"],"Faute de frappe possible trouvée."],[25,6,"FR_SPELLING_RULE","misspelling",["Abîme-y","Atomes","Arômes","Atome","Abdomen"],"Faute de frappe possible trouvée."],[32,6,"FR_SPELLING_RULE","misspelling",["Calvi","Calai"],"Faute de frappe possible trouvée."]]],
    ["Aïssatou Diallo et son frère habite à Thiès.",[[0,8,"FR_SPELLING_RULE","misspelling",["Aussitôt","Pistou","Ascou","Issou"],"Faute de frappe possible trouvée."],[9,6,"FR_SPELLING_RULE","misspelling",["Dirlo"],"Faute de frappe possible trouvée."]]],
    ["Je viendrais demain à 10 h.",[[3,9,"COND_VS_FUTUR","uncategorized",["viendrai"],"Vérifiez si le verbe « viendrais » ne devrait pas être au futur plutôt qu’au conditionnel."]]],
    ["Kidjo chante.",[[0,5,"FR_SPELLING_RULE","misspelling",["Vidéo","Rideau","Fidji","Hindou","Kilo"],"Faute de frappe possible trouvée."]]],
]


def server(fields):
    """Rejoue la réponse enregistrée. Un texte inconnu est une erreur du test."""
    rows = {text: matches for text, matches in RECORDED}[fields["text"]]
    return {"warnings": {"incompleteResults": False}, "matches": [
        {"offset": o, "length": n, "message": message, "rule": {"id": rule, "issueType": kind},
         "replacements": [{"value": value} for value in values]}
        for o, n, rule, kind, values, message in rows]}


def seen(text, names=()):
    return [(m["before"], m["choices"][:1]) for m in check(text, names=names, post=server)["found"]]


def test_point_de_rupture_une_faute_sans_remarque():
    """« La place sera attribuer demain » ne reçoit rien ; témoin : « J'ai envoyer le colis »."""
    assert seen("La place sera attribuer demain.") == []
    assert seen("J'ai envoyer le colis.") == [("envoyer", ["envoyé"])]


def test_point_de_rupture_un_nom_africain_est_pris_pour_une_faute():
    """« Kidjo » reçoit « Vidéo » ; témoin : donné dans `names`, il n'est plus signalé."""
    assert seen("Kidjo chante.") == [("Kidjo", ["Vidéo"])]
    assert seen("Kidjo chante.", names=["Angélique Kidjo"]) == []


def test_verdict_n0_et_n3_sur_le_point_de_rupture():
    """R4. La réponse de N3 est écrite ici : cela montre ce qu'un modèle apporterait, pas qu'il le fait."""
    text = "La place sera attribuer demain."
    assert seen(text) == []
    double = FakeLLM(response={"text": "La place sera attribuée demain."})
    assert correct(text, client=double)["text"] == "La place sera attribuée demain."
    # Et l'inverse : ce que le modèle laisse, N3 n'en dit rien, quand N0 le relève.
    text = "Je viendrais demain à 10 h."
    assert correct(text, client=FakeLLM(response={"text": text})) == {"text": text, "changes": []}
    assert seen(text) == [("viendrais", ["viendrai"])]


def test_une_regle_peut_proposer_la_mauvaise_sortie():
    """« Le client a rembourser » ne reçoit que « à rembourser »."""
    found = check("Le client a rembourser 150 000 FCFA.", post=server)["found"]
    assert [m["choices"] for m in found] == [["à rembourser"]]


def test_entrees_banales():
    assert seen("Les clientes est satisfait.") == [("est", ["sont"]), ("satisfait", ["satisfaite"])]
    assert seen("Les clients sont satisfaits.") == []
    assert seen("Koffi N'Guessan habite à Abomey-Calavi.") == [
        ("Koffi", ["Bouffi"]), ("Guessan", ["Gaussan"]), ("Abomey", ["Abîme-y"]), ("Calavi", ["Calvi"])]
    assert seen("Koffi N'Guessan habite à Abomey-Calavi.", names=["Koffi N'Guessan", "ABOMEY-CALAVI"]) == []


def test_une_regle_de_grammaire_porte_encore_sur_un_nom_donne():
    assert seen("L'école est fermé.", names=["fermé"]) == [("fermé", ["fermée"])]


def test_ce_qui_est_rendu_pour_une_faute():
    [mistake] = check("L'école est fermé.", post=server)["found"]
    assert mistake.pop("message").startswith("Le mot masculin")
    assert mistake == {"start": 12, "end": 17, "before": "fermé", "unknown_word": False,
                       "choices": ["fermée"], "rule": "ETRE_VPPA_OU_ADJ"}


def test_apply_ecrit_les_choix_et_eux_seuls():
    text = "Les clientes est satisfait."
    est, satisfait = check(text, post=server)["found"]
    assert apply(text, [(est, "sont"), (satisfait, "satisfaites")]) == "Les clientes sont satisfaites."
    assert apply(text, [(est, "sont")]) == "Les clientes sont satisfait."
    assert apply(text, []) == text


def test_production_emoji_et_fins_de_ligne_windows():
    """Le serveur compte un emoji pour deux : la place rendue doit désigner le bon mot."""
    text = "Les enfant joue 😀.\r\nIl à mangé."
    result = check(text, post=server)
    assert [text[m["start"]:m["end"]] for m in result["found"]] == ["Les enfant", "à mangé"]
    assert apply(text, [(m, c) for m, c in zip(result["found"], ["Les enfants", "a mangé"])]) == (
        "Les enfants joue 😀.\r\nIl a mangé.")


def test_production_accents_decomposes():
    result = check(unicodedata.normalize("NFD", "L'école est fermé."), post=server)
    assert result["text"] == "L'école est fermé."
    assert [m["before"] for m in result["found"]] == ["fermé"]


def test_production_un_signe_inconnu_n_est_pas_avale():
    """Un signalement sans aucune lettre reste signalé, même avec une liste de noms."""
    def reply(fields):
        return {"matches": [{"offset": 0, "length": 1, "message": "?", "replacements": [],
                             "rule": {"id": "X", "issueType": "misspelling"}}]}
    assert len(check("∆ oui", names=["Awa"], post=reply)["found"]) == 1


def test_production_vide_et_plafond():
    def never(fields):
        raise AssertionError("aucun appel attendu")
    assert check("", post=never) == {"text": "", "found": []}
    assert check(" \r\n", post=never)["found"] == []
    with pytest.raises(ValueError, match="text longer than 20000 characters"):
        check("a" * (MAX_CHARACTERS + 1), post=never)
    assert check("😀" * MAX_CHARACTERS, post=lambda fields: {"matches": []})["found"] == []


def test_production_grand_texte():
    text = "Les enfant. " * 1600
    rows = [{"offset": 12 * n, "length": 10, "message": "", "replacements": [{"value": "Les enfants"}],
             "rule": {"id": "D_N", "issueType": "uncategorized"}} for n in range(1600)]
    start = time.perf_counter()
    result = check(text, post=lambda fields: {"matches": rows})
    assert apply(text, [(m, "Les enfants") for m in result["found"]]) == "Les enfants. " * 1600
    assert time.perf_counter() - start < 10


def test_production_pas_lu_ne_se_confond_pas_avec_rien_trouve():
    with pytest.raises(CheckUnavailable, match="the server only read a part of the text"):
        check("Oui.", post=lambda fields: {"warnings": {"incompleteResults": True}, "matches": []})
    for reply in ({}, {"matches": None}):
        with pytest.raises(CheckUnavailable):
            check("Oui.", post=lambda fields, reply=reply: reply)

    def down(fields):
        raise urllib.error.URLError("connexion refusée")
    with pytest.raises(CheckUnavailable, match="no usable reply"):
        check("Oui.", post=down)


def test_la_requete_part_vers_votre_serveur(monkeypatch):
    sent = {}

    def fake(url, data, timeout):
        sent.update(url=url, data=data)
        return io.BytesIO(json.dumps({"matches": []}).encode())
    monkeypatch.setattr(n0.urllib.request, "urlopen", fake)
    assert check("Il à soif.")["found"] == []
    assert sent == {"url": "http://localhost:8081/v2/check", "data": b"text=Il+%C3%A0+soif.&language=fr"}

    def refuse(url, data, timeout):
        raise urllib.error.HTTPError(url, 400, "Bad Request", {}, io.BytesIO(b"Error: 'zz' is not a language code"))
    monkeypatch.setattr(n0.urllib.request, "urlopen", refuse)
    with pytest.raises(CheckUnavailable, match="not a language code"):
        check("Oui.", "zz")
