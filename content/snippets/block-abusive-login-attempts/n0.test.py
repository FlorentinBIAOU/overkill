import json
import shutil
import subprocess
import threading
import time
import unicodedata
from pathlib import Path

import pytest
from n0 import LoginGuard

ICI = Path(__file__).parent
MARIE, ADDR = "marie@exemple.fr", "203.0.113.4"
ZWSP, BOM = chr(0x200B), chr(0xFEFF)
PAIR = "too many failures from this device or address on this account"
SPRAY = "too many different accounts failed from this address"
ACCOUNT = "too many failures on this account"


def run(guard, attempts, start=0, every=1):
    return [guard.attempt(a, ip, now=start + i * every)["action"] for i, (a, ip) in enumerate(attempts)]


def botnet(n):
    """Une adresse differente a chaque essai."""
    return [f"10.{i // 250}.{i % 250}.1" for i in range(n)]


def test_cas_nominal_deux_fautes_puis_le_bon_mot_de_passe():
    guard = LoginGuard()
    assert run(guard, [(MARIE, ADDR)] * 3) == ["allow"] * 3
    guard.succeeded(MARIE, ADDR)
    assert guard.attempt(MARIE, ADDR, now=10) == {"action": "allow", "reason": "under every limit", "retry_after": 0}
    assert run(guard, [(MARIE, ADDR)] * 5, start=11) == ["allow"] * 4 + ["block"]


def test_point_de_rupture_mille_comptes_depuis_mille_adresses_passent_tous():
    """Un essai par compte et par adresse : aucun compteur ne depasse un."""
    attempts = [(f"p{i}@exemple.fr", ip) for i, ip in enumerate(botnet(1000))]
    assert run(LoginGuard(), attempts, every=0).count("allow") == 1000


def test_point_de_rupture_temoin_depuis_une_seule_adresse_vingt_passent():
    attempts = [(f"p{i}@exemple.fr", ADDR) for i in range(1000)]
    assert run(LoginGuard(), attempts, every=0).count("allow") == 20


def test_un_essai_reparti_est_identique_a_la_faute_d_un_distrait():
    typo = LoginGuard().attempt(MARIE, ADDR, now=0)
    stolen = LoginGuard().attempt("autre@exemple.fr", "10.0.0.1", now=0)
    assert typo == stolen


def test_un_compte_depuis_une_adresse_cinq_essais():
    guard = LoginGuard()
    assert run(guard, [(MARIE, ADDR)] * 7, every=0) == ["allow"] * 5 + ["block"] * 2
    assert guard.attempt(MARIE, ADDR, now=60) == {"action": "block", "reason": PAIR, "retry_after": 840}


def test_le_blocage_expire_et_les_essais_bloques_ne_le_prolongent_pas():
    guard = LoginGuard()
    run(guard, [(MARIE, ADDR)] * 5, every=0)
    assert guard.attempt(MARIE, ADDR, now=899)["action"] == "block"
    assert guard.attempt(MARIE, ADDR, now=900)["action"] == "allow"


def test_un_tiers_ne_bloque_pas_le_compte_d_un_autre():
    guard = LoginGuard()
    run(guard, [(MARIE, "192.0.2.66")] * 500, every=0)
    assert guard.attempt(MARIE, ADDR, now=1)["action"] == "allow"


def test_verdict_un_verrou_par_compte_laisse_un_tiers_enfermer_le_titulaire():
    """La regle ecartee : cinq echecs sur le compte, quel qu'en soit l'auteur."""
    def naive(failures, account):
        return "block" if failures.count(account) >= 5 else "allow"

    assert naive([MARIE] * 5, MARIE) == "block"
    guard = LoginGuard()
    run(guard, [(MARIE, "192.0.2.66")] * 5, every=0)
    assert guard.attempt(MARIE, ADDR, now=1)["action"] == "allow"


def test_verdict_sans_compteur_par_compte_un_essai_reparti_passe_entier():
    """Paire et adresse seulement : ce que comptent les deux limites de la recette citee."""
    attempts = [(MARIE, ip) for ip in botnet(1000)]
    assert run(LoginGuard(account_limit=10**9), attempts, every=0).count("allow") == 1000
    assert run(LoginGuard(), attempts, every=0).count("allow") == 10


def test_au_dela_de_dix_une_verification_est_demandee_jamais_un_blocage():
    guard = LoginGuard()
    run(guard, [(MARIE, ip) for ip in botnet(500)], every=0)
    assert guard.attempt(MARIE, ADDR, now=1) == {"action": "challenge", "reason": ACCOUNT, "retry_after": 0}
    assert guard.attempt(MARIE, ADDR, now=2, challenge_passed=True)["action"] == "allow"


def test_la_verification_passee_ne_leve_pas_le_blocage_de_la_paire():
    guard = LoginGuard()
    actions = [guard.attempt(MARIE, ADDR, now=0, challenge_passed=True)["action"] for _ in range(8)]
    assert actions == ["allow"] * 5 + ["block"] * 3


def test_reparti_sur_une_journee_dix_essais_par_quart_d_heure():
    guard, allowed = LoginGuard(), 0
    for quarter in range(96):
        allowed += run(guard, [(MARIE, ip) for ip in botnet(50)], start=quarter * 900, every=0).count("allow")
    assert allowed == 960


def test_vingt_comptes_depuis_une_adresse():
    guard = LoginGuard()
    run(guard, [(f"p{i}", ADDR) for i in range(19)], every=0)
    assert guard.attempt("p19", ADDR, now=0)["action"] == "allow"
    assert guard.attempt("p20", ADDR, now=0) == {"action": "block", "reason": SPRAY, "retry_after": 900}


def test_un_bureau_qui_reussit_ne_remplit_pas_le_compteur_de_l_adresse():
    guard = LoginGuard()
    for i in range(300):
        for _ in range(2):
            assert guard.attempt(f"p{i}", ADDR, now=i)["action"] == "allow"
        guard.succeeded(f"p{i}", ADDR)


def test_un_appareil_connu_passe_malgre_l_attaque_et_reste_limite():
    guard = LoginGuard()
    run(guard, [(MARIE, ip) for ip in botnet(50)], every=0)
    run(guard, [(f"p{i}", ADDR) for i in range(30)], every=0)
    actions = [guard.attempt(MARIE, ip, now=1, device="d1")["action"] for ip in botnet(8)]
    assert actions == ["allow"] * 5 + ["block"] * 3


def test_un_voisin_de_la_meme_adresse_bloque_la_paire_sauf_appareil_connu():
    guard = LoginGuard()
    run(guard, [(MARIE, ADDR)] * 5, every=0)
    assert guard.attempt(MARIE, ADDR, now=1)["action"] == "block"
    assert guard.attempt(MARIE, ADDR, now=1, device="d1")["action"] == "allow"


def test_requetes_simultanees_cinq_passent():
    guard, seen = LoginGuard(), []
    threads = [threading.Thread(target=lambda: seen.append(guard.attempt(MARIE, ADDR)["action"])) for _ in range(100)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert seen.count("allow") == 5


@pytest.mark.parametrize("variant", ["Marie@Exemple.fr ", " MARIE@EXEMPLE.FR", f"mar{ZWSP}ie@exemple.fr", f"{BOM}marie@exemple.fr"])
def test_les_ecritures_d_un_meme_compte_partagent_le_compteur(variant):
    guard = LoginGuard()
    run(guard, [(MARIE, ADDR)] * 5, every=0)
    assert guard.attempt(variant, ADDR, now=1)["action"] == "block"
    assert guard.attempt(unicodedata.normalize("NFD", "zoé"), ADDR, now=1)["action"] == "allow"


@pytest.mark.parametrize("first, again, action", [
    ("2001:db8:1:2::1", "2001:0DB8:0001:0002:ffff::9", "block"),
    ("2001:db8:1:2::1", "2001:db8:1:3::1", "allow"),
    ("192.0.2.1", "::ffff:192.0.2.1", "block"),
    ("::ffff:192.0.2.1", "::ffff:192.0.2.2", "allow"),
    ("192.0.2.1", "192.0.2.1:5512", "block"),
    ("2001:db8::1", "[2001:db8::2]:443", "block"),
    ("fe80::1%eth0", "fe80::2", "block"),
])
def test_les_ecritures_d_une_adresse(first, again, action):
    guard = LoginGuard()
    run(guard, [(MARIE, first)] * 5, every=0)
    assert guard.attempt(MARIE, again, now=1)["action"] == action


@pytest.mark.parametrize("bad", ["", None, "inconnu", "203.0.113.4, 10.0.0.1", "01.2.3.4", "1.2.3", "::g"])
def test_adresse_illisible_personne_n_est_bloque(bad):
    guard = LoginGuard()
    first = guard.attempt(MARIE, bad, now=0)
    assert first == {"action": "allow", "reason": "address not read, account count only", "retry_after": 0}
    actions = run(guard, [(MARIE, bad)] * 20, every=0)
    assert set(actions) == {"allow", "challenge"}
    assert run(guard, [(f"p{i}", bad) for i in range(100)]) == ["allow"] * 100


def test_adresse_illisible_les_reussites_ne_s_accumulent_pas():
    guard = LoginGuard()
    for i in range(50):
        assert guard.attempt(MARIE, None, now=i)["action"] == "allow"
        guard.succeeded(MARIE, None)


def test_production_entree_vide():
    empty = {"action": "block", "reason": "no account name", "retry_after": 0}
    for account in ["", "   ", None, 12]:
        assert LoginGuard().attempt(account, ADDR, now=0) == empty
    LoginGuard().succeeded(None, None)


def test_production_entree_hostile_et_tres_longue():
    guard = LoginGuard()
    start = time.perf_counter()
    assert guard.attempt("' OR 1=1 -- 🙂" * 100_000, "[" * 500_000, now=0)["action"] == "allow"
    assert guard.attempt(MARIE, "1" * 500_000 + ":", now=0)["action"] == "allow"
    assert time.perf_counter() - start < 10


def test_production_grand_volume_puis_oubli():
    guard = LoginGuard()
    start = time.perf_counter()
    for i in range(100_000):
        guard.attempt(f"p{i}", f"10.{i // 62500}.{i // 250 % 250}.{i % 250}", now=i / 100)
    for _ in range(400_000):
        guard.attempt(MARIE, ADDR, now=10_000)
    assert len(guard.seen) == 3
    assert time.perf_counter() - start < 60


@pytest.mark.skipif(shutil.which("node") is None, reason="node absent")
def test_parite_les_deux_langages_repondent_pareil():
    addresses = [ADDR, "192.0.2.1:80", "::ffff:192.0.2.1", "2001:DB8::1", "[2001:db8::7]:443", "fe80::1%eth0",
                 "1:2:3:4:5:6:7:8", "::", "::ffff:c000:201", "1:2:3:4:5:6:7::", ":1:2:3:4:5:6:7", "1::2:3:4:5:6:7:8", "1:2", "::1.2.3.999", "64:ff9b::192.0.2.1", "::192.0.2.1", "01.2.3.4", "x", "", "1::2::3", "2001:db8::192.0.2.1"]
    accounts = [MARIE, "Marie@EXEMPLE.fr ", "zoé", f"mar{ZWSP}ie@exemple.fr", chr(0xFB01) + "n", "", "p1", "p2"]
    calls = []
    for i in range(3000):
        a, ip = accounts[i * 7 % len(accounts)], addresses[i // 3 % len(addresses)]
        device = "d1" if i % 11 == 0 else None
        calls.append([a if i % 2 else f"q{i % 40}", ip, i * 3, device, i % 5 == 0, i % 13 == 0])
    guard, expected = LoginGuard(), []
    for account, ip, now, device, passed, ok in calls:
        expected.append(guard.attempt(account, ip, now=now, device=device, challenge_passed=passed))
        if ok:
            guard.succeeded(account, ip, device=device)
    code = (f"import {{ LoginGuard }} from {json.dumps((ICI / 'n0.js').as_uri())};"
            "import { readFileSync } from 'node:fs';"
            "const g = new LoginGuard();"
            "console.log(JSON.stringify(JSON.parse(readFileSync(0, 'utf8')).map(([a, ip, now, d, challengePassed, ok]) => {"
            "const device = d ?? undefined; const r = g.attempt(a, ip, { now, device, challengePassed });"
            "if (ok) g.succeeded(a, ip, { device }); return r; })));")
    there = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps(calls),
                           capture_output=True, text=True, check=True)
    assert json.loads(there.stdout) == expected
    assert {row["action"] for row in expected} == {"allow", "block", "challenge"}
