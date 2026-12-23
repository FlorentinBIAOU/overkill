import json
import shutil
import subprocess
import time
import unicodedata
from pathlib import Path

import pytest
from n0 import split_traffic

ICI = Path(__file__).parent
CHROME = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0 Safari/537.36"
CUBOT = "Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36"
GOOGLEBOT = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"


def line(address, path, agent=CHROME, referrer="-", method="GET", status=200):
    return f'{address} - - [22/Dec/2026:10:00:00 +0100] "{method} {path} HTTP/1.1" {status} 512 "{referrer}" "{agent}"'


def person(address="192.0.2.10", agent=CHROME):
    return [line(address, "/", agent), line(address, "/style.css", agent),
            line(address, "/tarifs", agent, "https://exemple.test/")]


def silent(address, count, agent=CHROME, referrer="-"):
    return [line(address, f"/article/{i}", agent, referrer) for i in range(count)]


def split(*lines, **options):
    return split_traffic("\n".join(lines), **options)


def reasons(report):
    return {row["address"]: row["reason"] for row in report["visitors"]}


def test_cas_nominal_une_personne_et_un_moteur():
    report = split(*person(), line("198.51.100.7", "/", GOOGLEBOT))
    assert report["pages"] == {"kept": 2, "removed": 1}
    assert reasons(report) == {"192.0.2.10": "nothing marks it as a robot",
                               "198.51.100.7": "name on the list of robots"}
    assert (report["unreadable"], report["files_logged"]) == (0, True)


def test_point_de_rupture_un_navigateur_pilote_qui_charge_les_fichiers_est_compte():
    robot = [line("203.0.113.5", "/style.css")] + silent("203.0.113.5", 200)
    assert split(*robot)["pages"] == {"kept": 200, "removed": 0}


def test_point_de_rupture_temoin_le_meme_sans_fichier_est_retire():
    report = split(*person(), *silent("203.0.113.5", 200))
    assert report["pages"] == {"kept": 2, "removed": 200}
    assert reasons(report)["203.0.113.5"] == "several pages, no static file loaded, no referrer"


def test_angle_mort_une_page_d_origine_ou_quatre_pages_par_adresse():
    referred = split(*person(), *silent("203.0.113.5", 50, referrer="https://exemple.test/"))
    assert referred["pages"] == {"kept": 52, "removed": 0}
    spread = [hit for i in range(40) for hit in silent(f"203.0.113.{i}", 4)]
    assert split(*person(), *spread)["pages"] == {"kept": 162, "removed": 0}


def test_limite_cinq_pages_sans_fichier():
    assert split(*person(), *silent("203.0.113.5", 4))["pages"]["removed"] == 0
    assert split(*person(), *silent("203.0.113.5", 5))["pages"]["removed"] == 5


def test_une_visite_revenue_avec_son_cache_reste_comptee():
    again = silent("192.0.2.20", 8, referrer="https://exemple.test/")
    assert split(*person(), *again)["pages"]["removed"] == 0


def test_journal_sans_fichier_statique_la_regle_n_est_pas_appliquee_et_c_est_dit():
    report = split(*silent("203.0.113.5", 50))
    assert report["files_logged"] is False
    assert report["pages"] == {"kept": 50, "removed": 0}


def test_les_trois_autres_conduites():
    report = split(
        line("203.0.113.1", "/", "-"),
        line("203.0.113.2", "/", method="HEAD"),
        line("203.0.113.3", "/robots.txt"), line("203.0.113.3", "/"),
    )
    assert reasons(report) == {"203.0.113.1": "sends no user agent", "203.0.113.2": "only HEAD requests",
                               "203.0.113.3": "asked for robots.txt and loaded no static file"}


def test_un_curieux_qui_ouvre_robots_txt_avec_un_navigateur_reste_compte():
    assert split(*person(), line("192.0.2.10", "/robots.txt"))["pages"] == {"kept": 2, "removed": 0}


def test_le_telephone_cubot_n_est_pas_un_robot_et_okhttp_non_plus():
    report = split(*person("192.0.2.11", CUBOT), line("192.0.2.12", "/", "okhttp/4.12.0"))
    assert report["pages"]["removed"] == 0


def test_les_noms_manques_au_premier_essai_sont_retires():
    names = ["Java/21", "Feedly/1.0", "Mozilla/5.0 (compatible; Zabbix)"]
    hits = [line(f"203.0.113.{i}", "/", name) for i, name in enumerate(names)]
    assert split(*hits)["pages"] == {"kept": 0, "removed": 3}


def test_la_liste_de_l_appelant_remplace_celle_par_defaut():
    hit = line("203.0.113.6", "/", "MonSurveillant/1.0")
    assert split(hit)["pages"]["removed"] == 0
    assert split(hit, agents=["monsurveillant"])["pages"]["removed"] == 1


def test_point_de_rupture_un_nom_absent_de_la_liste_est_compte():
    absent = "Mozilla/5.0 (compatible; Google-InspectionTool/1.0)"
    report = split(*person(), line("198.51.100.7", "/", absent), line("198.51.100.8", "/", GOOGLEBOT))
    assert report["pages"] == {"kept": 3, "removed": 1}


def test_point_de_rupture_un_lecteur_aux_fichiers_en_cache_est_retire():
    """Referrer-Policy: no-referrer, fichiers en cache : cinq pages, toutes retirées."""
    assert split(*person(), *silent("192.0.2.20", 4))["pages"] == {"kept": 6, "removed": 0}
    for count in (5, 6):
        report = split(*person(), *silent("192.0.2.20", count))
        assert report["pages"] == {"kept": 2, "removed": count}
        assert reasons(report)["192.0.2.20"] == "several pages, no static file loaded, no referrer"
    # Témoins : la page d'origine transmise, ou un fichier revalidé.
    again = silent("192.0.2.20", 6, referrer="https://exemple.test/")
    assert split(*person(), *again)["pages"] == {"kept": 8, "removed": 0}
    checked = line("192.0.2.20", "/style.css", status=304)
    assert split(*person(), checked, *silent("192.0.2.20", 6))["pages"] == {"kept": 8, "removed": 0}


def test_une_application_okhttp_est_retiree_a_partir_de_cinq_appels():
    def calls(count):
        app = [line("192.0.2.12", f"/api/commandes/{i}", "okhttp/4.12.0") for i in range(count)]
        return split(*person(), *app)["pages"]

    assert calls(4) == {"kept": 6, "removed": 0}
    assert calls(6) == {"kept": 2, "removed": 6}


def test_un_lecteur_en_cache_qui_ouvre_robots_txt_est_retire_des_la_premiere_page():
    report = split(line("192.0.2.20", "/"), line("192.0.2.20", "/robots.txt"))
    assert (report["pages"], report["files_logged"]) == ({"kept": 0, "removed": 1}, False)


def test_les_fichiers_statiques_ne_sont_pas_des_pages():
    paths = ["/a.css", "/fonts/inter.ttf", "/site.webmanifest", "/manifest.json", "/video/accueil.mp4", "/a.js.map", "/LOGO.PNG?v=2"]
    assert split(line("192.0.2.1", "/"), *[line("192.0.2.1", p) for p in paths])["pages"]["kept"] == 1
    # Annoncé : seule la fin du chemin décide.
    others = ["/tarifs.pdf", "/feed.xml", "/api/panier", "/wiki/node.js"]
    assert split(*[line("192.0.2.1", p) for p in others])["pages"]["kept"] == 3
    assert split(*[line("192.0.2.1", p) for p in others], files=[".pdf", ".xml"])["pages"]["kept"] == 2


@pytest.mark.parametrize("status", [301, 302, 403, 404, 500])
def test_un_fichier_refuse_absent_ou_deplace_n_est_pas_charge(status):
    robot = [line("203.0.113.5", "/wp-includes/x.js", status=status)] + silent("203.0.113.5", 20)
    assert split(*person(), *robot)["pages"] == {"kept": 2, "removed": 20}
    assert split(*robot)["files_logged"] is False


def test_un_fichier_charge_en_entier_en_partie_ou_revalide():
    for status in (200, 206, 304):
        visit = [line("192.0.2.1", "/video/accueil.mp4", status=status)] + silent("192.0.2.1", 6)
        report = split(*visit)
        assert (report["pages"]["kept"], report["files_logged"]) == (6, True)
    assert split(line("192.0.2.1", "/style.css", method="HEAD"), line("192.0.2.1", "/"))["files_logged"] is False


def test_des_noms_ordinaires_de_robots_sont_sur_la_liste():
    names = ["Python-urllib/3.12", "GoogleOther", "Mediapartners-Google", "ChatGPT-User/1.0", "StatusCake"]
    hits = [line(f"203.0.113.{i}", "/", name) for i, name in enumerate(names)]
    assert split(*hits)["pages"] == {"kept": 0, "removed": 5}


def test_production_une_longue_liste_et_un_nom_qui_revient():
    hits = [line(f"198.51.{i // 250}.{i % 250}", "/") for i in range(50_000)]
    start = time.perf_counter()
    assert split(*hits, agents=[f"inconnu-{k}[a-z]+/" for k in range(600)])["pages"]["kept"] == 50_000
    assert time.perf_counter() - start < 20


def test_production_entree_vide():
    assert split_traffic("") == {"pages": {"kept": 0, "removed": 0}, "visitors": [],
                                 "unreadable": 0, "files_logged": False}


def test_production_lignes_illisibles_comptees_et_les_autres_lues():
    common = '192.0.2.1 - - [22/Dec/2026:10:00:00 +0100] "GET / HTTP/1.1" 200 512'
    report = split(common, "vhost.test:443 " + line("192.0.2.1", "/"), "x" * 20000, line("192.0.2.2", "/"))
    assert (report["unreadable"], report["pages"]["kept"]) == (3, 1)


def test_production_encodage_marque_d_ordre_fins_windows_et_nfd():
    agent = unicodedata.normalize("NFD", "Éclaireur 🤖" + chr(0x200B) + " BOT")
    report = split_traffic(chr(0xFEFF) + line("192.0.2.1", "/", agent) + "\r\n\r\n")
    assert (report["unreadable"], report["pages"]["removed"]) == (0, 1)


def test_production_grand_journal_et_ligne_hostile():
    hits = [line(f"198.51.100.{i % 250}", f"/a/{i}") for i in range(100_000)]
    hostile = '192.0.2.9 - - [x] "GET / H" 200 1 "' + "\\" * 15000
    start = time.perf_counter()
    assert split(*hits, hostile)["unreadable"] == 1
    assert time.perf_counter() - start < 20


@pytest.mark.skipif(shutil.which("node") is None, reason="node absent")
def test_parite_python_et_javascript():
    log = chr(0xFEFF) + "\r\n".join(
        person() + silent("203.0.113.5", 6) + person("192.0.2.11", CUBOT)
        + [line("198.51.100.7", "/", GOOGLEBOT), line("203.0.113.1", "/", ""), "illisible"])
    code = ("import {splitTraffic} from './n0.js';let s='';process.stdin.on('data',d=>s+=d);"
            "process.stdin.on('end',()=>console.log(JSON.stringify(splitTraffic(JSON.parse(s)))))")
    out = subprocess.run(["node", "--input-type=module", "-e", code], input=json.dumps(log),
                         capture_output=True, text=True, cwd=ICI, check=True).stdout
    js = json.loads(out)
    js["files_logged"] = js.pop("filesLogged")
    assert js == split_traffic(log)
