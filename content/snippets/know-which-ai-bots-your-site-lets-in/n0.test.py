import time
import unicodedata
import urllib.robotparser

from n0 import BOTS, audit_robots

BOM = chr(0xFEFF)
CLOSED = "User-agent: *\nDisallow: /\n"
NOT_A_PATH = "not a path: it must start with /"
NAME_NOT_READ = "User-agent name missing or not read in full"
WEB_PAGE = "this is a web page, not a rules file"


def of(text, bot, path="/", **options):
    report = audit_robots(text, [path], **options)
    return next(b for b in report["bots"] if b["bot"] == bot)


def allowed(text, path="/", bot="GPTBot"):
    return of(text, bot, path)["pages"][0]["allowed"]


def reasons(text):
    return [(i["line"], i["reason"]) for i in audit_robots(text)["ignored"]]


# --- Point de rupture -------------------------------------------------------


def test_point_de_rupture_la_page_dite_fermee_a_chatgpt_user_n_est_qu_une_demande():
    """« Disallow: / » : fermé à ChatGPT-User, avec la réserve d'OpenAI."""
    entry = of(CLOSED, "ChatGPT-User")
    assert entry["pages"][0]["allowed"] is False
    assert entry["may_ignore"] is True


def test_point_de_rupture_temoin_gptbot_est_rapporte_sans_reserve():
    entry = of(CLOSED, "GPTBot")
    assert entry["pages"][0]["allowed"] is False
    assert entry["may_ignore"] is False


def test_point_de_rupture_perplexity_user_est_rapporte_avec_la_reserve_de_perplexity():
    entry = of(CLOSED, "Perplexity-User")
    assert entry["pages"][0]["allowed"] is False
    assert entry["may_ignore"] is True


def test_les_reserves_sont_celles_que_les_editeurs_ecrivent():
    marked = [b["bot"] for b in audit_robots("")["bots"] if b["may_ignore"]]
    assert marked == ["ChatGPT-User", "Perplexity-User", "meta-externalfetcher", "Amzn-User"]


# --- Groupes et priorités, RFC 9309 -----------------------------------------


def test_un_groupe_nomme_remplace_le_groupe_etoile():
    text = "User-agent: *\nDisallow: /admin/\n\nUser-agent: GPTBot\nDisallow: /blog/\n"
    assert allowed(text, "/admin/x") is True
    assert allowed(text, "/admin/x", "ClaudeBot") is False
    assert of(text, "GPTBot")["group"] == "gptbot"
    assert of(text, "ClaudeBot")["group"] == "*"
    assert of("", "GPTBot")["group"] is None


def test_les_groupes_d_un_meme_robot_sont_reunis():
    text = "User-agent: GPTBot\nDisallow: /a\n\nUser-agent: GPTBot\nDisallow: /b\n"
    assert [allowed(text, p) for p in ("/a", "/b", "/c")] == [False, False, True]


def test_plusieurs_robots_partagent_un_groupe_malgre_ligne_vide_et_sitemap():
    text = "User-agent: GPTBot\n\nSitemap: https://example.com/s.xml\nUser-agent: CCBot\nDisallow: /\n"
    assert allowed(text) is False
    assert allowed(text, bot="CCBot") is False


def test_la_regle_la_plus_longue_l_emporte_et_allow_gagne_a_egalite():
    text = "User-agent: *\nDisallow: /\nAllow: /blog/\n"
    entry = of(text, "GPTBot", "/blog/a")
    assert entry["pages"][0] == {"path": "/blog/a", "allowed": True, "rule": "Allow: /blog/"}
    assert allowed(text, "/tarifs") is False
    assert allowed("User-agent: *\nDisallow: /p\nAllow: /p\n", "/p") is True
    assert allowed("User-agent: *\nAllow: /p\nDisallow: /p\n", "/p") is True


def test_etoile_et_fin_de_chemin():
    text = "User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?tri=\n"
    assert allowed(text, "/a.pdf") is False
    assert allowed(text, "/a.pdf?x=1") is True
    assert allowed(text, "/liste?tri=prix") is False
    assert allowed("User-agent: *\nDisallow: /a*a$\n", "/a") is True
    assert allowed("User-agent: *\nDisallow: /fin$\n", "/fin") is False
    assert allowed("User-agent: *\nDisallow: /fin$\n", "/final") is True


def test_robots_txt_reste_toujours_ouvert():
    assert allowed(CLOSED, "/robots.txt") is True


def test_applebot_non_nomme_suit_googlebot():
    text = "User-agent: Googlebot\nDisallow: /prive/\n"
    assert of(text, "Applebot")["group"] == "googlebot"
    assert allowed(text, "/prive/a", "Applebot") is False
    assert allowed(text, "/prive/a", "Applebot-Extended") is True


def test_un_nom_voisin_ne_compte_pas():
    assert allowed("User-agent: Claude\nDisallow: /\n", bot="ClaudeBot") is True
    assert allowed("User-agent: Applebot\nDisallow: /\n", bot="Applebot-Extended") is True
    assert allowed("User-agent: GPTBot/1.0\nDisallow: /\n") is False


def test_amzn_searchbot_n_est_pas_dans_la_table():
    assert "Amzn-SearchBot" not in BOTS


def test_chaque_robot_de_la_table_est_rapporte_et_la_table_se_remplace():
    assert [b["bot"] for b in audit_robots("")["bots"]] == list(BOTS)
    assert of("User-agent: Bytespider\nDisallow: /\n", "Bytespider", bots={"Bytespider": "?"})["group"] == "bytespider"
    assert "Bytespider" not in BOTS
    assert [BOTS[b] for b in ("Google-Extended", "Applebot-Extended")] == ["control", "control"]


# --- Lignes non lues --------------------------------------------------------


def test_les_lignes_non_lues_sont_rendues_avec_leur_raison():
    text = "Disallow: /x\nUser-agent: GPTBot\nDisalow: /\nDisallow: admin\nbonjour\nUser-agent: 123\n"
    assert reasons(text) == [
        (1, "rule before any User-agent"),
        (3, "line not understood"),
        (4, "path does not start with / or *"),
        (5, "line not understood"),
        (6, NAME_NOT_READ),
    ]
    assert allowed(text) is True


def test_un_nom_de_robot_lu_en_partie_est_signale():
    text = "User-agent: GPTBot, ClaudeBot\nDisallow: /\n"
    assert [allowed(text), allowed(text, bot="ClaudeBot")] == [False, True]
    for name in ("GPTBot, ClaudeBot", "GPTBot,ClaudeBot", "GPTBot/1.0,ClaudeBot", "GPTBot ClaudeBot", "*bot", "*/1.0", "* GPTBot", "123", "MJ12bot", ""):
        assert reasons(f"User-agent: {name}\nDisallow: /\n") == [(1, NAME_NOT_READ)], name
    assert allowed("User-agent: *bot\nDisallow: /\n") is True
    for name in ("GPTBot", "*", "GPTBot/1.0", "meta-externalagent", "GPTBot # entraînement"):
        assert reasons(f"User-agent: {name}\nDisallow: /\n") == [], name


def test_un_groupe_reduit_a_crawl_delay_est_reuni_au_suivant():
    text = "User-agent: GPTBot\nCrawl-delay: 10\n\nUser-agent: *\nDisallow: /admin\n"
    assert allowed(text, "/admin") is False
    assert of(text, "GPTBot")["group"] == "gptbot"


def test_les_preferences_d_entrainement_ne_sont_pas_evaluees():
    text = "User-agent: GPTBot\nContent-Usage: train-ai=n\nAllow: /\n\nUser-agent: __usage_ai-training\nDisallow: /\n"
    assert reasons(text) == [(2, "line not understood")]
    assert allowed(text) is True


def test_une_page_web_n_est_pas_lue_comme_un_fichier_de_regles():
    report = audit_robots("<!doctype html><title>Accueil</title>")
    assert report == {"bots": [], "warnings": [WEB_PAGE], "ignored": []}


# --- La bibliothèque standard -----------------------------------------------


def test_la_bibliotheque_standard_depend_de_la_version_de_python():
    """Avant 3.13.14 et 3.14.5, urllib.robotparser suit l'ordre du fichier et ignore « * »."""
    old = not hasattr(urllib.robotparser, "merge_entries")
    for text, path, expected in (
        ("User-agent: *\nDisallow: /\nAllow: /blog/\n", "/blog/a", True),
        ("User-agent: *\nDisallow: /*.pdf$\n", "/a.pdf", False),
    ):
        parser = urllib.robotparser.RobotFileParser()
        parser.parse(text.splitlines())
        assert allowed(text, path) is expected
        assert parser.can_fetch("GPTBot", "https://example.com" + path) is (expected != old)


# --- Production -------------------------------------------------------------


def test_production_entree_ordinaire():
    text = "User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n"
    report = audit_robots(text, ["/", "/wp-admin/x", "/wp-admin/admin-ajax.php"])
    assert [p["allowed"] for p in report["bots"][0]["pages"]] == [True, False, True]


def test_production_entree_vide():
    assert allowed("") is True
    assert allowed("User-agent: *\nDisallow:\n") is True
    assert audit_robots(CLOSED, [])["bots"][0]["pages"] == []


def test_production_encodage_marque_d_ordre_fins_de_ligne_casse_et_accents():
    assert allowed(BOM + "user-AGENT : gptbot\r\ndisallow : /\r\n") is False
    assert allowed("User-agent: GPTBot\rDisallow: /\r") is False
    text = "User-agent: *\nDisallow: /privé/\n"
    assert allowed(text, "/priv%c3%a9/a") is False
    assert allowed(text, "/privé/a") is False
    assert allowed(text, unicodedata.normalize("NFD", "/privé/a")) is True
    assert allowed("User-agent: *\nDisallow: /%7Ea\n", "/~a") is False
    assert allowed("User-agent: *\nDisallow: /Tarifs\n", "/tarifs") is True


def test_production_un_chemin_invalide_n_arrete_pas_les_autres():
    pages = audit_robots(CLOSED, ["blog", "https://example.com/a", "/a"])["bots"][0]["pages"]
    assert [p["allowed"] for p in pages] == [None, None, False]
    assert pages[0]["reason"] == NOT_A_PATH


def test_production_un_fichier_de_plus_de_500_kio_est_lu_en_entier():
    assert allowed("#" * (500 * 1024) + "\nUser-agent: *\nDisallow: /\n") is False


def test_production_entree_hostile_et_grande():
    start = time.perf_counter()
    stars = "User-agent: *\nDisallow: /" + "*a" * 20000 + "b\n"
    assert allowed(stars, "/" + "a" * 20000) is True
    big = "User-agent: *\n" + "".join(f"Disallow: /p{i}/\n" for i in range(20000))
    assert audit_robots(big, ["/p9/x"] * 50)["bots"][0]["pages"][0]["allowed"] is False
    assert len(audit_robots("x\n" * 100000)["ignored"]) == 20
    assert time.perf_counter() - start < 30
