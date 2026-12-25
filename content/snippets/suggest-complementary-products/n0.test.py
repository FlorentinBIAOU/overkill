"""Tests du niveau N0 : compter les produits achetés ensemble."""

import math
import random
import time
import unicodedata

import pytest

from n0 import build_table, clean_id, for_product

SHOP = {name: {} for name in ["coffee", "filters", "filters-4", "mug", "bag", "grinder", "sugar", "descaler", "old"]}
SHOP["filters"] = {"group": "paper filters"}
SHOP["filters-4"] = {"group": "paper filters"}
SHOP["old"] = {"available": False}

ORDERS = (
    [["coffee", "filters", "bag"]] * 30
    + [["coffee", "sugar", "bag"]] * 8
    + [["mug", "bag"]] * 40
    + [["bag"]] * 20
    + [["coffee"]] * 12
    + [["filters"]] * 5
    + [["mug"]] * 30
)

FEW = "fewer orders than min_together hold this product"
NO_PAIR = "no other product shares min_together orders with it"
NO_LIFT = "no companion reaches min_lift"
NOTHING_LEFT = "every companion left is unavailable, unlisted or of the same group"


def row(orders, viewed, catalogue=SHOP, **options):
    return for_product(build_table(orders, catalogue, **options), viewed)


def ids(result):
    return [s["id"] for s in result["suggestions"]]


# Une année à cent commandes par mois ; en décembre seul, deux articles tirés indépendamment.
DECEMBER = [["wreath", "calendar"]] * 12 + [["wreath"]] * 28 + [["calendar"]] * 18 + [["candle"]] * 42
YEAR = DECEMBER + [["candle"]] * 1100
GIFTS = {"wreath": {}, "calendar": {}, "candle": {}}


def test_point_de_rupture_un_produit_vu_dans_quatre_commandes_n_a_aucune_suggestion():
    """« Un moulin vu dans 4 commandes ne reçoit rien ; à la cinquième, il reçoit les filtres. »"""
    four = ORDERS + [["grinder", "filters"]] * 4
    assert row(four, "grinder") == {"orders": 4, "suggestions": [], "reason": FEW}
    assert ids(row(four + [["grinder", "filters"]], "grinder")) == ["filters"]


def test_point_de_rupture_deux_articles_de_decembre_sortent_apparies():
    """« Deux articles vendus en décembre seulement, sans lien, sortent appariés. »"""
    assert row(YEAR, "wreath", GIFTS)["suggestions"] == [
        {"id": "calendar", "together": 12, "support": 0.01, "confidence": 0.3, "lift": 12.0}
    ]
    # Témoin : sur les seules commandes de décembre, les deux tirages sont indépendants.
    assert row(DECEMBER, "wreath", GIFTS) == {"orders": 40, "suggestions": [], "reason": NO_LIFT}
    assert 12 * len(DECEMBER) / (40 * 30) == 1.0


def test_entree_banale_le_cafe_propose_les_filtres_puis_le_sucre():
    assert build_table(ORDERS, SHOP)["orders"] == 145
    assert row(ORDERS, "coffee") == {
        "orders": 50,
        "reason": None,
        "suggestions": [
            {"id": "filters", "together": 30, "support": 0.207, "confidence": 0.6, "lift": 2.486},
            {"id": "sugar", "together": 8, "support": 0.055, "confidence": 0.16, "lift": 2.9},
        ],
    }


def test_le_sac_present_partout_est_ecarte_par_le_lift():
    """Le sac est dans la plupart des paniers : sans seuil de lift, il passe en tête."""
    assert "bag" not in ids(row(ORDERS, "coffee"))
    assert ids(row(ORDERS, "coffee", min_lift=0))[0] == "bag"
    assert row(ORDERS, "mug") == {"orders": 70, "suggestions": [], "reason": NO_LIFT}
    assert ids(row(ORDERS, "mug", min_lift=0)) == ["bag"]


def test_une_paire_vue_trop_peu_de_fois_n_est_pas_montree():
    rare = ORDERS + [["grinder", "descaler"]] * 2 + [["grinder"]] * 5
    assert row(rare, "grinder") == {"orders": 7, "suggestions": [], "reason": NO_PAIR}
    assert ids(row(rare, "grinder", min_together=2)) == ["descaler"]


def test_un_produit_neuf_sans_achat_le_dit():
    assert row(ORDERS, "grinder") == {"orders": 0, "suggestions": [], "reason": FEW}


def test_un_produit_retire_ou_absent_du_catalogue_n_est_pas_propose():
    orders = ORDERS + [["coffee", "old"]] * 20 + [["coffee", "gone"]] * 20
    assert ids(row(orders, "coffee", min_lift=1)) == ["filters", "sugar"]
    only = [["coffee", "old"]] * 6 + [["mug"]] * 9
    assert row(only, "coffee") == {"orders": 6, "suggestions": [], "reason": NOTHING_LEFT}
    # La page d'un produit en rupture garde ses compléments.
    assert ids(row(only, "old")) == ["coffee"]


def test_deux_references_du_meme_produit_ne_se_proposent_pas():
    orders = ORDERS + [["filters", "filters-4"]] * 20
    assert "filters-4" not in ids(row(orders, "filters"))
    assert ids(row(orders, "filters", {**SHOP, "filters": {}, "filters-4": {}})) == ["coffee", "filters-4"]


def test_une_seule_reference_par_groupe_dans_les_suggestions():
    orders = [["coffee", "filters", "filters-4"]] * 6 + [["mug"]] * 9
    assert ids(row(orders, "coffee")) == ["filters"]


def test_un_groupe_vide_ne_reunit_pas_les_produits():
    catalogue = {"a": {"group": ""}, "b": {"group": "  "}, "c": {}}
    assert ids(row([["a", "b"]] * 5 + [["c"]] * 9, "a", catalogue)) == ["b"]


def test_un_article_en_double_dans_un_panier_compte_une_fois():
    orders = [["coffee", "coffee", "filters", "filters "]] * 5 + [["mug"]] * 10
    assert row(orders, "coffee")["suggestions"] == [
        {"id": "filters", "together": 5, "support": 0.333, "confidence": 1.0, "lift": 3.0}
    ]


def test_les_paniers_d_un_seul_article_comptent():
    """Les ôter change le lift de la paire café et filtres."""
    multi = [basket for basket in ORDERS if len(basket) > 1]
    assert row(ORDERS, "coffee")["suggestions"][0]["lift"] == 2.486
    assert [s["lift"] for s in row(multi, "coffee")["suggestions"]] == [2.053, 2.053]


def test_une_reference_hors_catalogue_est_dite_inconnue():
    assert row(ORDERS, "kettle") == {"orders": 0, "suggestions": [], "reason": "not in the catalogue"}
    assert row(ORDERS, "Coffee")["reason"] == "not in the catalogue"


def test_la_substitution_n_est_pas_proposee_alors_que_les_voisinages_se_ressemblent():
    """
    Raison de fermeture de N1 : deux cafés jamais achetés ensemble ont le même
    voisinage, donc une comparaison des voisinages les rapproche.
    """
    catalogue = {name: {} for name in ["brand-a", "brand-b", "filters", "sugar", "mug", "bag"]}
    orders = (
        [["brand-a", "filters", "sugar"]] * 10 + [["brand-b", "filters", "sugar"]] * 10
        + [["mug", "bag"]] * 20 + [["filters"]] * 5
    )
    table = build_table(orders, catalogue, min_together=1, min_lift=0, k=9)["products"]
    vectors = {a: {s["id"]: s["together"] for s in r["suggestions"]} for a, r in table.items()}

    def cosine(a, b):
        dot = sum(n * vectors[b].get(key, 0) for key, n in vectors[a].items())
        return dot / math.hypot(*vectors[a].values()) / math.hypot(*vectors[b].values())

    closest = max((b for b in catalogue if b != "brand-a"), key=lambda b: cosine("brand-a", b))
    assert closest == "brand-b"
    assert max((a for a in catalogue if a != "brand-b"), key=lambda a: cosine("brand-b", a)) == "brand-a"
    assert "brand-b" not in ids(row(orders, "brand-a", catalogue))


def test_un_produit_neuf_n_a_aucun_panier_a_compter():
    assert build_table(ORDERS, SHOP)["products"]["grinder"]["orders"] == 0


def test_production_entree_vide():
    assert build_table([], {}) == {"orders": 0, "skipped": [], "products": {}}
    assert row([], "coffee") == {"orders": 0, "suggestions": [], "reason": FEW}


def test_production_commande_vide_ou_trop_grande_est_listee_et_les_autres_passent():
    wholesale = [f"ref-{i}" for i in range(201)]
    report = build_table([["coffee", "filters"]] * 5 + [[], [" "], wholesale] + [["mug"]] * 5, SHOP)
    assert report["orders"] == 10
    assert report["skipped"] == [
        {"basket": 5, "why": "no product"},
        {"basket": 6, "why": "no product"},
        {"basket": 7, "why": "too many products"},
    ]
    assert ids(for_product(report, "coffee")) == ["filters"]
    assert build_table([wholesale[:200]], SHOP)["skipped"] == []


def test_production_identifiants_accentues_decomposes_et_espaces():
    decomposed = unicodedata.normalize("NFD", "café")
    messy = [chr(0xFEFF) + decomposed + "\r\n", "filtre" + chr(0xA0)]
    orders = [messy] * 5 + [["thé 🍵"]] * 9
    catalogue = {"café": {}, "filtre": {}, "thé 🍵": {}}
    assert ids(row(orders, " café ", catalogue)) == ["filtre"]
    assert clean_id(chr(0x202F) + "A1\t") == "A1"


def test_production_les_ex_aequo_suivent_les_points_de_code():
    low, high = chr(0xFFEE), chr(0x1F375)
    orders = [["a", high, low]] * 5 + [["x"]] * 9
    assert ids(row(orders, "a", {"a": {}, low: {}, high: {}})) == [low, high]


@pytest.mark.parametrize(
    "call, error",
    [
        (lambda: build_table(["coffee"], SHOP), TypeError),
        (lambda: build_table([[22423]], SHOP), TypeError),
        (lambda: build_table([], {"a": {"available": "false"}}), TypeError),
        (lambda: build_table([], {"a": {}, "a ": {}}), ValueError),
        (lambda: build_table([], {" ": {}}), ValueError),
        (lambda: build_table([], SHOP, k=0), ValueError),
        (lambda: build_table([], SHOP, min_together=0), ValueError),
    ],
)
def test_production_une_entree_mal_formee_leve(call, error):
    with pytest.raises(error):
        call()


def test_production_des_identifiants_hostiles_restent_des_identifiants():
    catalogue = {"__proto__": {}, "constructor": {}}
    orders = [["__proto__", "constructor"]] * 5 + [["x"]] * 9
    assert ids(row(orders, "__proto__", catalogue)) == ["constructor"]
    assert row(orders, "toString", catalogue)["reason"] == "not in the catalogue"
    started = time.perf_counter()
    assert clean_id("a" + " " * 200_000 + "b").endswith("b")
    assert time.perf_counter() - started < 2


def test_production_cent_mille_commandes():
    generator = random.Random(1)
    names = [f"p{i}" for i in range(2000)]
    orders = [generator.sample(names, 5) for _ in range(100_000)]
    started = time.perf_counter()
    report = build_table(orders, {name: {} for name in names})
    assert time.perf_counter() - started < 60
    assert report["orders"] == 100_000
