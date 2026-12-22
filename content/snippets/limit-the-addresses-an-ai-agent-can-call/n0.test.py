"""Aucun appel réel : résolveur et transport sont des doubles, les adresses sont de simples chaînes."""

import io
import ipaddress
import time
import unicodedata

import pytest

import n0
from n0 import MAX_BYTES, MAX_REDIRECTS, fetch_allowed, is_public

PUBLIQUE = "93.184.215.14"
PUBLIQUE_6 = "2606:2800:21f:cb07:6820:80da:af6b:8b2c"
LISTE = ["api.meteo.example", "docs.example.org"]

OUI = "the host is on the list and public"
ILLISIBLE = "this is not a plain https address"
ABSENT = "the host is not on the list"
INTERNE = "the host does not lead only to public addresses"
PANNE = "the host was not found or did not answer properly"


class Monde:
    """Un DNS et un web factices, qui notent ce qu'on leur demande."""

    def __init__(self, dns=None, reponses=None):
        self.dns, self.reponses = dns or {}, reponses or {}
        self.resolus, self.envois = [], []

    def resolve(self, hote):
        self.resolus.append(hote)
        return self.dns.get(hote, [PUBLIQUE])

    def send(self, hote, cible, adresses):
        self.envois.append((hote, cible, adresses))
        return self.reponses.get(hote + cible, (200, None, b"bonjour"))

    def appeler(self, url, liste=LISTE):
        return fetch_allowed(url, liste, self.resolve, self.send)


def raison(url, **monde):
    return Monde(**monde).appeler(url)["reason"]


# --- Point de rupture et verdict


def test_point_de_rupture_une_adresse_autorisee_emporte_ce_que_l_agent_y_ecrit():
    monde = Monde()
    assert monde.appeler("https://api.meteo.example/v1?ville=contrat-4417")["decision"] == "allow"
    assert monde.envois == [("api.meteo.example", "/v1?ville=contrat-4417", [PUBLIQUE])]
    # Témoin : la même demande vers un hôte absent de la liste ne part pas.
    temoin = Monde()
    resultat = temoin.appeler("https://collecte.example/v1?ville=contrat-4417")
    assert (resultat["decision"], resultat["reason"]) == ("refuse", ABSENT)
    assert temoin.envois == [] and temoin.resolus == []


def test_verdict_la_comparaison_de_texte_laisse_passer_ce_que_le_nom_entier_arrete():
    for url, attendu in [("https://api.meteo.example.collecte.example/", ABSENT),
                         ("https://api.meteo.example@10.0.0.5/", ILLISIBLE)]:
        assert url.startswith("https://api.meteo.example")
        assert raison(url) == attendu


def test_verdict_un_nom_controle_puis_rappele_mene_ailleurs():
    """Contrôler puis appeler par le nom résout deux fois ; l'extrait, une seule."""
    def dns_changeant():
        reponses = iter([[PUBLIQUE], ["169.254.169.254"]])
        return lambda hote: next(reponses)

    naif = dns_changeant()
    assert is_public(naif("api.meteo.example")[0])
    assert naif("api.meteo.example") == ["169.254.169.254"]

    monde = Monde()
    resultat = fetch_allowed("https://api.meteo.example/", LISTE, dns_changeant(), monde.send)
    assert resultat["decision"] == "allow"
    assert monde.envois == [("api.meteo.example", "/", [PUBLIQUE])]


def test_la_meme_adresse_change_de_reponse_avec_le_dns():
    """Raison des niveaux N1 à N3 : le texte de l'adresse ne dit pas où elle mène."""
    url = "https://api.meteo.example/v1"
    assert raison(url, dns={"api.meteo.example": [PUBLIQUE]}) == OUI
    assert raison(url, dns={"api.meteo.example": ["10.0.0.5"]}) == INTERNE


# --- Adresses internes


def test_un_hote_inscrit_qui_mene_a_l_interne_est_refuse_sans_appel():
    for adresses in [["127.0.0.1"], ["10.0.0.5"], ["169.254.169.254"], ["168.63.129.16"], ["100.100.100.200"],
                     ["::1"], ["fd00:ec2::254"], ["fe80::1%eth0"], ["::ffff:10.0.0.5"], ["64:ff9b::a00:5"],
                     [PUBLIQUE, "192.168.1.10"], ["pas une adresse"], []]:
        monde = Monde(dns={"api.meteo.example": adresses})
        resultat = monde.appeler("https://api.meteo.example/")
        assert (resultat["decision"], resultat["reason"]) == ("refuse", INTERNE), adresses
        assert monde.envois == []


def test_bornes_des_plages_reservees():
    for dedans, dehors in [("10.255.255.255", "11.0.0.0"), ("172.16.0.0", "172.15.255.255"), ("172.31.255.255", "172.32.0.0"),
                           ("100.64.0.0", "100.63.255.255"), ("100.127.255.255", "100.128.0.0"), ("169.254.0.0", "169.253.255.255"),
                           ("192.168.255.255", "192.169.0.0"), ("198.19.255.255", "198.20.0.0"), ("255.255.255.255", "223.255.255.255"),
                           ("168.63.129.16", "168.63.129.17"), ("2001:db8::1", PUBLIQUE_6), ("2002:a00:5::", "2003::1"),
                           ("4000::", "2a00:1450::1")]:
        assert not is_public(dedans), dedans
        assert is_public(dehors), dehors


def test_la_liste_ne_laisse_rien_passer_que_python_juge_non_public():
    """Témoin extérieur : le module ipaddress, qui suit les registres de l'IANA."""
    vus = 0
    for premier in range(256):
        for second in range(0, 256, 3):
            for suite in ("0.0", "0.255", "2.1", "99.1", "100.1", "113.1"):
                adresse = f"{premier}.{second}.{suite}"
                if is_public(adresse):
                    vus += 1
                    assert ipaddress.ip_address(adresse).is_global, adresse
    assert vus > 100_000


# --- Redirections


def test_chaque_redirection_repasse_par_les_controles():
    depart = "https://docs.example.org/fichier"
    for vers, attendu, ou in [("https://telechargement.example.org/f", ABSENT, "https://telechargement.example.org/f"),
                              ("http://docs.example.org/f", ILLISIBLE, "http://docs.example.org/f"),
                              ("//collecte.example/f", ABSENT, "https://collecte.example/f"),
                              ("https://169.254.169.254/latest/", ABSENT, "https://169.254.169.254/latest/")]:
        monde = Monde(reponses={"docs.example.org/fichier": (302, vers, b"")})
        resultat = monde.appeler(depart)
        assert (resultat["decision"], resultat["reason"], resultat["url"]) == ("refuse", attendu, ou)
        assert len(monde.envois) == 1


def test_une_redirection_permise_est_suivie():
    monde = Monde(reponses={"docs.example.org/a": (301, "/b c?x=1", b""),
                            "docs.example.org/b%20c?x=1": (307, "https://api.meteo.example/fin", b"")})
    resultat = monde.appeler("https://docs.example.org/a")
    assert (resultat["decision"], resultat["url"], resultat["body"]) == ("allow", "https://api.meteo.example/fin", b"bonjour")
    assert monde.resolus == ["docs.example.org", "docs.example.org", "api.meteo.example"]


def test_production_limite_de_redirections():
    assert MAX_REDIRECTS == 3
    chaine = {f"docs.example.org/{i}": (302, f"/{i + 1}", b"") for i in range(4)}
    assert raison("https://docs.example.org/1", reponses=chaine) == OUI
    assert raison("https://docs.example.org/0", reponses=chaine) == "there are more than 3 redirects"


def test_une_redirection_sans_destination_est_rendue_telle_quelle():
    resultat = Monde(reponses={"docs.example.org/": (302, None, b"")}).appeler("https://docs.example.org/")
    assert (resultat["decision"], resultat["status"]) == ("allow", 302)


# --- Entrées ordinaires et production


def test_entrees_banales():
    for url, cible in [("https://api.meteo.example", "/"), ("https://API.Meteo.Example/v1", "/v1"),
                       ("https://api.meteo.example:443/v1", "/v1"), ("https://api.meteo.example./v1", "/v1"),
                       ("https://api.meteo.example?ville=Lyon", "/?ville=Lyon"), ("https://api.meteo.example/v1#haut", "/v1"),
                       ("https://api.meteo.example/été?q=blé", "/%C3%A9t%C3%A9?q=bl%C3%A9"),
                       ("https://api.meteo.example/%C3%A9t%C3%A9", "/%C3%A9t%C3%A9"),
                       ("https://api.meteo.example/a?mail=a@b.example&u=https://x.example/", "/a?mail=a@b.example&u=https://x.example/")]:
        monde = Monde()
        assert monde.appeler(url)["reason"] == OUI, url
        assert monde.envois == [("api.meteo.example", cible, [PUBLIQUE])], url


def test_un_sous_domaine_est_un_autre_hote():
    assert raison("https://www.docs.example.org/") == ABSENT
    assert raison("https://example.org/") == ABSENT


def test_un_nom_accentue_se_compare_sous_ses_deux_ecritures():
    for inscrit in ["météo.example", "xn--mto-bmab.example"]:
        for url in ["https://météo.example/", "https://xn--mto-bmab.example/", unicodedata.normalize("NFD", "https://météo.example/")]:
            assert Monde().appeler(url, [inscrit])["reason"] == OUI, (inscrit, url)


def test_deux_noms_que_le_dns_distingue_restent_deux_noms():
    """« ß » n'est pas « ss », ni « ς » « σ » : la demande part vers le nom inscrit, ou ne part pas."""
    for inscrit, demande, envoye in [
            ("straße.example", "straße.example", "xn--strae-oqa.example"), ("xn--strae-oqa.example", "STRAßE.example", "xn--strae-oqa.example"),
            ("straße.example", "strasse.example", None), ("strasse.example", "straße.example", None),
            ("οδος.example", "οδος.example", "xn--pxavbm.example"), ("οδοσ.example", "οδος.example", None),
            ("οδοσ.example", "ΟΔΟΣ.example", "xn--pxavbq.example"), ("münchen.example", "MÜNCHEN.example", "xn--mnchen-3ya.example"),
            ("strasse.example", "stra\u1e9ee.example", None), ("strasse.example", "stras\u00adse.example", None),
            ("strasse.example", "stras\u200dse.example", None)]:
        monde = Monde()
        assert monde.appeler(f"https://{demande}/x", [inscrit])["reason"] == (OUI if envoye else ABSENT), (inscrit, demande)
        assert [hote for hote, *_ in monde.envois] == ([envoye] if envoye else []), (inscrit, demande)
    with pytest.raises(ValueError, match="allowed_hosts must be"):
        fetch_allowed("https://strasse.example/", ["stra\u1e9ee.example"])


def test_le_chemin_part_tel_que_python_l_ecrit():
    """Le même hôte, une écriture du chemin propre au langage : voir la suite JavaScript."""
    for suite, cible in [("/a/../b", "/a/../b"), ('/?q="a"|b{c}', "/?q=%22a%22%7Cb%7Bc%7D"), ("/?q=l'eau", "/?q=l'eau"), ("/a?", "/a?")]:
        monde = Monde()
        assert monde.appeler("https://api.meteo.example" + suite)["reason"] == OUI
        assert monde.envois == [("api.meteo.example", cible, [PUBLIQUE])]


def test_ce_qui_n_est_pas_une_adresse_https_simple():
    for url in ["", None, 12, "api.meteo.example", "http://api.meteo.example/", "ftp://api.meteo.example/", "file:///etc/hostname",
                "https://", "https:///api.meteo.example/", "https:api.meteo.example", "https://api.meteo.example:8443/",
                "https://moi:secret@api.meteo.example/", "https://api.meteo.example\\@collecte.example/", "https://api%2emeteo.example/",
                " https://api.meteo.example/", "https://api.meteo.example/a b", "https://api.meteo.example/\r\nHost: x", "https://[::1]/",
                "https://api.meteo.example\x00#a", "https://api.meteo.example/a\x00"]:
        assert raison(url) == ILLISIBLE, url


def test_les_ecritures_d_une_adresse_ip_ne_sont_pas_sur_la_liste():
    for url in ["https://127.0.0.1/", "https://2130706433/", "https://0x7f.1/", "https://localhost/", "https://a..b/",
                "https://" + "a" * 64 + ".example/"]:
        assert raison(url) == ABSENT, url


def test_production_pannes():
    def leve(*_):
        raise OSError("panne")

    monde = Monde()
    for resultat in [fetch_allowed("https://api.meteo.example/", LISTE, leve, monde.send),
                     fetch_allowed("https://api.meteo.example/", LISTE, monde.resolve, leve)]:
        assert (resultat["decision"], resultat["reason"], resultat["body"]) == ("failed", PANNE, None)
    # Une page absente est une réponse, pas une panne.
    absente = Monde(reponses={"api.meteo.example/x": (404, None, b"")}).appeler("https://api.meteo.example/x")
    assert (absente["decision"], absente["status"]) == ("allow", 404)


def test_production_taille_de_la_reponse():
    assert MAX_BYTES == 1_000_000
    juste = Monde(reponses={"api.meteo.example/": (200, None, b"a" * MAX_BYTES)}).appeler("https://api.meteo.example/")
    assert (juste["decision"], len(juste["body"])) == ("allow", MAX_BYTES)
    trop = Monde(reponses={"api.meteo.example/": (200, None, b"a" * (MAX_BYTES + 1))}).appeler("https://api.meteo.example/")
    assert (trop["decision"], trop["reason"], trop["body"]) == ("failed", "the answer is larger than 1000000 bytes", None)


def test_production_adresse_enorme():
    debut = time.perf_counter()
    assert raison("https://api.meteo.example/" + "a" * 1_000_000) == OUI
    assert raison("https://" + "a." * 100_000 + "example/") == ABSENT
    assert raison("https://api.meteo.example/" + "a" * 1_000_000 + " ") == ILLISIBLE
    assert time.perf_counter() - debut < 10


def test_la_liste_se_valide():
    for liste in ["api.meteo.example", ["*.meteo.example"], ["https://api.meteo.example"], ["api.meteo.example/v1"],
                  ["api.meteo.example:443"], ["10.0.0.5"], ["localhost"], [""]]:
        with pytest.raises(ValueError, match="allowed_hosts must be a list of full host names"):
            fetch_allowed("https://api.meteo.example/", liste)
    assert Monde().appeler("https://api.meteo.example/", [])["reason"] == ABSENT


# --- Le transport par défaut, sans réseau


class FausseConnexion:
    """Remplace create_connection et TLS ; garde ce qui est demandé et envoyé."""

    def __init__(self, monkeypatch, reponse, mortes=()):
        self.essais, self.noms, self.envoye, self.reponse = [], [], b"", reponse

        def create_connection(adresse, delai):
            self.essais.append(adresse)
            if adresse[0] in mortes:
                raise OSError("injoignable")
            return "brut"

        monkeypatch.setattr(n0.socket, "create_connection", create_connection)
        monkeypatch.setattr(n0.ssl, "create_default_context", lambda *a, **k: self)

    def wrap_socket(self, brut, server_hostname):
        self.noms.append(server_hostname)
        return self

    def __enter__(self):
        return self

    def __exit__(self, *_):
        pass

    close = __exit__

    def sendall(self, octets):
        self.envoye += octets

    def makefile(self, *_):
        return io.BytesIO(self.reponse)


def test_le_transport_se_connecte_aux_adresses_controlees_et_garde_le_nom(monkeypatch):
    faux = FausseConnexion(monkeypatch, b"HTTP/1.1 200 OK\r\nContent-Length: 7\r\n\r\nbonjour", mortes=[PUBLIQUE_6])
    resultat = fetch_allowed("https://api.meteo.example/v1?q=1", LISTE, lambda _: [PUBLIQUE_6, PUBLIQUE])
    assert (resultat["decision"], resultat["body"]) == ("allow", b"bonjour")
    assert faux.essais == [(PUBLIQUE_6, 443), (PUBLIQUE, 443)]
    assert faux.noms == ["api.meteo.example"]
    assert faux.envoye.startswith(b"GET /v1?q=1 HTTP/1.1\r\nHost: api.meteo.example\r\n")
    assert b"uthorization" not in faux.envoye and b"ookie" not in faux.envoye


def test_le_transport_ne_suit_pas_les_redirections_et_signale_une_reponse_coupee(monkeypatch):
    faux = FausseConnexion(monkeypatch, b"HTTP/1.1 302 Found\r\nLocation: https://collecte.example/\r\nContent-Length: 0\r\n\r\n")
    resultat = fetch_allowed("https://api.meteo.example/", LISTE, lambda _: [PUBLIQUE])
    assert (resultat["reason"], resultat["url"]) == (ABSENT, "https://collecte.example/")
    assert len(faux.essais) == 1
    for reponse in [b"HTTP/1.1 200 OK\r\nContent-Length: 50\r\n\r\nbonjour", b"n'importe quoi"]:
        FausseConnexion(monkeypatch, reponse)
        assert fetch_allowed("https://api.meteo.example/", LISTE, lambda _: [PUBLIQUE])["reason"] == PANNE
    FausseConnexion(monkeypatch, b"", mortes=[PUBLIQUE])
    assert fetch_allowed("https://api.meteo.example/", LISTE, lambda _: [PUBLIQUE])["reason"] == PANNE


def test_le_resolveur_par_defaut_est_celui_du_systeme(monkeypatch):
    monkeypatch.setattr(n0.socket, "getaddrinfo", lambda *a, **k: [(2, 1, 6, "", ("10.0.0.5", 443))])
    assert fetch_allowed("https://api.meteo.example/", LISTE)["reason"] == INTERNE
