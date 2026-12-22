"""Tests de n0 : page leurre et lecture du journal d'accès."""

import time
from html.parser import HTMLParser

import pytest

from n0 import DECOY_LINK, MAXIMUM_LINE, open_groups, report

LEURRE = "/members-archive/"
REGLES = "User-agent: *\nDisallow: /members-archive/\n"
NAVIGATEUR = "Mozilla/5.0 (X11; Linux x86_64) Firefox/140.0"


def ligne(adresse, cible, agent="ExampleBot/1.0", referent="-", statut=200):
    return (f'{adresse} - - [22/Dec/2026:10:00:00 +0100] "GET {cible} HTTP/1.1" '
            f'{statut} 512 "{referent}" "{agent}"')


def adresses(rapport):
    return [v["address"] for v in rapport["visitors"]]


def test_point_de_rupture_un_aspirateur_qui_suit_le_plan_du_site_reste_invisible():
    """« 200 pages produit relevées, aucune ligne au rapport » ; témoin : une requête au leurre."""
    pages = [ligne("203.0.113.66", f"/produits/{i}") for i in range(200)]
    assert report(pages, REGLES, LEURRE) == {"visitors": [], "skipped": [], "unreadable": 0}
    assert adresses(report(pages + [ligne("203.0.113.66", LEURRE)], REGLES, LEURRE)) == ["203.0.113.66"]


def test_un_robot_qui_demande_le_leurre_est_rapporte():
    rapport = report([ligne("203.0.113.9", LEURRE, "python-requests/2.32")], REGLES, LEURRE)
    assert rapport["visitors"] == [{
        "address": "203.0.113.9", "hits": 1, "first": "22/Dec/2026:10:00:00 +0100",
        "agent": "python-requests/2.32", "read_rules": False,
    }]


def test_read_rules_dit_si_la_meme_adresse_a_demande_robots_txt():
    lignes = [ligne("198.51.100.4", "/robots.txt"), ligne("198.51.100.4", LEURRE)]
    assert report(lignes, REGLES, LEURRE)["visitors"][0]["read_rules"] is True
    assert report(lignes[:1], REGLES, LEURRE)["visitors"] == []


def test_une_personne_curieuse_est_au_rapport_comme_un_robot():
    """Docstring : « A person who reads robots.txt and types the address is in it »."""
    assert adresses(report([ligne("203.0.113.20", LEURRE, NAVIGATEUR)], REGLES, LEURRE)) == ["203.0.113.20"]


def test_une_image_posee_sur_un_autre_site_fait_rapporter_ses_visiteurs():
    lignes = [ligne(f"203.0.113.{i}", LEURRE, NAVIGATEUR, "https://forum.example.org/") for i in (31, 32, 33)]
    assert len(report(lignes, REGLES, LEURRE)["visitors"]) == 3


def test_une_adresse_partagee_ne_fait_qu_une_entree():
    lignes = [ligne("203.0.113.40", LEURRE, "A"), ligne("203.0.113.40", LEURRE, "B")]
    [visiteur] = report(lignes, REGLES, LEURRE)["visitors"]
    assert (visiteur["hits"], visiteur["agent"]) == (2, "A")


@pytest.mark.parametrize("adresse", ["127.0.0.1", "10.1.2.3", "172.31.0.1", "192.168.1.9", "169.254.0.2",
                                     "100.64.0.1", "::1", "fd00::5", "fe80::1", "::ffff:10.0.0.1"])
def test_une_adresse_interne_est_ecartee_avec_sa_raison(adresse):
    rapport = report([ligne(adresse, LEURRE)], REGLES, LEURRE)
    assert rapport["visitors"] == []
    assert rapport["skipped"][0]["reason"] == "internal network address"


@pytest.mark.parametrize("adresse", ["172.32.0.1", "100.128.0.1", "2001:db8::1f", "crawler.example.net"])
def test_les_autres_adresses_restent_au_rapport(adresse):
    assert adresses(report([ligne(adresse, LEURRE)], REGLES, LEURRE)) == [adresse]


@pytest.mark.parametrize("cible", ["/members-archive/?p=2", "/members-archive/a.html", "/members%2Darchive/",
])
def test_les_formes_du_meme_chemin_sont_reconnues(cible):
    assert adresses(report([ligne("203.0.113.9", cible)], REGLES, LEURRE)) == ["203.0.113.9"]


@pytest.mark.parametrize("cible", ["/members-archive", "/produits/?ref=/members-archive/",
                                   "/search?u=http://x/members-archive/", "/Members-Archive/", "http://www.example.com/members-archive/"])
def test_ce_que_robots_txt_n_interdit_pas_n_est_pas_rapporte(cible):
    assert report([ligne("203.0.113.9", cible)], REGLES, LEURRE)["visitors"] == []


BRUT, ENCODE = "/archives-privées/", "/archives-priv%C3%A9es/"


@pytest.mark.parametrize("regle", [BRUT, ENCODE, "/archives-priv%c3%a9es/", "/archives-priv*es/$"])
@pytest.mark.parametrize("leurre", [BRUT, ENCODE, "/archives-priv%c3%a9es/"])
@pytest.mark.parametrize("cible", [BRUT, ENCODE, "/archives-priv%c3%a9es/", r"/archives-priv\xC3\xA9es/", r"/archives-priv\xc3\xa9es/?p=2"])
def test_une_adresse_accentuee_se_reconnait_sous_toutes_ses_ecritures(regle, leurre, cible):
    """Docstring : « the three are brought to one spelling » (RFC 9309, 2.2.2)."""
    rapport = report([ligne("198.51.100.7", cible)], f"User-agent: *\nDisallow: {regle}\n", leurre)
    assert (adresses(rapport), rapport["unreadable"]) == (["198.51.100.7"], 0)


def test_une_autre_adresse_accentuee_n_est_ni_interdite_ni_rapportee():
    regles = f"User-agent: *\nDisallow: {ENCODE}\n"
    for cible in ("/archives-priv%C3%A8es/", "/archives-privees/", "/archives-priv%E9es/", "/archives-priv%C3%A9es%2F"):
        assert report([ligne("198.51.100.7", cible)], regles, BRUT)["visitors"] == []
    assert open_groups(regles, "/archives-privèes/") == ["*"]


def test_la_longueur_d_une_regle_ne_depend_pas_de_son_ecriture():
    for allow, disallow in ((BRUT, ENCODE), (ENCODE, BRUT)):
        assert open_groups(f"User-agent: *\nAllow: {allow}\nDisallow: {disallow}", BRUT) == ["*"]


def test_un_journal_sans_navigateur_rend_un_agent_nul():
    brut = f'203.0.113.9 - - [22/Dec/2026:10:00:00 +0100] "GET {LEURRE} HTTP/1.1" 200 512'
    assert report([brut], REGLES, LEURRE)["visitors"][0]["agent"] is None


def test_un_groupe_nomme_sans_l_interdiction_fait_refuser_le_rapport():
    """« a crawler that finds its own name ignores the "*" group » (RFC 9309)."""
    regles = REGLES + "\nUser-agent: Googlebot\nAllow: /\n"
    assert open_groups(regles, LEURRE) == ["googlebot"]
    with pytest.raises(ValueError, match="robots.txt does not forbid the decoy to: googlebot"):
        report([], regles, LEURRE)
    repare = regles + "Disallow: /members-archive/\n"
    assert open_groups(repare, LEURRE) == []


def test_des_agents_qui_se_suivent_partagent_le_groupe():
    assert open_groups("User-agent: a\nUser-agent: *\nDisallow: /members-archive/", LEURRE) == []


@pytest.mark.parametrize("regles, ouverts", [
    ("User-agent: *\nDisallow:", ["*"]),
    ("User-agent: *\nDisallow: /members-archive/\nAllow: /members-archive/", ["*"]),
    ("User-agent: *\nDisallow: /\nAllow: /members", ["*"]),
    ("User-agent: *\nAllow: /\nDisallow: /members-archive/", []),
    ("User-agent: *\nDisallow: /*archive/", []),
    ("User-agent: *\nDisallow: /members-archive/$", []),
    ("user-agent:*\r\ndisallow: /members # leurre\r\n", []),
])
def test_la_regle_la_plus_longue_l_emporte_et_allow_gagne_l_egalite(regles, ouverts):
    assert open_groups(regles, LEURRE) == ouverts


@pytest.mark.parametrize("regles", ["", "User-agent: Googlebot\nDisallow: /members-archive/"])
def test_sans_groupe_pour_tous_le_rapport_est_refuse(regles):
    with pytest.raises(ValueError, match=r"robots.txt does not forbid the decoy to: \*"):
        report([], regles, LEURRE)


@pytest.mark.parametrize("leurre", ["", "/", "members-archive/", "/members-archive/?p=1", "/members-archive/#a"])
def test_un_leurre_qui_n_est_pas_un_chemin_sous_la_racine_est_refuse(leurre):
    with pytest.raises(ValueError, match="the decoy must be a path below the root, such as /members-archive/"):
        report([], REGLES, leurre)


class _Lien(HTMLParser):
    attributs, texte = None, ""

    def handle_starttag(self, tag, attrs):
        self.attributs = dict(attrs)

    def handle_data(self, data):
        self.texte += data


def test_le_lien_est_cache_au_rendu_au_clavier_et_marque_nofollow():
    lien = _Lien()
    lien.feed(DECOY_LINK)
    assert lien.attributs == {"href": LEURRE, "rel": "nofollow", "hidden": None, "style": "display:none"}
    assert lien.texte == "Trap for automated programs, do not follow"


def test_production_entree_vide():
    vide = {"visitors": [], "skipped": [], "unreadable": 0}
    assert report([], REGLES, LEURRE) == vide
    assert report(["", "   \n"], REGLES, LEURRE) == vide


def test_production_encodage_inattendu():
    bom = chr(0xFEFF)
    lignes = [bom + ligne("203.0.113.9", LEURRE, "Robot é 🤖"), ligne("203.0.113.9", "/%ff%zz"), "\x00\x01"]
    rapport = report(lignes, bom + REGLES, LEURRE)
    assert rapport["visitors"][0]["agent"] == "Robot é 🤖"
    assert rapport["unreadable"] == 1


def test_production_requete_qui_n_est_pas_du_http():
    brut = '203.0.113.30 - - [22/Dec/2026:10:00:00 +0100] "\\x16\\x03\\x01" 400 157 "-" "-"'
    assert report([brut], REGLES, LEURRE) == {"visitors": [], "skipped": [], "unreadable": 0}


def test_production_guillemets_echappes_et_champs_en_plus():
    brut = ligne("203.0.113.9", LEURRE, 'a \\"b\\" c') + ' "198.51.100.1" 0.004'
    assert report([brut], REGLES, LEURRE)["visitors"][0]["agent"] == 'a \\"b\\" c'


def test_production_limite_de_longueur_de_ligne():
    base = ligne("203.0.113.9", LEURRE, "")
    juste = ligne("203.0.113.9", LEURRE, "a" * (MAXIMUM_LINE - len(base)))
    assert report([juste], REGLES, LEURRE)["unreadable"] == 0
    assert report([juste + "a"], REGLES, LEURRE)["unreadable"] == 1


def test_production_gros_journal_et_lignes_hostiles():
    journal = [ligne(f"203.0.{i % 200}.{i % 250}", LEURRE if i % 10 == 0 else "/p") for i in range(100_000)]
    hostiles = ['a b c [' + "]" * 16000, '1 - - [x] "' + "\\" * 16001] * 200
    debut = time.perf_counter()
    rapport = report(journal + hostiles, REGLES, LEURRE)
    assert rapport["unreadable"] == 400
    assert time.perf_counter() - debut < 20
