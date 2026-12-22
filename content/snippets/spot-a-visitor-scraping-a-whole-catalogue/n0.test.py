import json
import random
import shutil
import subprocess
import time
import unicodedata
from pathlib import Path

import pytest
from n0 import find_scrapers

ICI = Path(__file__).parent
SHOP = [f"/produit/{i}" for i in range(1000)]


def walk(visitor, pages, every=1):
    return [(visitor, i * every, page) for i, page in enumerate(pages)]


def scramble(pages):
    """Un ordre sans rapport avec le catalogue, le meme dans les deux langages."""
    return [pages[i * 617 % len(pages)] for i in range(len(pages))]


def draws(seed):
    """Tirage de Lehmer, identique en Python et en JavaScript."""
    while True:
        seed = seed * 48271 % 2147483647
        yield seed / 2147483647


def office(views, pages=SHOP):
    """Une adresse partagee : des pages populaires, d'autres que presque personne n'ouvre."""
    draw = draws(7)
    return walk("bureau", [scramble(pages)[int(len(pages) * next(draw) ** 3)] for _ in range(views)])


def only(visits, catalogue=SHOP, **options):
    return find_scrapers(visits, catalogue, **options)["visitors"][0]


def overflows(times, capacity=40, leak=0.5):
    """Modele du seau percé decrit par le scenario publie de CrowdSec, pages toutes differentes."""
    level, last = 0.0, times[0]
    for now in times:
        level = max(0.0, level - (now - last) / leak) + 1
        last = now
        if level > capacity:
            return True
    return False


def test_cas_nominal_un_aspirateur_et_un_visiteur():
    visits = walk("198.51.100.7", scramble(SHOP)) + walk("203.0.113.4", SHOP[10:16], 40)
    assert find_scrapers(visits, SHOP) == {
        "visitors": [
            {"visitor": "198.51.100.7", "suspect": True, "reason": "opened at least half of the catalogue, evenly",
             "pages": 1000, "views": 1000, "coverage": 100, "focus": 10, "order": 0},
            {"visitor": "203.0.113.4", "suspect": False, "reason": "too few different pages to tell",
             "pages": 6, "views": 6, "coverage": 0, "focus": 16, "order": 100},
        ],
        "outside": 0, "unreadable": 0,
    }


def test_point_de_rupture_le_meme_releve_reparti_sur_quarante_adresses():
    """1 000 pages depuis 40 adresses, 25 chacune : personne n'est signale."""
    visits = [(f"198.51.100.{i % 40}", i, page) for i, page in enumerate(SHOP)]
    rows = find_scrapers(visits, SHOP)["visitors"]
    assert len(rows) == 40
    assert {(row["pages"], row["suspect"]) for row in rows} == {(25, False)}


def test_point_de_rupture_temoin_depuis_une_seule_adresse():
    row = only(walk("198.51.100.1", SHOP))
    assert (row["pages"], row["suspect"]) == (1000, True)


def test_verdict_un_seuil_de_vitesse_manque_l_aspirateur_lent():
    """Une page par seconde : le seau de 40 qui se vide de 2 par seconde ne deborde jamais."""
    assert overflows([float(i) for i in range(1000)]) is False
    assert only(walk("lent", scramble(SHOP)))["suspect"] is True


def test_verdict_temoin_dix_pages_par_seconde_font_deborder_le_seau():
    assert overflows([i / 10 for i in range(1000)]) is True


def test_un_bureau_ouvre_la_moitie_du_catalogue_sans_etre_signale():
    row = only(office(2000))
    assert row["suspect"] is False
    assert row["reason"] == "views gather on a few pages"
    assert row["coverage"] >= 50


def test_un_aspirateur_qui_repasse_chaque_jour_reste_signale():
    row = only(walk("prix", scramble(SHOP) * 7))
    assert (row["suspect"], row["focus"], row["views"]) == (True, 10, 7000)


def test_l_ordre_du_catalogue_signale_avant_la_moitie():
    row = only(walk("suite", SHOP[:60]))
    assert (row["suspect"], row["coverage"], row["order"]) == (True, 6, 100)
    assert row["reason"] == "opened pages mostly in catalogue order, evenly"
    assert only(walk("envers", SHOP[59::-1]))["suspect"] is True


def test_moins_de_la_moitie_dans_le_desordre_n_est_pas_signale():
    row = only(walk("debut", scramble(SHOP)[:300]))
    assert (row["suspect"], row["reason"]) == (False, "neither half of the catalogue nor its order")


def test_une_semaine_attrape_ce_qu_un_jour_manque():
    week = walk("lent", scramble(SHOP), 600)
    assert only([visit for visit in week if visit[1] < 86400])["suspect"] is False
    assert only(week)["suspect"] is True


def test_un_robot_voulu_est_reconnu_par_son_adresse_pas_par_son_nom():
    visits = walk("192.0.2.10", SHOP) + walk("Googlebot", SHOP)
    rows = {row["visitor"]: row for row in find_scrapers(visits, SHOP, known=["192.0.2.10"])["visitors"]}
    assert rows["192.0.2.10"]["suspect"] is False
    assert rows["192.0.2.10"]["reason"] == "on your list of known visitors"
    assert rows["Googlebot"]["suspect"] is True


def test_un_acheteur_methodique_est_signale_lui_aussi():
    """La docstring le dit : un signalement demande un regard, pas un blocage."""
    assert only(walk("acheteur", SHOP[:60], 90))["suspect"] is True


def test_un_aspirateur_de_listes_n_est_pas_vu():
    result = find_scrapers(walk("listes", [f"/categorie?page={i}" for i in range(50)]), SHOP)
    assert result == {"visitors": [], "outside": 50, "unreadable": 0}


def test_limites_du_nombre_de_pages_et_de_la_moitie():
    assert only(walk("v", SHOP[:49]))["reason"] == "too few different pages to tell"
    assert only(walk("v", SHOP[:50]))["suspect"] is True
    assert only(walk("v", SHOP[:20]), min_pages=20)["suspect"] is True
    assert only(walk("v", scramble(SHOP)[:499]))["suspect"] is False
    assert only(walk("v", scramble(SHOP)[:500]))["suspect"] is True


def test_un_petit_catalogue_entierement_aspire_est_signale():
    """12, 30, 40 et 49 produits ouverts une fois chacun, reglages par defaut."""
    for size in (10, 12, 30, 40, 49, 50):
        for pages in (SHOP[:size], scramble(SHOP[:size])):
            row = only(walk("a", pages), SHOP[:size])
            assert (row["suspect"], row["pages"], row["coverage"]) == (True, size, 100), size
            assert row["reason"] == "opened at least half of the catalogue, evenly"


def test_limites_d_un_petit_catalogue_neuf_dixiemes_et_dix_pages():
    forty = SHOP[:40]
    assert only(walk("v", forty[:36]), forty)["suspect"] is True
    row = only(walk("v", forty[:35]), forty)
    assert (row["suspect"], row["reason"], row["coverage"]) == (False, "too few different pages to tell", 87)
    assert only(walk("v", SHOP[:9]), SHOP[:9])["reason"] == "too few different pages to tell"


def test_un_bureau_et_un_client_sur_un_petit_catalogue():
    """Le bureau ouvre tout sans etre signale ; le client qui regarde tout l'est."""
    row = only(office(400, SHOP[:40]), SHOP[:40])
    assert (row["pages"], row["suspect"], row["reason"]) == (40, False, "views gather on a few pages")
    assert only(walk("client", SHOP[:40], 90), SHOP[:40])["suspect"] is True


def test_un_aspirateur_qui_rouvre_souvent_les_memes_pages_n_est_pas_vu():
    """400 pages, dont 40 rouvertes quatre fois ; temoin : rouvertes une fois."""
    pages = scramble(SHOP)[:400]
    row = only(walk("prix", pages + pages[:40] * 4), pages)
    assert (row["coverage"], row["focus"], row["suspect"]) == (100, 35, False)
    assert row["reason"] == "views gather on a few pages"
    assert only(walk("prix", pages + pages[:40]), pages)["suspect"] is True


def test_limite_de_la_part_des_pages_les_plus_ouvertes():
    """100 pages, puis des retours sur dix d'entre elles : 25 % passe, 26 % non."""
    pages = scramble(SHOP)[:100]
    assert only(walk("v", pages + pages[:10] * 2), pages)["focus"] == 25
    assert only(walk("v", pages + pages[:10] * 2), pages)["suspect"] is True
    row = only(walk("v", pages + pages[:10] * 2 + pages[:2]), pages)
    assert (row["focus"], row["suspect"]) == (26, False)


def test_les_adresses_ordinaires_d_un_journal():
    """Code de suivi, barre finale, ancre : la meme page."""
    pages = [f"/produit/{i}{end}" for i in range(60) for end in ("?utm_source=lettre", "/", "#avis")]
    row = only(walk("v", pages))
    assert (row["pages"], row["views"]) == (60, 180)


def test_un_catalogue_dont_le_produit_est_dans_la_requete():
    catalogue = [f"/fiche.php?id={i}" for i in range(60)]
    assert only(walk("v", catalogue), catalogue)["pages"] == 60
    assert find_scrapers([("v", 1, "/fiche.php?id=3&utm=x")], catalogue)["outside"] == 1


def test_des_adresses_ecrites_autrement_se_voient_dans_outside():
    full = [f"https://exemple.fr{page}" for page in SHOP]
    assert find_scrapers(walk("v", SHOP), full) == {"visitors": [], "outside": 1000, "unreadable": 0}


def test_les_visites_dans_le_desordre_sont_remises_a_l_heure():
    visits = walk("v", SHOP[:60])
    assert find_scrapers(visits[::-1], SHOP) == find_scrapers(visits, SHOP)


def test_production_entree_vide():
    empty = {"visitors": [], "outside": 0, "unreadable": 0}
    assert find_scrapers([], []) == empty
    assert find_scrapers([], SHOP) == empty
    assert find_scrapers(walk("v", SHOP[:3]), []) == {**empty, "outside": 3}


def test_production_une_ligne_illisible_ne_coute_pas_les_autres():
    bad = [None, [], ("v", 1), ("", 1, "/produit/1"), ("v", "12:03", "/produit/1"), ("v", float("nan"), "/produit/1"),
           (None, 1, "/produit/1"), ("v", 1, None), ("v", True, "/produit/1")]
    result = find_scrapers(bad + walk("v", SHOP), SHOP)
    assert result["unreadable"] == 9
    assert result["visitors"][0]["pages"] == 1000


def test_production_encodage_inattendu():
    """Une adresse en accents decomposes n'est pas celle du catalogue : elle se compte dans outside."""
    page = "/produit/thé-🙂"
    assert only([("zoé", 1, page)], [page])["pages"] == 1
    assert find_scrapers([("zoé", 1, unicodedata.normalize("NFD", page))], [page])["outside"] == 1


def test_production_adresse_hostile():
    start = time.perf_counter()
    result = find_scrapers([("v", 1, "/" * 500_000 + "x" + "?" * 500_000)] * 20, SHOP)
    assert result["outside"] == 20
    assert time.perf_counter() - start < 20


def test_production_grand_volume():
    visits = [(f"v{i % 5000}", i, SHOP[i * 7 % 1000]) for i in range(200_000)]
    random.Random(1).shuffle(visits)
    start = time.perf_counter()
    assert len(find_scrapers(visits, SHOP)["visitors"]) == 5000
    assert time.perf_counter() - start < 30


@pytest.mark.skipif(shutil.which("node") is None, reason="node absent")
def test_parite_les_deux_langages_repondent_pareil():
    visits = office(2000) + walk("a", scramble(SHOP)) + walk("b", SHOP[:60]) + walk("c", SHOP[:9])
    visits += walk("d", scramble(SHOP)[:300]) + walk("k", SHOP) + [("a", 5, "/panier"), ("a", None, "/x"), ("e", 1.5, "/produit/3?x=1#y")]
    code = (f"import {{ findScrapers }} from {json.dumps((ICI / 'n0.js').as_uri())};"
            "import { readFileSync } from 'node:fs';"
            "const [v, c] = JSON.parse(readFileSync(0, 'utf8'));"
            "console.log(JSON.stringify(findScrapers(v, c, { known: ['k'] })));")
    there = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps([visits, SHOP]),
                           capture_output=True, text=True, check=True)
    assert json.loads(there.stdout) == find_scrapers(visits, SHOP, known=["k"])
    small = SHOP[:40]
    visits = [visit for size in range(1, 41) for visit in walk(f"v{size:02}", small[:size])] + office(400, small)
    there = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps([visits, small]),
                           capture_output=True, text=True, check=True)
    assert json.loads(there.stdout) == find_scrapers(visits, small)
