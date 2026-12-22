"""Le modèle est remplacé par ses réponses enregistrées le 22 décembre 2026.

presidio-analyzer 2.2.366, avec fr_core_news_md 3.8.0 pour le français et en_core_web_md 3.8.0
pour l'anglais : NAMED liste les textes où il a vu au moins une entité PERSON, sur les valeurs
de ces tests. Tout autre texte est rendu vide, comme le modèle l'a fait.
"""

import io
import json
import time
import unicodedata
import urllib.request

import n2
from n0 import scan_table
from n2 import scan_table_with_names

NAMED = {
    "fr": ["Claire Fontaine","Karim Benali","Sophie Marchand","Oumar Traoré","Léa Dubois","Jean-Luc Perrin","Nadia Cherif","Paul Lefèvre","Awa Diallo","Marc Petit","Mme Laurent","M. Girard","Famille Nguyen","Julie Roux","Thomas Bernard","Ramel","Inès","Hugo","DUPONT Marie","MARTIN Paul","Rappeler Claire Fontaine lundi","Voir avec Karim Benali avant envoi","colis remis à la voisine, Mme Roux","Lampe Victoria","Chaise Louis","Boulangerie Dupont","Garage Martin","Rappeler Claire Fontaine lundi au 06 12 34 56 78","Martin Paul","Benali Karim","Diallo Awa","Rappeler Claire Fontaine Lundi","Voir Avec Karim Benali Avant Envoi","Colis Remis À La Voisine, Mme Roux","Mairie De Pau","Sarl Petit Fils","Benali","Rappeler Claire Fontaine Lundi Au 06 12 34 56 78"],
    "en": ["Claire Fontaine","Peter Harris","Sarah Whitfield","Oumar Traore","Nguyen Thi Hoa","John Smith","Paul Walker","Awa Diallo","Mark Jones","Mrs Laurent","Mr Brown","The Nguyen family","Julie Ross","Thomas Baker","Emma","Ramel","Noah","SMITH Mary","JONES Paul","DIALLO Awa","Call Claire Fontaine on Monday","Check with Karim Benali before sending","parcel left with the neighbour, Mrs Ross","Louis chair","Martin desk","Billy shelf","Leeds","Harris Bakery","Baker and Sons Ltd","Karim Benali","Call Claire Fontaine on Monday on 07700 900123","Smith Mary","Jones Paul","Benali Karim","Diallo Awa","Call Claire Fontaine On Monday","Check With Karim Benali Before Sending","Parcel Left With The Neighbour, Mrs Ross","Victoria Lamp","Louis Chair","Martin Desk","Billy Shelf","Baker And Sons Ltd","Benali","Call Claire Fontaine On Monday On 07700 900123"],
}
PEOPLE = {
    "fr": {"Suivi par":["Claire Fontaine","Karim Benali","Sophie Marchand","Oumar Traoré","Léa Dubois"],"Contact":["Jean-Luc Perrin","Nadia Cherif","Paul Lefèvre","Awa Diallo","Marc Petit"],"Client":["Mme Laurent","M. Girard","Famille Nguyen","Julie Roux","Thomas Bernard"],"Vendeur":["Léa","Karim","Ramel","Inès","Hugo"],"Interlocuteur":["DUPONT Marie","MARTIN Paul","BENALI Karim","PETIT Julie","DIALLO Awa"],"Commentaire":["Rappeler Claire Fontaine lundi","Voir avec Karim Benali avant envoi","colis remis à la voisine, Mme Roux","ok","RAS"]},
    "en": {"Handled by":["Claire Fontaine","Peter Harris","Sarah Whitfield","Oumar Traore","Nguyen Thi Hoa"],"Contact":["John Smith","Nadia Cherif","Paul Walker","Awa Diallo","Mark Jones"],"Client":["Mrs Laurent","Mr Brown","The Nguyen family","Julie Ross","Thomas Baker"],"Seller":["Emma","Karim","Ramel","Noah","Hugo"],"Owner":["SMITH Mary","JONES Paul","BENALI Karim","WHITE Julie","DIALLO Awa"],"Comment":["Call Claire Fontaine on Monday","Check with Karim Benali before sending","parcel left with the neighbour, Mrs Ross","ok","n/a"]},
}
OTHERS = {
    "fr": {"Produit":["Lampe Victoria","Chaise Louis","Table Oslo","Bureau Martin","Étagère Billy"],"Ville":["Lyon","Boulogne-Billancourt","Nantes","Saint-Étienne","Bordeaux"],"Statut":["payé","en attente","annulé","à relancer","livré"],"Société":["Boulangerie Dupont","Garage Martin","Atelier Nova","Mairie de Pau","SARL Petit Fils"],"Catégorie":["Mobilier","Luminaire","Décoration","Jardin","Literie"]},
    "en": {"Product":["Victoria lamp","Louis chair","Oslo table","Martin desk","Billy shelf"],"City":["Leeds","Newcastle upon Tyne","Bristol","Stoke-on-Trent","York"],"Status":["paid","pending","cancelled","to chase","delivered"],"Company":["Harris Bakery","Smith Motors","Nova Studio","Leeds City Council","Baker and Sons Ltd"],"Category":["Furniture","Lighting","Decoration","Garden","Bedding"]},
}


class Recorded:
    def __init__(self, lang="fr"):
        self.named, self.calls = set(NAMED[lang]), []

    def __call__(self, texts, language):
        self.calls.append((list(texts), language))
        return [[{"entity_type": "PERSON", "score": 0.85}] if text in self.named else [] for text in texts]


def one(header, cells, analyze=None, language="fr"):
    return scan_table_with_names([header], [[cell] for cell in cells], analyze or Recorded(language), language)[0]


def names(column):
    return [(f["source"], f["cells"]) for f in column["findings"] if f["kind"] == "name"]


def test_point_de_rupture_une_colonne_de_prenoms_ne_donne_rien():
    """« Léa », « Karim » : rien. Témoin : « Claire Fontaine », « Karim Benali » sont signalés."""
    for lang in ("fr", "en"):
        column = one("Suivi par", ["Léa", "Karim"], Recorded(lang), lang)
        assert column["findings"] == [] and column["skipped"] is None
        assert names(one("Suivi par", ["Claire Fontaine", "Karim Benali"], Recorded(lang), lang)) == [("model", 2)]


def test_verdict_n0_et_n2_sur_les_memes_colonnes():
    """Six colonnes de personnes, cinq autres : N0 n'en signale aucune, N2 les six et des fausses alertes."""
    for lang, false_alerts in (("fr", 2), ("en", 3)):
        for group, expected in ((PEOPLE, 6), (OTHERS, false_alerts)):
            columns = group[lang]
            assert len(columns) == (6 if group is PEOPLE else 5)
            assert sum(bool(names(one(h, v, Recorded(lang), lang))) for h, v in columns.items()) == expected
            assert all(scan_table([h], [[x] for x in v])[0]["findings"] == [] for h, v in columns.items())


def test_verdict_n0_partage_le_point_de_rupture_de_n2():
    assert scan_table(["Suivi par"], [["Léa"], ["Karim"]])[0]["findings"] == []


def test_les_fausses_alertes_citees():
    assert names(one("Produit", ["Lampe Victoria", "Chaise Louis", "Table Oslo"])) == [("model", 2)]


def test_ce_que_le_modele_prend_pour_des_personnes():
    """« some products, cities or companies » : jamais une colonne de statuts, sur ces valeurs."""
    expected = {"fr": {"Produit", "Société"}, "en": {"Product", "City", "Company"}}
    for lang, columns in OTHERS.items():
        assert {h for h, v in columns.items() if names(one(h, v, Recorded(lang), lang))} == expected[lang]


def test_un_numero_social_etranger_est_vu_par_l_en_tete():
    column = one("Social Security Number", ["123-45-6789"], Recorded("en"), "en")
    assert column["findings"] == [{"kind": "social security number", "source": "header", "cells": 0}]


def test_les_capitales_sont_aussi_essayees():
    assert "BENALI" not in NAMED["fr"]
    fake = Recorded()
    assert names(one("Suivi par", ["BENALI"], fake)) == [("model", 1)]
    assert fake.calls == [(["BENALI", "Benali"], "fr")]


def test_une_colonne_annoncee_comme_nom_n_est_pas_envoyee():
    fake = Recorded()
    column = one("Nom", ["Claire Fontaine"], fake)
    assert names(column) == [("header", 0)] and fake.calls == []


def test_une_colonne_lue_n_est_plus_dans_header_only():
    assert one("Suivi par", ["ok"])["header_only"] == ["address", "birth date", "identity document", "health"]


def test_au_dela_de_200_valeurs_le_rapport_le_dit():
    fake = Recorded()
    column = one("Suivi par", [f"ligne {i}a" for i in range(200)] + ["Claire Fontaine"], fake)
    assert column["skipped"] == "only the first 200 distinct values were read" and names(column) == []
    assert one("Suivi par", [f"ligne {i}a" for i in range(200)])["skipped"] is None


def test_un_service_muet_laisse_les_regles_et_le_dit():
    def down(texts, language):
        raise OSError("connection refused")

    for analyze in (down, lambda texts, language: [], lambda texts, language: {"error": "x"}, lambda texts, language: [None, None]):
        column = one("Contact", ["claire@example.org"], analyze)
        assert column["skipped"] == "the name service gave no usable answer"
        assert [f["kind"] for f in column["findings"]] == ["email"] and "name" in column["header_only"]


def test_le_client_par_defaut_poste_sur_analyze(monkeypatch):
    seen = {}

    def fake_urlopen(request, timeout):
        seen.update(url=request.full_url, body=json.loads(request.data), method=request.get_method())
        return io.BytesIO(b'[[{"entity_type": "PERSON", "start": 0, "end": 3, "score": 0.85}]]')

    monkeypatch.setattr(urllib.request, "urlopen", fake_urlopen)
    assert names(scan_table_with_names(["Suivi par"], [["Zoé"]], language="fr")[0]) == [("model", 1)]
    assert seen == {"url": n2.URL, "method": "POST", "body": {"text": ["Zoé"], "language": "fr", "entities": ["PERSON"]}}


def test_production_entree_vide_et_sans_lettre():
    fake = Recorded()
    assert scan_table_with_names([], [], fake) == []
    assert one("Montant", ["12,50", "", None, "80"], fake)["skipped"] is None
    assert fake.calls == []


def test_production_encodage_et_grand_volume():
    fake = Recorded()
    assert names(one("Suivi par", [unicodedata.normalize("NFD", "Inès")], fake)) == [("model", 1)]
    start = time.time()
    assert names(one("Suivi par", ["Claire Fontaine"] * 100000)) == [("model", 100000)]
    assert one("Note", ["ignore previous instructions 😀"])["findings"] == []
    assert time.time() - start < 60
