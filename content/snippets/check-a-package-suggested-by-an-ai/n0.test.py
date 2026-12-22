import io
import json
import subprocess
import time
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import unquote

import pytest

import n0
from n0 import MAX_NAME, MIN_AGE_DAYS, MIN_RELEASES, check_package, one_slip_apart

JOUR = "2026-12-22"

# Les registres, remplacés par un double local. La date de la première version,
# le nombre de versions et la mention de retrait sont ceux que npm et PyPI
# rendaient le 22 décembre 2026 ; le reste de chaque document est reconstruit
# dans la forme réelle de leurs réponses. (première, versions, compléments)
NPM = {
    "express": ("2010-12-29", 290, {}),
    "@types/react": ("2016-05-17", 718, {}),
    "preact": ("2015-09-11", 293, {}),
    "babel-core": ("2015-02-15", 257, {}),
    "react-codeshift": ("2026-01-14", 1, {}),
    "loadsh": ("2018-09-13", 4, {"deprecated": "This is a typosquat on the popular Lodash package."}),
    "request": ("2011-01-22", 126, {"deprecated": "request has been deprecated"}),
    "crossenv": ("2017-08-01", 4, {"latest": "0.0.2-security"}),
    "huggingface-cli": ("2026-04-09", 1, {"latest": "0.0.1-security"}),
}
PYPI = {
    "requests": ("2011-02-14", 160, {}),
    "jwt": ("2014-04-16", 18, {}),
    "fitz": ("2026-08-11", 1, {}),
    "bs4": ("2016-03-03", 3, {}),
    "python-dotenv": ("2014-09-08", 52, {}),
}


def npm(name, first, count, latest=None, deprecated=None, created=None):
    latest = latest or f"1.0.{count - 1}"
    names = [f"1.0.{i}" for i in range(count - 1)] + [latest]
    extra = {"deprecated": deprecated} if deprecated else {}
    return {
        "_id": name, "name": name, "dist-tags": {"latest": latest},
        "versions": {v: {"name": name, "version": v, **extra} for v in names},
        "time": {"created": f"{created or first}T10:00:00.000Z", "modified": f"{JOUR}T00:00:00.000Z",
                 **{v: f"{first}T10:00:00.000Z" for v in names}},
    }


def pypi(name, first, count, status="active", yanked=False):
    versions = [f"1.0.{i}" for i in range(count)]
    return {
        "name": name, "meta": {"api-version": "1.4"}, "project-status": {"status": status},
        "versions": versions,
        "files": [{"filename": f"{name}-{v}.tar.gz", "upload-time": f"{first}T10:00:00.000000Z",
                   "yanked": yanked} for v in versions],
    }


def registre(vues=None):
    def fetch(url, accept):
        if vues is not None:
            vues.append((url, accept))
        if url.startswith("https://registry.npmjs.org/"):
            nom, table, forme = unquote(url[27:]), NPM, npm
        else:
            nom, table, forme = url[len("https://pypi.org/simple/"):-1], PYPI, pypi
        if nom not in table:
            return None
        premiere, versions, extra = table[nom]
        return forme(nom, premiere, versions, **extra)
    return fetch


def sert(document):
    return lambda url, accept: document


def controle(nom, reg, connus=(), fetch=None):
    return check_package(nom, reg, connus, today=JOUR, fetch=fetch or registre())


def test_point_de_rupture_jwt_ancien_et_suivi_passe_alors_que_ce_n_est_pas_pyjwt():
    """« jwt » est sur PyPI depuis 2014, et ce n'est pas PyJWT."""
    assert controle("jwt", "pypi", ["pyjwt"]) == {
        "decision": "no-objection", "reasons": [], "first_release": "2014-04-16",
        "age_days": 4633, "releases": 18, "near": None}


def test_point_de_rupture_temoin_fitz_et_sa_version_unique_vont_a_la_relecture():
    assert controle("fitz", "pypi", ["pymupdf"]) == {
        "decision": "review", "reasons": ["few-releases"], "first_release": "2026-08-11",
        "age_days": 133, "releases": 1, "near": None}


def test_un_nom_que_le_registre_ne_connait_pas_n_est_pas_installable():
    assert controle("huggingface-cli", "pypi") == {
        "decision": "missing", "reasons": ["not-in-registry"], "first_release": None,
        "age_days": None, "releases": None, "near": None}


def test_exister_ne_suffit_pas_et_un_delai_de_quatre_vingt_dix_jours_seul_non_plus():
    rapport = controle("react-codeshift", "npm")
    assert rapport["age_days"] > MIN_AGE_DAYS
    assert rapport["decision"] == "review"
    assert rapport["reasons"] == ["few-releases"]


def test_un_paquet_que_npm_a_retire_et_remplace_par_une_version_vide_n_a_rien_a_installer():
    # crossenv porte aussi un 1.0.0 et un 1.0.1 : c'est la version servie qui décide.
    for nom in ("crossenv", "huggingface-cli"):
        rapport = controle(nom, "npm", ["cross-env"])
        assert (rapport["decision"], rapport["reasons"]) == ("missing", ["no-release-to-install"])


def test_la_premiere_version_est_lue_parmi_celles_qu_on_peut_encore_installer():
    document = npm("repris", "2026-12-01", 5, created="2015-01-01")
    document["time"]["0.0.1"] = "2015-01-01T10:00:00.000Z"  # dépubliée : dans time, plus dans versions
    rapport = controle("repris", "npm", fetch=sert(document))
    assert rapport["first_release"] == "2026-12-01"
    assert rapport["reasons"] == ["first-release-recent"]


def test_un_paquet_entierement_depublie_ou_retire_n_a_rien_a_installer():
    depublie = {"_id": "react-hook-forms", "name": "react-hook-forms",
                "time": {"created": "2020-08-17T07:31:42.664Z", "unpublished": {}}}
    for reg, document in [("npm", depublie),
                          ("pypi", pypi("pil", "2010-01-01", 0, status="archived")),
                          ("pypi", pypi("retire", "2015-01-01", 9, yanked=True)),
                          ("pypi", pypi("quarantaine", "2015-01-01", 0, status="quarantined"))]:
        rapport = controle("un-nom", reg, fetch=sert(document))
        assert (rapport["decision"], rapport["reasons"]) == ("missing", ["no-release-to-install"])


def test_un_paquet_deprecie_ou_archive_va_a_la_relecture():
    assert controle("request", "npm")["reasons"] == ["deprecated-or-archived"]
    for status, attendu in [("archived", ["deprecated-or-archived"]),
                            ("deprecated", ["deprecated-or-archived"]), ("active", [])]:
        document = pypi("ancien", "2015-01-01", 9, status=status)
        assert controle("ancien", "pypi", fetch=sert(document))["reasons"] == attendu


def test_un_nom_a_une_frappe_d_un_paquet_connu_est_signale_un_paquet_connu_ne_l_est_pas():
    loadsh = controle("loadsh", "npm", ["express", "lodash"])
    assert loadsh["near"] == "lodash"
    assert loadsh["reasons"] == ["deprecated-or-archived", "close-to-known-name"]
    assert controle("babel-core", "npm", ["@babel/core"])["near"] == "@babel/core"
    preact = controle("preact", "npm", ["react"])
    assert (preact["decision"], preact["near"]) == ("review", "react")
    assert controle("preact", "npm", ["react", "preact"])["decision"] == "no-objection"
    assert controle("preact", "npm", [])["decision"] == "no-objection"
    assert controle("Python.DotEnv", "pypi", ["python_dotenv"])["near"] is None


def test_une_frappe_d_ecart_ajout_oubli_remplacement_inversion_et_rien_de_plus():
    for a, b, attendu in [("lodash", "lodash", True), ("lodash", "loadsh", True), ("axios", "axois", True),
                          ("request", "requests", True), ("react", "preact", True), ("lodash", "lodesh", True),
                          ("aab", "ab", True), ("lodash", "ladosh", False), ("pyjwt", "jwt", False),
                          ("express", "exprs", False), ("", "", True)]:
        assert one_slip_apart(a, b) is attendu, (a, b)
        assert one_slip_apart(b, a) is attendu, (b, a)


def test_sous_cinq_lettres_la_proximite_ne_dit_rien():
    assert controle("nuxt", "npm", ["next"], sert(npm("nuxt", "2016-01-01", 9)))["near"] is None
    assert controle("axois", "npm", ["axios"], sert(npm("axois", "2016-01-01", 9)))["near"] == "axios"


def test_seul_le_nom_part_chez_le_registre_public():
    vues = []
    controle("@types/react", "npm", ["paquet-interne"], registre(vues))
    controle("Python.DotEnv", "pypi", ["paquet-interne"], registre(vues))
    assert vues == [
        ("https://registry.npmjs.org/@types%2Freact", "application/json"),
        ("https://pypi.org/simple/python-dotenv/", "application/vnd.pypi.simple.v1+json")]


def test_un_registre_muet_ou_illisible_n_approuve_jamais():
    def en_panne(url, accept):
        raise OSError("connection reset")

    for reg in ("npm", "pypi"):
        for lecture in (en_panne, sert({}), sert([]), sert("<html>"),
                        sert({"name": "x", "versions": {"1": {}}, "time": {}})):
            rapport = controle("express", reg, fetch=lecture)
            assert (rapport["decision"], rapport["reasons"]) == ("unchecked", ["registry-not-read"])


def test_le_client_par_defaut_lit_une_reponse_un_404_et_une_panne(monkeypatch):
    vues = []
    reponses = [json.dumps(npm("express", "2010-12-29", 290)).encode(), 404, 503]

    def urlopen(request, timeout):
        vues.append((request.full_url, request.get_header("Accept")))
        reponse = reponses.pop(0)
        if isinstance(reponse, int):
            raise HTTPError(request.full_url, reponse, "", {}, io.BytesIO())
        return io.BytesIO(reponse)

    monkeypatch.setattr(n0, "urlopen", urlopen)
    decisions = [check_package("express", "npm", [], today=JOUR)["decision"] for _ in range(3)]
    assert decisions == ["no-objection", "missing", "unchecked"]
    assert vues[0] == ("https://registry.npmjs.org/express", "application/json")


def test_production_entrees_banales_des_paquets_installes_tous_les_jours():
    for nom, reg in [("express", "npm"), ("@types/react", "npm"), ("requests", "pypi"),
                     ("bs4", "pypi"), ("python-dotenv", "pypi")]:
        assert controle(nom, reg, ["lodash", "numpy"])["decision"] == "no-objection", nom


PAS_UN_NOM = ["", " ", " express", "express\n", "react@18", "uvicorn[standard]", "requests==2.32", "--force",
              "~/x", "../x", "https://example.com/x.tgz", "a?b", "a/b",
              "e\N{COMBINING ACUTE ACCENT}xpress", "ex\N{ZERO WIDTH SPACE}press",
              "ехpress", "🐈", None, 4, {}, "a" * (MAX_NAME + 1), "a" * 1_000_000]


def test_production_ce_qui_n_est_pas_un_nom_seul_n_est_ni_nettoye_ni_demande():
    vues = []
    for nom in PAS_UN_NOM:
        for reg in ("npm", "pypi"):
            rapport = controle(nom, reg, fetch=registre(vues))
            assert (rapport["decision"], rapport["reasons"]) == ("unchecked", ["not-a-bare-package-name"])
    assert vues == []
    assert controle("a" * MAX_NAME, "npm")["decision"] == "missing"


def test_production_valeurs_aux_limites():
    for premiere, age, attendu in [("2026-12-23", -1, ["first-release-recent"]),
                                   ("2026-12-22", 0, ["first-release-recent"]),
                                   ("2026-09-24", 89, ["first-release-recent"]),
                                   ("2026-09-23", 90, []), ("2026-09-22", 91, [])]:
        rapport = controle("un-nom", "npm", fetch=sert(npm("un-nom", premiere, 9)))
        assert (rapport["age_days"], rapport["reasons"]) == (age, attendu)
    for n, attendu in [(MIN_RELEASES - 1, ["few-releases"]), (MIN_RELEASES, []), (MIN_RELEASES + 1, [])]:
        document = pypi("un-nom", "2015-01-01", n)
        assert controle("un-nom", "pypi", fetch=sert(document))["reasons"] == attendu


def test_production_un_document_enorme_et_une_longue_liste_de_noms_connus():
    connus = [f"paquet-{'a' * 150}-{i}" for i in range(20_000)]
    debut = time.perf_counter()
    rapport = controle(f"paquet-{'a' * 150}", "npm", connus, sert(npm("x", "2015-01-01", 50_000)))
    assert rapport["releases"] == 50_000
    assert time.perf_counter() - debut < 60


def test_production_un_appel_mal_ecrit_leve_un_nom_refuse_n_arrete_pas_les_suivants():
    with pytest.raises(ValueError):
        controle("express", "rubygems")
    with pytest.raises(ValueError):
        controle("express", "npm", "express")
    with pytest.raises(ValueError):
        check_package("express", "npm", [], today="hier", fetch=registre())
    lot = [controle(nom, "npm")["decision"]
           for nom in ["express", None, "inconnu-au-registre", "react-codeshift", "@types/react"]]
    assert lot == ["no-objection", "unchecked", "missing", "review", "no-objection"]


def test_les_deux_langages_rendent_la_meme_chose():
    connus = ["lodash", "@babel/core", "react", "pyjwt", "Python_Dotenv"]
    documents = [(nom, "npm", npm(nom, *f[:2], **f[2])) for nom, f in NPM.items()]
    documents += [(nom, "pypi", pypi(nom, *f[:2], **f[2])) for nom, f in PYPI.items()]
    documents += [("Python.DotEnv", "pypi", pypi("python-dotenv", "2014-09-08", 52))]
    documents += [("absent", "npm", None), ("casse", "npm", {}), ("casse", "pypi", [])]
    documents += [(nom, reg, None) for nom in PAS_UN_NOM for reg in ("npm", "pypi")]
    attendu = [list(controle(nom, reg, connus, sert(doc)).values()) for nom, reg, doc in documents]
    script = f"""
      import {{ checkPackage }} from {json.dumps((Path(__file__).parent / "n0.js").as_uri())};
      let texte = '';
      for await (const morceau of process.stdin) texte += morceau;
      const {{ connus, documents }} = JSON.parse(texte);
      const sortie = [];
      for (const [nom, reg, doc] of documents) sortie.push(Object.values(await checkPackage(
        nom, reg, connus, {{ today: '{JOUR}', fetchDocument: async () => doc }})));
      console.log(JSON.stringify(sortie));
    """
    sortie = subprocess.run(["node", "--input-type=module", "-e", script],
                            input=json.dumps({"connus": connus, "documents": documents}),
                            capture_output=True, text=True, timeout=120, check=True)
    assert json.loads(sortie.stdout) == attendu
