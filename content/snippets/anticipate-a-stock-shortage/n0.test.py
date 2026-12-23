import math
import time
from datetime import date, timedelta

import pytest

from n0 import check_stock


def history(sold, left=50):
    return [{"day": (date(2026, 10, 1) + timedelta(i)).isoformat(), "sold": s,
             "left": left[i] if isinstance(left, list) else left} for i, s in enumerate(sold)]


def cycle(pattern, n=56):
    return [pattern[i % len(pattern)] for i in range(n)]


def flat(n=56):
    return history(cycle([3], n))


BREAD = history(cycle([4, 5, 3, 6, 4, 7, 0]))


def noise(seed):
    state = [seed]

    def step():
        state[0] = state[0] * 48271 % 2147483647
        return state[0]

    return step


def trend_week(y):
    """La droite des moindres carrés, prolongée de sept jours : le niveau N1 écarté."""
    mx, my = (len(y) - 1) / 2, sum(y) / len(y)
    slope = sum((i - mx) * (v - my) for i, v in enumerate(y)) / sum((i - mx) ** 2 for i in range(len(y)))
    return sum(my + slope * (len(y) + d - mx) for d in range(7))


def mean_week(y):
    return 7 * sum(y) / len(y)


def see(*args, **kwargs):
    r = check_stock(*args, **kwargs)
    return r["status"], r["reason"]


def test_point_de_rupture_la_demande_monte_demain_le_code_repond_ok():
    r = check_stock(flat(), 40, [7])
    assert (r["status"], r["rate"], r["reorder_point"], r["cover_days"]) == ("ok", 3, 21, 13.3)
    assert math.ceil(40 / 10) == 4  # canicule : vide le quatrième jour, livraison au septième
    assert math.ceil(40 / 3) == 14  # témoin : au rythme passé, le stock dépasse le délai
    assert check_stock(flat(), 21, [7])["status"] == "order_now"


def test_une_droite_de_tendance_fait_moins_bien_sans_tendance_et_mieux_sur_une_montee():
    nxt = noise(20261223)
    mean_error = trend_error = trend_worse = 0
    for _ in range(200):
        y = [nxt() % 9 for _ in range(63)]
        past, truth = y[:56], sum(y[56:])
        a, b = abs(mean_week(past) - truth), abs(trend_week(past) - truth)
        mean_error, trend_error, trend_worse = mean_error + a, trend_error + b, trend_worse + (b > a)
    assert (round(mean_error / 200, 1), round(trend_error / 200, 1), trend_worse) == (5.9, 6.7, 111)
    ramp = [math.floor(2 + i * i / 300 + 0.5) for i in range(63)]
    assert sum(ramp[56:]) == 95
    assert round(mean_week(ramp[:56])) == 38
    assert round(trend_week(ramp[:56])) == 78
    assert check_stock(history(ramp[:56]), 90, [7])["status"] == "ok"


def test_entree_banale_une_boulangerie_fermee_un_jour_par_semaine():
    assert check_stock(BREAD, 20, [3, 3, 4]) == {
        "status": "order_now", "reason": "stock and open orders are at or below the reorder point",
        "bad_line": None, "usable_days": 56, "rate": 4.14, "reorder_point": 22, "cover_days": 4.8, "late_orders": 0}
    assert see(BREAD, 60, [3, 3, 4]) == ("ok", "above the reorder point at the average rate")


def test_un_rayon_vide_n_est_pas_une_demande_nulle():
    sold = [0 if 30 <= i < 40 else 5 for i in range(56)]
    left = [0 if 30 <= i < 40 else 9 for i in range(56)]
    r = check_stock(history(sold, left), 40, [6])
    assert (r["usable_days"], r["rate"]) == (46, 5)
    assert check_stock(history(sold, 9), 40, [6])["rate"] == 4.11


def test_un_jour_marque_a_sauter_ne_compte_pas():
    days = history([15 if i >= 49 else 3 for i in range(56)])
    assert check_stock(days, 60, [7])["rate"] == 4.5
    marked = [{**d, "skip": True} if d["sold"] == 15 else d for d in days]
    assert check_stock(marked, 60, [7])["rate"] == 3


SHUT = cycle([5, 5, 5, 5, 5, 0, 0])


def marked(sold, **more):
    return [{**d, "skip": True, **more} if d["sold"] == 0 else d for d in history(sold)]


def test_ferme_chaque_week_end_marque_ou_laisse_a_zero_meme_reponse():
    """Les huit jours à venir comptent six jours ouverts : trente ventes, trente-six en stock."""
    late = [{"qty": 100, "due_in_days": 8}]
    zero, skip = check_stock(history(SHUT), 36, [7], late), check_stock(marked(SHUT), 36, [7], late)
    assert (zero.pop("usable_days"), skip.pop("usable_days")) == (56, 40)
    assert zero == skip
    assert (skip["status"], skip["rate"], skip["cover_days"]) == ("ok", 3.57, 10)
    assert check_stock(marked(SHUT), 40, [7])["cover_days"] == 11.2
    # Rayon vide le jour de fermeture : marqué, même réponse ; non marqué, lu comme une rupture.
    assert check_stock(marked(SHUT, left=0), 36, [7], late) == {**skip, "usable_days": 40}
    empty = [{**d, "left": 0} if d["sold"] == 0 else d for d in history(SHUT)]
    assert check_stock(empty, 36, [7], late)["rate"] == 5


def test_l_attente_d_une_commande_se_compte_jour_par_jour():
    """Quatre jours ouverts devant soi : vingt ventes, et non quatre fois la moyenne."""
    def status(stock, due):
        return check_stock(history(SHUT), stock, [4], [{"qty": 100, "due_in_days": due}])["status"]

    assert [status(16, 4), status(20, 4), status(29, 8), status(30, 8)] == [
        "short_before_delivery", "ok", "short_before_delivery", "ok"]
    assert [status(12, 2.5), status(12, 2), status(12, 1e11)] == ["short_before_delivery", "ok", "short_before_delivery"]


def test_une_fermeture_exceptionnelle_sort_de_la_moyenne():
    sold = [0 if 20 <= i < 34 else v for i, v in enumerate(SHUT)]
    days = [{**d, "skip": True} if 20 <= i < 34 else d for i, d in enumerate(history(sold))]
    assert check_stock(days, 40, [7])["rate"] == 3.57
    # Une promotion chaque semaine, marquée, n'est pas une fermeture.
    promo = [{**d, "skip": True} if d["sold"] == 15 else d for d in history(cycle([3, 3, 3, 3, 3, 3, 15]))]
    assert check_stock(promo, 40, [7])["rate"] == 3
    # Un dimanche ouvert sur huit n'efface pas la fermeture ; cinq semaines fermées laissent trop peu de jours.
    sunday = [9 if i == 48 else v for i, v in enumerate(cycle([5, 5, 5, 5, 5, 5, 0]))]
    assert check_stock(marked(sunday), 40, [7])["rate"] == 4.45
    assert check_stock(marked([0 if i < 35 else 5 for i in range(56)]), 40, [7])["status"] == "not_enough_data"
    # Fermé le week-end et deux semaines, tout marqué : la moyenne baisse un peu.
    assert check_stock(marked(sold), 40, [7])["rate"] == 3.26


def test_des_ventes_au_poids_s_arrondissent_juste():
    assert check_stock(history(cycle([0.7])), 7, [3])["cover_days"] == 10
    assert check_stock(history(cycle([0.1])), 0.3, [1])["cover_days"] == 3
    r = check_stock(history(cycle([0.7])), 7, [10])
    assert (r["status"], r["reorder_point"], r["rate"]) == ("order_now", 7, 0.7)
    assert check_stock(history(cycle([0.7])), 7, [3], [{"qty": 5, "due_in_days": 10}])["status"] == "ok"


def test_une_grosse_vente_isolee_gonfle_le_point_de_commande():
    sold = cycle([2, 3, 2, 1, 3, 2, 2])
    sold[40] = 120
    days = history(sold)
    assert check_stock(days, 60, [5])["reorder_point"] == 80
    marked = [{**d, "skip": True} if d["sold"] == 120 else d for d in days]
    assert check_stock(marked, 60, [5])["reorder_point"] == 14


def test_un_delai_fournisseur_variable_releve_le_point_de_commande():
    assert check_stock(flat(), 40, [7])["reorder_point"] == 21
    assert check_stock(flat(), 40, [4, 7, 10])["reorder_point"] == 36


def test_commande_en_route_comptee_trop_tardive_ou_en_retard():
    days = history(cycle([5]))
    assert check_stock(days, 12, [6], [{"qty": 100, "due_in_days": 2}])["status"] == "ok"
    assert see(days, 12, [6], [{"qty": 100, "due_in_days": 8}]) == (
        "short_before_delivery", "stock runs out before an open order arrives, at the usual weekday sales")
    r = check_stock(days, 12, [6], [{"qty": 100, "due_in_days": -2}])
    assert (r["status"], r["late_orders"]) == ("order_now", 1)


@pytest.mark.parametrize("days, lead, reason", [
    (flat(27), [7], "fewer than 28 usable days of sales"),
    ([], [7], "fewer than 28 usable days of sales"),
    (history(cycle([0])), [7], "no sale on any usable day"),
    (flat(), [], "no supplier lead time given"),
])
def test_pas_assez_de_donnees_le_code_le_dit(days, lead, reason):
    r = check_stock(days, 30, lead)
    assert (r["status"], r["reason"], r["cover_days"]) == ("not_enough_data", reason, None)
    assert check_stock(flat(28), 30, [7])["status"] == "ok"


def test_plus_de_vente_sur_un_article_qui_se_vend_compter_le_rayon():
    def stopped(n):
        return history([0 if i >= 56 - n else 5 for i in range(56)])

    assert see(stopped(12), 8, [6]) == ("check_shelf", "no sale lately on an item that usually sells: count the shelf")
    assert check_stock(stopped(3), 80, [6])["status"] == "check_shelf"
    assert check_stock(stopped(2), 80, [6])["status"] == "ok"
    assert check_stock(history(cycle([0, 0, 1, 0, 0])), 9, [6])["status"] == "ok"


def test_stock_nul_negatif_ou_manquant():
    assert see(flat(), 0, [7]) == ("out_of_stock", "nothing left on the shelf")
    assert see(flat(), -4, [7]) == ("bad_data", "recorded stock is negative: count the shelf")
    for stock in (None, "12", float("nan"), True):
        assert see(flat(), stock, [7]) == ("bad_data", "stock is missing or is not a number")


def test_production_un_export_qui_saute_les_jours_sans_vente_est_refuse():
    days = [d for i, d in enumerate(flat()) if i % 7 != 6]
    assert see(days, 30, [5]) == ("bad_data", "a day is missing from the history or out of order")
    assert check_stock(flat()[::-1], 30, [5])["status"] == "bad_data"
    assert check_stock(days, 30, [5])["bad_line"] == 7


DAY = "2026-11-25"


@pytest.mark.parametrize("line", [
    None, "x", {}, {"day": DAY, "sold": -1, "left": 2}, {"day": DAY, "sold": "3", "left": 2},
    {"day": DAY, "sold": 3}, {"day": "25/11/2026", "sold": 3, "left": 2},
    {"day": "2026-02-30", "sold": 3, "left": 2}, {"day": chr(0xFEFF) + DAY, "sold": 3, "left": 2},
    {"day": "２０２６-11-25", "sold": 3, "left": 2}, {"day": "0000-01-01", "sold": 3, "left": 2},
    {"day": date(2026, 11, 25), "sold": 3, "left": 2},
])
def test_production_une_ligne_illisible_est_refusee(line):
    days = flat()
    days[55] = line
    r = check_stock([*history([3] * 4), *days], 30, [5])
    assert (r["reason"], r["bad_line"]) == ("a history line is not a day with its sales and closing stock", 60)


def test_production_des_reglages_impossibles_levent_une_erreur_nommee():
    with pytest.raises(ValueError, match="lead_days must be numbers of days, zero or more"):
        check_stock(flat(), 9, [-1])
    with pytest.raises(ValueError, match="z must be a number, zero or more"):
        check_stock(flat(), 9, [7], z=-1)
    with pytest.raises(ValueError, match="each open order needs a positive qty and a due_in_days"):
        check_stock(flat(), 9, [7], [{"qty": 5}])


def test_production_un_long_historique_est_lu_en_temps_borne():
    days = history(cycle([3], 5600))
    start = time.perf_counter()
    for _ in range(100):
        check_stock(days, 40, [7])
    assert time.perf_counter() - start < 5


def test_parite_des_ventes_au_poids_avec_un_jour_ferme():
    """Les mêmes nombres sont écrits dans la suite JavaScript : un dernier chiffre qui diffère la fait tomber."""
    nxt, sums = noise(11), [0, 0, 0]
    for _ in range(300):
        days = marked([0 if i % 7 == 6 else nxt() % 900 / 100 + 0.1 for i in range(56)])
        r = check_stock(days, (nxt() % 800 + 1) / 10, [nxt() % 9 + 1, nxt() % 9 + 1])
        sums = [sums[0] + round(r["rate"] * 100), sums[1] + r["reorder_point"], sums[2] + round(r["cover_days"] * 10)]
    assert sums == [117819, 11850, 32847]


def test_parite_memes_points_de_commande_et_memes_statuts_sur_cent_series():
    nxt = noise(7)
    counts, points = {}, 0
    for _ in range(100):
        days = history([nxt() % 9 for _ in range(56)])
        stock = nxt() % 80 + 1
        lead = [nxt() % 9 + 1, nxt() % 9 + 1]
        qty = nxt() % 30 + 1
        r = check_stock(days, stock, lead, [{"qty": qty, "due_in_days": nxt() % 12}])
        counts[r["status"]] = counts.get(r["status"], 0) + 1
        points += r["reorder_point"] or 0
    assert (points, counts) == (3860, {"ok": 59, "order_now": 27, "short_before_delivery": 14})
