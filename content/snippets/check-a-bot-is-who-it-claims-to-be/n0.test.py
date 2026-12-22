import socket

import pytest

from n0 import SystemResolver, verify_bot

GOOGLE = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
BING = "Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"
APPLE = "Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)"
DUCK = "DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)"
FIREFOX = "Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0"

CONFIRMED = "the reverse name is under the operator's domain and resolves back to the address"
NO_PTR = "the address has no reverse DNS name"
OUTSIDE = "no reverse name of the address is under the operator's domain"
NOT_BACK = "the reverse name does not resolve back to the address"
FAILED = "a DNS lookup failed"

GENUINE = "66.249.66.1"
CLOUD = "203.0.113.7"  # documentation address standing for a rented cloud machine
PTR = {
    GENUINE: ["crawl-66-249-66-1.googlebot.com"],
    "157.55.39.1": ["msnbot-157-55-39-1.search.msn.com"],
    "17.241.208.161": ["17-241-208-161.applebot.apple.com"],
    CLOUD: ["7.113.0.203.bc.googleusercontent.com"],
}


class FakeDns:
    """A local double: reverse and forward tables, no network."""

    def __init__(self, ptr=PTR, forward=None, failing=()):
        self.ptr, self.failing, self.calls = ptr, failing, []
        self.table = forward
        if forward is None:
            self.table = {name: [ip] for ip, names in ptr.items() for name in names}

    def reverse(self, address):
        self.calls.append(address)
        if "reverse" in self.failing:
            raise OSError("timeout")
        return self.ptr.get(address, [])

    def forward(self, name):
        if "forward" in self.failing or name in self.failing:
            raise OSError("timeout")
        return self.table.get(name, [])


def check(ip, ua=GOOGLE, **options):
    options.setdefault("resolver", FakeDns())
    result = verify_bot(ua, ip, **options)
    return result["verdict"], result["reason"]


def published(*prefixes):
    return {"prefixes": [{"ipv6Prefix" if ":" in p else "ipv4Prefix": p} for p in prefixes]}


def test_point_de_rupture_derriere_un_relais_le_vrai_googlebot_est_refuse():
    """« derrière un CDN, c'est l'adresse du relais » : 203.0.113.10."""
    assert check("203.0.113.10") == ("not_confirmed", NO_PTR)
    assert check(GENUINE) == ("confirmed", CONFIRMED)  # witness


def test_cas_ordinaire_les_trois_operateurs_a_dns():
    assert verify_bot(GOOGLE, GENUINE, FakeDns()) == {"robot": "Googlebot", "verdict": "confirmed", "reason": CONFIRMED}
    assert check("157.55.39.1", BING) == ("confirmed", CONFIRMED)
    assert check("17.241.208.161", APPLE) == ("confirmed", CONFIRMED)


def test_une_machine_google_cloud_n_est_pas_googlebot():
    """Its name is under a domain of Google's general procedure and resolves back."""
    dns = FakeDns()
    name = dns.reverse(CLOUD)[0]
    assert name.endswith(".googleusercontent.com") and CLOUD in dns.forward(name)
    assert check(CLOUD) == ("not_confirmed", OUTSIDE)


@pytest.mark.parametrize("name", [
    "crawl.evilgooglebot.com", "googlebot.com.attacker.example", "googlebot.com", "crawl.google.com"])
def test_un_nom_qui_ressemble_ne_suffit_pas(name):
    assert check(CLOUD, resolver=FakeDns({CLOUD: [name]})) == ("not_confirmed", OUTSIDE)


def test_un_nom_inverse_falsifie_est_demasque_par_la_resolution_directe():
    dns = FakeDns({CLOUD: ["crawl-66-249-66-1.googlebot.com"]},
                  {"crawl-66-249-66-1.googlebot.com": [GENUINE]})
    assert check(CLOUD, resolver=dns) == ("not_confirmed", NOT_BACK)


def test_le_meme_user_agent_donne_deux_verdicts():
    """N1 to N3: the text a model would read is identical for both visitors."""
    assert check(GENUINE)[0] == "confirmed"
    assert check("198.51.100.20")[0] == "not_confirmed"


def test_duckduckbot_se_verifie_par_la_liste_et_sans_dns():
    listed, dns = {"DuckDuckBot": published("104.43.54.127/32")}, FakeDns()
    assert check("104.43.54.127", DUCK, ranges=listed, resolver=dns) == (
        "confirmed", "the address is in the list provided for this robot")
    assert check("104.43.54.127", DUCK, resolver=dns) == (
        "undetermined", "no address list was provided for this robot")
    assert dns.calls == []


def test_une_liste_perimee_refuse_une_adresse_nouvelle():
    old = {"DuckDuckBot": published("104.43.54.127/32")}
    assert check("104.43.55.116", DUCK, ranges=old) == (
        "not_confirmed", "the address is not in the list provided for this robot")


def test_une_liste_perimee_retombe_sur_le_dns_pour_googlebot():
    old = {"Googlebot": published("192.0.2.0/24", "2001:db8::/64")}
    assert check(GENUINE, ranges=old) == ("confirmed", CONFIRMED)
    assert check("2001:db8::5", ranges=old)[1] == "the address is in the list provided for this robot"


def test_une_panne_de_dns_n_accuse_personne():
    assert check(GENUINE, resolver=FakeDns(failing=("reverse",))) == ("undetermined", FAILED)
    assert check(GENUINE, resolver=FakeDns(failing=("forward",))) == ("undetermined", FAILED)


def test_une_panne_sur_un_nom_n_empeche_pas_le_suivant():
    dns = FakeDns({GENUINE: ["a.googlebot.com", "b.googlebot.com"]},
                  {"b.googlebot.com": [GENUINE]}, failing=("a.googlebot.com",))
    assert check(GENUINE, resolver=dns)[0] == "confirmed"


@pytest.mark.parametrize("position, verdict", [(5, "confirmed"), (6, "not_confirmed")])
def test_limite_cinq_noms_inverses_sont_verifies(position, verdict):
    names = [f"n{i}.googlebot.com" for i in range(1, 7)]
    dns = FakeDns({CLOUD: names}, {f"n{position}.googlebot.com": [CLOUD]})
    assert check(CLOUD, resolver=dns)[0] == verdict


@pytest.mark.parametrize("ip", ["10.0.0.4", "192.168.1.1", "172.31.0.1", "100.64.0.1", "127.0.0.1", "::1", "fd00::1"])
def test_une_adresse_interne_n_est_pas_celle_du_visiteur(ip):
    assert check(ip) == ("undetermined", "the address is internal: this is not the visitor's address")


@pytest.mark.parametrize("ip", ["", None, "66.249.66.1:443", "66.249.66.1, 10.0.0.1", "unknown", "66.249.066.001",
                                "６６.249.66.1", "a" * 1_000_000])
def test_entree_qui_n_est_pas_une_adresse(ip):
    assert check(ip) == ("undetermined", "the address is not a valid IP address")


@pytest.mark.parametrize("ip", [f"  {GENUINE}\n", f"::ffff:{GENUINE}", "::ffff:42f9:4201", "0:0:0:0:0:FFFF:66.249.66.1"])
def test_entree_banale_ecritures_d_une_meme_adresse(ip):
    assert check(ip)[0] == "confirmed"


def test_deux_ecritures_ipv6_et_une_casse_differente():
    dns = FakeDns({"2001:db8::1": ["Crawl.GOOGLEBOT.com."]}, {"crawl.googlebot.com": ["2001:0DB8:0:0:0:0:0:1"]})
    assert check("2001:DB8:0::1", resolver=dns)[0] == "confirmed"


@pytest.mark.parametrize("ua", ["", None, FIREFOX, "AdsBot-Google (+http://www.google.com/adsbot.html)",
                                "Google" + chr(0x200B) + "bot"])
def test_aucune_pretention_aucune_requete(ua):
    dns = FakeDns()
    assert verify_bot(ua, GENUINE, dns) == {
        "robot": None, "verdict": "no_claim", "reason": "the user agent names no robot this function covers"}
    assert dns.calls == []


def test_production_user_agent_enorme():
    assert check(GENUINE, "é" * 5_000_000 + "Googlebot")[0] == "confirmed"


def test_le_resolveur_systeme_distingue_l_absence_de_la_panne(monkeypatch):
    def fails(error):
        def call(*_):
            raise error
        return call

    monkeypatch.setattr(socket, "gethostbyaddr", fails(socket.herror(1, "Unknown host")))
    assert verify_bot(GOOGLE, GENUINE)["reason"] == NO_PTR
    monkeypatch.setattr(socket, "gethostbyaddr", fails(socket.herror(2, "Host name lookup failure")))
    assert verify_bot(GOOGLE, GENUINE)["reason"] == FAILED
    monkeypatch.setattr(socket, "gethostbyaddr", lambda _: ("x.googlebot.com", [], [GENUINE]))
    monkeypatch.setattr(socket, "getaddrinfo", lambda *_: [(2, 1, 6, "", (GENUINE, 0))])
    assert verify_bot(GOOGLE, GENUINE)["verdict"] == "confirmed"
    monkeypatch.setattr(socket, "getaddrinfo", fails(socket.gaierror(socket.EAI_NONAME, "unknown")))
    assert SystemResolver().forward("x.googlebot.com") == []
    monkeypatch.setattr(socket, "getaddrinfo", fails(socket.gaierror(socket.EAI_AGAIN, "try again")))
    assert verify_bot(GOOGLE, GENUINE)["reason"] == FAILED
