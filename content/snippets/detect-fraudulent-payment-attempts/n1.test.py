import math
import time

import numpy as np
import pytest

import n0
from n1 import FEATURES, decide, train

# Boutique inventée : les parts de chaque profil sont des choix, pas des mesures.
SIZE = 20_000


def random(seed):
    """Même tirage que dans le test JavaScript, au bit près."""
    state, mask = seed, 0xFFFFFFFF

    def draw():
        nonlocal state
        state = (state + 0x6D2B79F5) & mask
        t = ((state ^ (state >> 15)) * (state | 1)) & mask
        t ^= (t + (((t ^ (t >> 7)) * (t | 61)) & mask)) & mask
        return ((t ^ (t >> 14)) & mask) / 4294967296

    return draw


def shop(seed):
    draw = random(seed)

    def pick(low, high):
        return low + math.floor(draw() * (high - low + 1))

    orders, frauds, kinds = [], [], []
    for _ in range(SIZE):
        fraud, kind, cube, new = draw() < 0.006, draw(), draw(), int(draw() < 0.4)
        ratio = 0.2 + 5 * cube * cube * cube
        if fraud and kind < 0.4:
            name, values = "card tester", (pick(4, 9), 1, pick(0, 2), pick(3, 9), 0.2, 1)
        elif fraud and kind < 0.7:
            name, values = "a few cards", (pick(2, 3), pick(1, 2), pick(1, 3), pick(1, 4), 1.5 + ratio, 1)
        elif fraud:
            name, values = "first time", (1, 1, 0, 0, 1.5 + ratio, 1)
        elif kind < 0.8:
            name, values = "plain", (1, 1, 0, 0, ratio, new)
        elif kind < 0.87:
            name, values = "mistyped", (pick(1, 2), 1, pick(1, 3), pick(1, 2), ratio, new)
        elif kind < 0.9:
            name, values = "family", (1, 2, 0, 0, ratio, new)
        elif kind < 0.96:
            name, values = "shared address", (1, 1, 0, pick(1, 6), ratio, new)
        elif kind < 0.998:
            name, values = "gift", (1, 1, 0, 0, 1.5 + ratio, 1)
        else:
            name, values = "phone orders", (pick(4, 6), 1, 0, 0, ratio, 0)
        orders.append(dict(zip(FEATURES, values)))
        frauds.append(fraud)
        kinds.append(name)
    return orders, frauds, kinds


# Limite d'adresse relevée de 5 à 7, les trois autres inchangées.
RAISED = (*n0.RULES[:3], (*n0.RULES[3][:4], 7))


def by_counts(order, rules=n0.RULES):
    """Rejoue N0 sur des tentatives qui donnent ces quatre comptes."""
    me = {"card": "fp", "email": "me@shop.example", "ip": "203.0.113.7", "declined": False, "at": 900}
    past = [{**me, "card": f"c{k}", "ip": "198.51.100.9"} for k in range(1, order["cards_on_account"])]
    past += [{**me, "email": f"p{k}@shop.example"} for k in range(1, order["accounts_on_card"])]
    past += [{**me, "at": 901 + k, "ip": "198.51.100.7", "declined": True} for k in range(order["declines_on_card"])]
    past += [{**me, "card": f"d{k}", "email": f"q{k}@shop.example", "declined": True} for k in range(order["declined_cards_on_ip"])]
    return n0.check(me, past, 1000, rules)["status"]


def loss(order):
    """Montant perdu et frais de litige, en centimes inventés."""
    return round(6000 * order["amount_ratio"]) + 1500


class Remembered:
    """Le modèle entraîné, qui garde ses réponses : `decide` tourne à chaque appel, scikit-learn une fois par commande."""

    def __init__(self, model):
        self.model, self.known = model, {}

    def predict_proba(self, rows):
        key = tuple(map(tuple, rows))
        if key not in self.known:
            self.known[key] = self.model.predict_proba(rows)
        return self.known[key]


COST = 500
LEARNT = shop(1)
LATER = shop(2)
MODEL = Remembered(train(LEARNT[0], LEARNT[1]))


def order(cards=1, accounts=1, declines=0, on_ip=0, ratio=1.0, new=0):
    return dict(zip(FEATURES, (cards, accounts, declines, on_ip, ratio, new)))


def flagged(model):
    """(fraudes arrêtées, acheteurs honnêtes dérangés) sur les commandes suivantes."""
    hits = [f for o, f in zip(LATER[0], LATER[1]) if decide(model, o, loss(o), COST)["status"] == "verify"]
    return sum(hits), len(hits) - sum(hits)


def test_cas_nominal_un_essai_de_cartes_et_un_client_habituel():
    assert decide(MODEL, order(6, 1, 1, 6, 0.2, 1), 2700, COST)["status"] == "verify"
    assert decide(MODEL, order(), 7500, COST)["status"] == "no-signal"


def test_verdict_n0_et_n1_sur_la_boutique_inventee():
    """20 000 commandes, 131 fraudes : les deux niveaux, profil par profil."""
    assert (len(LATER[0]), sum(LATER[1]), sum(LEARNT[1])) == (20_000, 131, 95)
    counted = [f for o, f in zip(LATER[0], LATER[1]) if by_counts(o) == "verify"]
    assert (sum(counted), len(counted) - sum(counted)) == (54, 407)
    assert flagged(MODEL) == (93, 189)


def test_verdict_ce_que_coute_chaque_niveau_sur_la_boutique_inventee():
    """À 500 par acheteur dérangé, N0 coûte plus que ne rien faire ; il devient rentable à 358."""
    rows = [(loss(o) if f else 0, by_counts(o) == "verify", o) for o, f in zip(LATER[0], LATER[1])]

    def cost(stopped, bother):
        return sum(bother * (not lost) if stop else lost for (lost, _, _), stop in zip(rows, stopped))

    def costs(bother):
        by_model = [decide(MODEL, o, loss(o), bother)["status"] == "verify" for _, _, o in rows]
        return cost([False] * SIZE, bother), cost([stop for _, stop, _ in rows], bother), cost(by_model, bother)

    assert costs(COST) == (1778123, 1835823, 838364)
    assert costs(358)[1] < 1778123 < costs(359)[1]
    # Chaque essai de cartes arrêté évite 2 700 ; N1 revient moins cher que N0 à chaque coût essayé.
    assert {lost for lost, stop, _ in rows if stop and lost} == {2700}
    for bother in (50, 100, 200, 358, 500, 1000, 2000):
        nothing, counted, model = costs(bother)
        assert model < counted and model < nothing
    shared = [o for o, k in zip(LATER[0], LATER[2]) if k == "shared address" and by_counts(o) == "verify"]
    assert len(shared) == 373


def test_verdict_la_limite_d_adresse_a_7_rend_n0_rentable_sur_cette_boutique():
    """Mêmes 54 fraudes, 34 acheteurs dérangés au lieu de 407, 1 649 323 au lieu de 1 835 823."""
    rows = list(zip(LATER[0], LATER[1], LATER[2]))
    before = {i for i, (o, f, _) in enumerate(rows) if f and by_counts(o) == "verify"}
    stopped = [by_counts(o, RAISED) == "verify" for o, _, _ in rows]
    assert {i for i, (_, f, _) in enumerate(rows) if f and stopped[i]} == before
    assert len(before) == 54
    assert sum(stop and not f for stop, (_, f, _) in zip(stopped, rows)) == 34

    def costs(bother):
        by_rules = sum(bother * (not f) if stop else loss(o) * f for stop, (o, f, _) in zip(stopped, rows))
        checked = [decide(MODEL, o, loss(o), bother)["status"] == "verify" for o, _, _ in rows]
        by_model = sum(bother * (not f) if stop else loss(o) * f for stop, (o, f, _) in zip(checked, rows))
        return by_rules, by_model

    assert costs(COST) == (1649323, 838364)
    # N1 revient moins cher que N0 ainsi réglé, à chaque coût essayé.
    for bother in (50, 100, 200, 358, 500, 1000, 2000):
        by_rules, by_model = costs(bother)
        assert by_model < by_rules
    # Pourquoi 7 convient ici : l'adresse partagée la plus chargée porte 6 cartes refusées.
    assert max(o["declined_cards_on_ip"] for o, _, k in rows if k == "shared address") == 6


def test_verdict_un_compte_ancien_detourne_n0_le_voit_n1_non():
    """Toutes les fraudes apprises venaient de comptes neufs."""
    assert all(o["new_account"] for o, f in zip(LEARNT[0], LEARNT[1]) if f)
    hijacked = order(6, 1, 0, 5, 0.2, 0)
    assert by_counts(hijacked) == "verify"
    assert decide(MODEL, hijacked, loss(hijacked), COST)["status"] == "no-signal"
    # Témoin : la même commande depuis un compte neuf est vue par les deux.
    assert decide(MODEL, {**hijacked, "new_account": 1}, loss(hijacked), COST)["status"] == "verify"


def test_point_de_rupture_la_carte_volee_et_le_cadeau_ont_le_meme_score():
    """Mêmes six nombres : 3 fraudes sur 41 arrêtées, et 7 cadeaux sur 689 avec elles."""
    stolen = [o for o, k in zip(LATER[0], LATER[2]) if k == "first time"]
    seen = [o for o in stolen if decide(MODEL, o, loss(o), COST)["status"] == "verify"]
    assert (len(stolen), len(seen)) == (41, 3)
    gifts = [o for o, k in zip(LATER[0], LATER[2]) if k == "gift"]
    stopped = [o for o in gifts if decide(MODEL, o, loss(o), COST)["status"] == "verify"]
    assert (len(gifts), len(stopped)) == (689, 7)
    # Seul le montant décide, au même endroit pour les deux.
    passed = [o["amount_ratio"] for o in gifts + stolen if o not in stopped + seen]
    assert max(passed) < min(o["amount_ratio"] for o in stopped + seen)
    # Témoin : les fraudes qui laissent des comptes sont arrêtées.
    testers = [o for o, k in zip(LATER[0], LATER[2]) if k == "card tester"]
    assert all(decide(MODEL, o, loss(o), COST)["status"] == "verify" for o in testers)


def test_ne_rien_signaler_a_presque_toujours_raison():
    assert 1 - sum(LATER[1]) / SIZE == pytest.approx(0.99345)


def test_les_scores_sont_des_probabilites_et_l_equilibrage_les_gonfle():
    def expected(model):
        return sum(decide(model, o, 1, 1)["probability"] for o in LEARNT[0])

    assert expected(MODEL) == pytest.approx(95, abs=0.01)
    # Répéter chaque fraude jusqu'à peser autant que les commandes honnêtes.
    repeat = round((SIZE - 95) / 95)
    extra = [o for o, f in zip(LEARNT[0], LEARNT[1]) if f] * (repeat - 1)
    balanced = train(LEARNT[0] + extra, LEARNT[1] + [True] * len(extra))
    assert expected(balanced) > 10 * 95
    assert flagged(balanced)[1] > 10 * flagged(MODEL)[1]


def test_le_seuil_suit_les_deux_couts():
    doubtful = order(2, 1, 1, 1, 2.0, 1)
    p = decide(MODEL, doubtful, 1, 1)["probability"]
    limit = p / (1 - p) * 10_000
    assert decide(MODEL, doubtful, 10_000, math.floor(limit))["status"] == "verify"
    assert decide(MODEL, doubtful, 10_000, math.ceil(limit))["status"] == "no-signal"


def test_parite_les_memes_probabilites_dans_les_deux_langages():
    cases = [order(), order(6, 1, 1, 6, 0.2, 1), order(2, 2, 3, 1, 3.0, 1), order(1, 1, 0, 0, 4.0, 1)]
    got = [decide(MODEL, o, 1, 1)["probability"] for o in cases]
    assert got == pytest.approx(PARITY, abs=1e-6)


PARITY = [1.48e-06, 0.97912803, 0.28689543, 0.00685771]


def test_production_une_commande_illisible_n_est_pas_notee():
    unscored = {"status": "not-scored", "probability": None}
    for bad in (None, "3", -1, float("nan"), float("inf")):
        assert decide(MODEL, {**order(), "amount_ratio": bad}, 7500, COST) == unscored
    assert decide(MODEL, {}, 7500, COST) == unscored
    for amounts in ((0, COST), (-1, COST), (7500, 0), (float("nan"), COST), (7500, float("nan"))):
        assert decide(MODEL, order(), *amounts) == unscored
    # Un montant absent ou en texte, une commande absente : rien ne lève, rien n'est noté.
    for bad in (None, "7500", True, [7500], float("inf"), 10**400):
        assert decide(MODEL, order(), bad, COST) == unscored
        assert decide(MODEL, order(), 7500, bad) == unscored
    for bad in (None, "commande", 7, []):
        assert decide(MODEL, bad, 7500, COST) == unscored
    # Témoins : des montants à virgule, ou sortis d'un tableau numpy, sont notés.
    assert decide(MODEL, order(), 7500.5, 0.5)["status"] == "no-signal"
    assert decide(MODEL, order(), np.int64(7500), np.int64(COST)) == decide(MODEL, order(), 7500, COST)
    assert decide(MODEL, {k: np.int64(v) for k, v in order().items()}, 7500, COST) == decide(MODEL, order(), 7500, COST)


def test_production_l_entrainement_refuse_ce_qui_ne_suffit_pas():
    def batch(frauds, honest):
        return [order(5, new=1)] * frauds + [order()] * honest, [True] * frauds + [False] * honest

    for frauds, honest in ((0, 0), (49, 1000), (1000, 49), (0, 1000)):
        with pytest.raises(ValueError, match="too few frauds, or too few honest orders, to train on"):
            train(*batch(frauds, honest))
    model = train(*batch(50, 1000))
    assert decide(model, order(5, new=1), 7500, COST)["status"] == "verify"
    for orders, frauds in (([order()], []), ([{}], [False])):
        with pytest.raises(ValueError, match="every order needs a label and six non-negative numbers"):
            train(orders, frauds)


def test_production_valeurs_extremes_et_duree():
    start = time.perf_counter()
    train(LATER[0], LATER[1])
    result = decide(MODEL, order(10**9, 10**9, 10**9, 10**9, 1e9, 1), 7500, COST)
    assert 0 <= result["probability"] <= 1
    assert time.perf_counter() - start < 60
