import copy
import time
import unicodedata

import pytest

from n0 import RULES, check

NOW = 100_000
IP = "203.0.113.7"


def order(card="fp_awa", email="awa@shop.example", ip=IP):
    return {"card": card, "email": email, "ip": ip}


def past(minutes, card="fp_awa", email="awa@shop.example", ip=IP, declined=False):
    return {"at": NOW - 60 * minutes, "card": card, "email": email, "ip": ip, "declined": declined}


def rules(result):
    return [(s["rule"], s["count"], s["limit"]) for s in result["signals"]]


def test_cas_nominal_des_acheteurs_ordinaires_passent_sans_signal():
    clean = {"status": "no-signal", "signals": [], "missing": [], "read": 0, "partial": 0, "skipped": 0}
    assert check(order(), [], NOW) == clean
    # Code de sécurité mal saisi trois fois, puis juste.
    assert check(order(), [past(m, declined=True) for m in (9, 7, 5)], NOW) == {**clean, "read": 3}
    # Un couple, une carte, deux comptes.
    assert check(order(), [past(30, email="jean@shop.example")], NOW)["status"] == "no-signal"
    # Vente flash : douze acheteurs derrière une même adresse, deux refus.
    crowd = [past(k + 1, f"fp_{k}", f"p{k}@shop.example", declined=k < 2) for k in range(12)]
    assert check(order(), crowd, NOW) == {**clean, "read": 12}


def test_les_quatre_regles_juste_sous_la_limite_puis_a_la_limite():
    cards = [past(k, f"fp_{k}") for k in (1, 2, 3)]
    assert rules(check(order(), cards[:2], NOW)) == []
    assert rules(check(order(), cards, NOW)) == [("cards-per-account", 4, 4)]
    accounts = [past(k, email=f"p{k}@shop.example") for k in (1, 2)]
    assert rules(check(order(), accounts[:1], NOW)) == []
    assert rules(check(order(), accounts, NOW)) == [("accounts-per-card", 3, 3)]
    declines = [past(k, declined=True) for k in (1, 2, 3, 4)]
    assert rules(check(order(), declines[:3], NOW)) == []
    assert rules(check(order(), declines, NOW)) == [("declines-per-card", 4, 4)]
    shared = [past(k, f"fp_{k}", f"p{k}@shop.example", declined=True) for k in (1, 2, 3, 4, 5)]
    assert rules(check(order(), shared[:4], NOW)) == []
    assert rules(check(order(), shared, NOW)) == [("declined-cards-per-ip", 5, 5)]


def test_point_de_rupture_une_carte_volee_acceptee_du_premier_coup():
    """La carte volée et le cadeau d'un nouveau client rendent la même réponse."""
    stolen = check(order("fp_stolen", "new@shop.example", "198.51.100.4"), [], NOW)
    gift = check(order("fp_gift", "diaspora@shop.example", "198.51.100.5"), [], NOW)
    assert stolen == gift
    assert stolen["status"] == "no-signal"
    # Témoin : la même personne qui essaie quatre cartes est arrêtée.
    tries = [past(k, f"fp_{k}", "new@shop.example", "198.51.100.4", True) for k in (1, 2, 3)]
    assert check(order("fp_stolen", "new@shop.example", "198.51.100.4"), tries, NOW)["status"] == "verify"


def test_point_de_rupture_un_script_qui_change_tout_ou_qui_attend():
    changing = [past(1, f"fp_{k}", f"p{k}@shop.example", f"198.51.{k}.1", True) for k in range(200)]
    assert check(order(), changing, NOW)["status"] == "no-signal"
    slow = check(order(), [past(61 * k, f"fp_{k}", declined=True) for k in range(1, 9)], NOW)
    assert (slow["status"], slow["read"]) == ("no-signal", 0)


def test_les_faux_signalements_annonces():
    # Commandes saisies au téléphone par la boutique, sous une seule adresse.
    phone = [past(10 * k, f"fp_{k}", "till@shop.example") for k in (1, 2, 3)]
    assert rules(check(order(email="till@shop.example"), phone, NOW)) == [("cards-per-account", 4, 4)]
    # Un foyer de trois comptes sur une carte.
    home = [past(20, email=f"{name}@shop.example") for name in ("jean", "lea")]
    assert rules(check(order(), home, NOW)) == [("accounts-per-card", 3, 3)]
    # Un acheteur honnête, derrière une adresse où cinq autres cartes ont été refusées.
    crowd = [past(k + 1, f"fp_{k}", f"p{k}@shop.example", declined=k < 5) for k in range(40)]
    assert rules(check(order(), crowd, NOW)) == [("declined-cards-per-ip", 5, 5)]


def test_relever_la_limite_d_adresse_et_ce_que_cela_coute():
    """Cinq cartes refusées à 5 : signalé ; à 7, il en faut deux de plus."""
    raised = (*RULES[:3], (*RULES[3][:4], 7))

    def status(declined, rules):
        tries = [past(k + 1, f"fp_{k}", f"p{k}@shop.example", declined=True) for k in range(declined)]
        return check(order(), tries, NOW, rules)["status"]

    assert [status(n, RULES) for n in (4, 5)] == ["no-signal", "verify"]
    assert [status(n, raised) for n in (5, 6, 7)] == ["no-signal", "no-signal", "verify"]
    # Les autres règles ne bougent pas.
    cards = [past(k, f"fp_{k}") for k in (1, 2, 3)]
    assert rules(check(order(), cards, NOW, raised)) == [("cards-per-account", 4, 4)]


def test_rien_trouve_ne_se_confond_pas_avec_pas_regarde():
    for bad in (None, "", "unknown", "10.0.0.12", "192.168.1.4", "100.64.3.2", "127.0.0.1", "::1", "fe80::1",
                "fd00::1", "::ffff:10.0.0.12", "203.0.113.7, 10.0.0.1", "203.0.113.7:443", "1:2:3", 7):
        tries = [past(1, f"fp_{k}", f"p{k}@shop.example", bad, True) for k in range(9)]
        result = check(order(ip=bad), tries, NOW)
        assert (result["status"], result["missing"], result["partial"]) == ("incomplete", ["ip"], 9), bad
    for bad in (None, "", "guest", "@shop.example", "awa@", "Awa <awa@shop.example>", "a@b.example,c@d.example"):
        assert check(order(email=bad), [], NOW)["missing"] == ["email"], bad
    # L'historique illisible se voit aussi quand la commande, elle, est complète.
    result = check(order(), [past(5, ip=None)], NOW)
    assert (result["status"], result["missing"], result["partial"]) == ("incomplete", [], 1)


def test_un_numero_de_carte_n_est_ni_utilise_ni_rendu():
    for number in ("0000000000000000", "0000 0000 0000 0000", "0000-0000-0000-0000"):
        result = check(order(card=number), [past(1, number)], NOW)
        assert result["missing"] == ["card"]
        assert "0000" not in str(result)
    # Quatorze à dix-neuf chiffres : en dessous et au-dessus, le texte sert de clé.
    assert [check(order(card="0" * n), [], NOW)["missing"] for n in (13, 14, 19, 20)] == [[], ["card"], ["card"], []]


def test_secondes_et_millisecondes_melangees_se_voient():
    now = 1_797_976_800
    tries = [{**past(0, f"fp_{k}", declined=True), "at": now - 60 * k} for k in range(1, 7)]
    assert check(order(), tries, now)["status"] == "verify"
    result = check(order(), [{**t, "at": t["at"] * 1000} for t in tries], now)
    assert (result["status"], result["skipped"]) == ("incomplete", 6)
    result = check(order(), tries, now * 1000)
    assert (result["status"], result["skipped"]) == ("incomplete", 6)


def test_les_bornes_de_l_heure():
    def read(at):
        return check(order(), [{**past(0), "at": at}], NOW)["read"]

    assert [read(NOW + d) for d in (-3600, -3599, 0, 3599, 3600)] == [0, 1, 1, 1, 0]


def test_production_une_tentative_illisible_n_empeche_pas_les_autres():
    tries = [past(k, f"fp_{k}") for k in (1, 2, 3)]
    broken = [None, "x", {}, {**past(1), "at": "10:02"}, {**past(1), "at": float("nan")}, {**past(1), "declined": "true"}]
    result = check(order(), tries + broken, NOW)
    assert (result["status"], result["read"], result["skipped"]) == ("verify", 3, 6)
    assert check(order(), broken, NOW)["status"] == "incomplete"


def test_production_une_commande_absente_est_illisible():
    for bad in (None, "x", 7, {}):
        result = check(bad, [past(1)], NOW)
        assert (result["status"], result["missing"]) == ("incomplete", ["card", "email", "ip"])


def test_production_deux_avis_du_meme_refus_comptent_une_fois():
    assert rules(check(order(), [past(5, declined=True)] * 6, NOW)) == []


@pytest.mark.parametrize("email", [
    "Awa@Shop.Example",
    " awa@shop.example\N{NO-BREAK SPACE}",
    "awa@shop.example\r\n",
    "\x1fawa@shop.example\x85",
    "\N{ZERO WIDTH NO-BREAK SPACE}awa@shop.example",
    "a\N{ZERO WIDTH SPACE}wa@shop.example",
    "awa+promo@shop.example",
    "awa+1+2@shop.example",
    "\N{FULLWIDTH LATIN SMALL LETTER A}wa@shop.example",
])
def test_production_la_meme_boite_ecrite_autrement(email):
    tries = [past(k, f"fp_{k}", email) for k in (1, 2, 3)]
    assert rules(check(order(), tries, NOW)) == [("cards-per-account", 4, 4)]


def test_production_accents_decomposes_et_points_gmail():
    composed = "hélène@shop.example"
    tries = [past(k, f"fp_{k}", unicodedata.normalize("NFD", composed)) for k in (1, 2, 3)]
    assert check(order(email=composed), tries, NOW)["status"] == "verify"
    # Annoncé : les points d'une adresse Gmail font deux comptes.
    dots = [past(k, f"fp_{k}", "a.wa@gmail.example") for k in (1, 2, 3)]
    assert check(order(email="awa@gmail.example"), dots, NOW)["status"] == "no-signal"


def test_production_adresses_ipv6_et_ipv4_recopiee():
    def status(ip, others):
        tries = [past(1, f"fp_{k}", f"p{k}@shop.example", other, True) for k, other in enumerate(others)]
        return check(order(ip=ip), tries, NOW)["status"]

    same = ["2001:db8:1:2::1", "2001:DB8:1:2:3:4:5:6", "2001:0db8:0001:0002::", "2001:db8:1:2:ffff::9", "2001:db8:1:2:0:0:0:7"]
    assert status("2001:db8:1:2::abcd", same) == "verify"
    assert status("2001:db8:1:3::abcd", same) == "no-signal"
    assert status(IP, [f"::ffff:{IP}"] * 5) == "verify"


def test_production_volume_et_entrees_hostiles():
    start = time.perf_counter()
    crowd = [past(k % 59, f"fp_{k}", f"p{k}@shop.example", f"198.51.{k % 250}.{k % 199}", k % 9 == 0) for k in range(100_000)]
    assert check(order(), crowd, NOW)["read"] == 100_000
    for text in ("+" * 200_000, "a+" * 100_000 + "@", ":" * 200_000, "0-" * 100_000, "1." * 100_000, "__proto__"):
        assert check(order(text, text, text), [past(1, text, text, text)], NOW)["status"] == "incomplete"
    assert time.perf_counter() - start < 20


def test_deterministe_et_sans_effet_sur_l_entree():
    tries = [past(k, f"fp_{k}", "Awa+x@shop.example") for k in (1, 2, 3)]
    before = copy.deepcopy(tries)
    assert check(order(), tries, NOW) == check(order(), tries, NOW)
    assert tries == before
