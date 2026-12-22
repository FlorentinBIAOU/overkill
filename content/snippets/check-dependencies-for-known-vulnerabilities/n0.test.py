import io
import json
import subprocess
import time
import urllib.request
from pathlib import Path

from n0 import BATCH, MAX_PAGES, check_dependencies

# Identifiants rendus par OSV.dev le 22 décembre 2026, trois au plus par version.
OSV = {
    ("PyPI", "pillow", "9.0.0"): ["GHSA-22hg-r758-rrw9", "GHSA-254f-3936-288h", "GHSA-27h8-gf7j-v5hc"],
    ("PyPI", "Django", "4.2.9"): ["GHSA-2mcm-79hx-8fxw", "GHSA-33mw-q7rj-mjwj"],
    ("PyPI", "urllib3", "1.26.4"): ["GHSA-2xpw-w6gg-jr37"],
    ("npm", "express", "4.17.1"): ["GHSA-qw6h-vgh9-j6wx", "GHSA-rv95-896h-c2vc"],
    ("npm", "@babel/traverse", "7.23.0"): ["GHSA-67hx-6x53-jw92"],
}


def osv(queries):
    """Double d'OSV.dev : ce qu'il ne connaît pas revient vide, comme le vrai."""
    answers = []
    for q in queries:
        ids = OSV.get((q["package"]["ecosystem"], q["package"]["name"], q["version"]))
        answers.append({"vulns": [{"id": i} for i in ids]} if ids else {})
    return {"results": answers}


def down(queries):
    raise TimeoutError("OSV ne répond pas")


def check(text, fetch=osv):
    return check_dependencies(text, fetch)


def reasons(report):
    return [(s["entry"], s["reason"]) for s in report["skipped"]]


LOCK = json.dumps({"lockfileVersion": 3, "packages": {
    "": {"name": "app"},
    "node_modules/express": {"version": "4.17.1", "resolved": "https://registry.npmjs.org/express/-/express-4.17.1.tgz"},
    "node_modules/express/node_modules/@babel/traverse": {"version": "7.23.0"},
    "node_modules/ma-lib": {"version": "1.0.0", "resolved": "git+ssh://git@github.com/x/y.git#abc"},
    "node_modules/atelier": {"resolved": "packages/atelier", "link": True},
}})


def test_cas_nominal_requirements():
    assert check("Django==4.2.9\nasgiref==3.8.1\n") == {
        "decision": "affected", "checked": 2, "skipped": [],
        "affected": [{"name": "Django", "version": "4.2.9",
                      "ids": ["GHSA-2mcm-79hx-8fxw", "GHSA-33mw-q7rj-mjwj"]}]}
    assert check("asgiref==3.8.1\n")["decision"] == "none-reported"


def test_cas_nominal_package_lock():
    report = check(LOCK)
    assert [(a["name"], a["version"]) for a in report["affected"]] == [
        ("express", "4.17.1"), ("@babel/traverse", "7.23.0")]
    assert report["checked"] == 2
    assert reasons(report) == [("node_modules/ma-lib", "address-not-recognised"),
                               ("node_modules/atelier", "local-folder")]


REGISTRY = [
    ("lodash", "4.17.20", None, "https://registry.npmjs.org/lodash/-/lodash-4.17.20.tgz"),
    ("lodash", "4.17.20", None, "https://registry.yarnpkg.com/lodash/-/lodash-4.17.20.tgz#b44a9b6297bcb698f1c51a3545a2b3b368d59c52"),
    ("@babel/traverse", "7.23.0", None, "https://registry.npmjs.org/@babel/traverse/-/traverse-7.23.0.tgz"),
    ("@babel/traverse", "7.23.0", None, "https://registry.npmjs.org/@babel%2ftraverse/-/traverse-7.23.0.tgz"),
    ("@babel/traverse", "7.23.0", None, "https://depot.example/artifactory/api/npm/npm/@babel/traverse/-/@babel/traverse-7.23.0.tgz"),
    ("lodash", "4.17.20", None, "http://localhost:4873/lodash/-/lodash-4.17.20.tgz?a=1"),
    ("ancien-lodash", "4.17.20", "lodash", "https://registry.npmjs.org/lodash/-/lodash-4.17.20.tgz"),
    ("lodash", "4.17.20", None, None),
]
OTHER = [
    ("ma-lib", "1.0.0", "https://gitlab.com/groupe/ma-lib/-/archive/v1.0.0/ma-lib-v1.0.0.tar.gz"),
    ("lodash", "4.17.20", "https://npm.pkg.github.com/download/lodash/4.17.20/abc"),
    ("ma-lib", "1.0.0", "https://codeload.github.com/groupe/ma-lib/tar.gz/abc"),
    ("ma-lib", "1.0.0", "git+https://gitlab.com/x/ma-lib/-/ma-lib-1.0.0.tgz"),
    ("ma-lib", "1.0.0", "file:../ma-lib/-/ma-lib-1.0.0.tgz"),
    ("ma-lib", "1.0.0", "https://exemple.test/a.tgz?x=/ma-lib/-/ma-lib-1.0.0.tgz"),
    ("ma-lib", "1.0.0", "https://registry.npmjs.org/ma-lib/-/ma-lib-2.0.0.tgz"),
    ("utils", "1.0.0", "https://registry.npmjs.org/@autre/utils/-/utils-1.0.0.tgz"),
]


def test_ordinaire_une_archive_de_registre_est_verifiee():
    """La forme nom/-/nom-version.tgz, quel que soit l'hôte ; sans adresse, le nom suffit."""
    for folder, version, name, address in REGISTRY:
        entry = {"version": version, "name": name, "resolved": address}
        sent = []
        report = check(json.dumps({"packages": {f"node_modules/{folder}": entry}}), lambda q: sent.extend(q) or osv(q))
        assert (report["checked"], report["skipped"]) == (1, []), address
        assert (sent[0]["package"]["name"], sent[0]["version"]) == (name or folder, version)


def test_une_autre_adresse_n_est_jamais_dite_verifiee():
    """Archive de GitLab, qui contient aussi « /-/ », GitHub Packages, git, fichier local."""
    for folder, version, address in OTHER:
        report = check(json.dumps({"packages": {f"node_modules/{folder}": {"version": version, "resolved": address}}}))
        assert report == {"decision": "incomplete", "checked": 0, "affected": [], "skipped": [
            {"entry": f"node_modules/{folder}", "reason": "address-not-recognised"}]}


def test_le_numero_est_celui_de_la_ligne_du_fichier():
    text = ("\nurllib3==1.26.4 \\\n    --hash=sha256:aaaa \\\n    --hash=sha256:bbbb\n    # via requests\n"
            "flask>=2\nrequests>=2 \\\n    --hash=sha256:cccc\ndjango===4.2.9\n")
    for source in (text, text.replace("\n", "\r\n"), chr(0xFEFF) + text):
        report = check(source)
        assert report["checked"] == 1
        assert reasons(report) == [(f"line {n}", "not-an-exact-pin") for n in (6, 7, 9)]


def test_un_commentaire_fini_par_une_barre_n_avale_pas_la_ligne_suivante():
    report = check("# chemin C:\\outils\\\npillow==9.0.0\n")
    assert (report["decision"], report["checked"]) == ("affected", 1)


def test_point_de_rupture_un_fork_publie_sous_un_autre_nom_revient_vide():
    """« pillow-simd » 9.0.0.post1 : aucun avis, et rien ne signale qu'on n'a rien su."""
    assert check("pillow-simd==9.0.0.post1") == {
        "decision": "none-reported", "checked": 1, "affected": [], "skipped": []}


def test_point_de_rupture_temoin_pillow_a_la_meme_version_est_signale():
    assert check("pillow==9.0.0")["decision"] == "affected"


def test_un_nom_inconnu_d_osv_revient_vide_aussi():
    assert check("acme-billing-interne==2.0.0")["decision"] == "none-reported"


def test_le_code_ne_compare_aucune_version_il_les_envoie_telles_qu_ecrites():
    """4.2.9 précède 4.2.28, un tri de texte dit l'inverse."""
    assert "4.2.9" > "4.2.28"
    sent = []
    check("django==4.2.9\ndjango==4.2.28", lambda q: sent.extend(q) or osv(q))
    assert [q["version"] for q in sent] == ["4.2.9", "4.2.28"]


def test_une_ligne_sans_version_exacte_n_est_pas_dite_saine():
    report = check("-r base.txt\nrequests>=2.0\nflask\ndjango==4.2.*\n"
                   "git+https://jeton:secret@exemple.test/x.git\n")
    assert report["decision"] == "incomplete"
    assert report["checked"] == 0
    assert reasons(report) == [(f"line {n}", "not-an-exact-pin") for n in range(1, 6)]
    assert "secret" not in json.dumps(report)


def test_formes_ordinaires_de_requirements():
    sent = []
    text = ("# web\r\nuvicorn[standard]==0.30.0  # serveur\r\n\r\npywin32==306 ; sys_platform == 'win32'\r\n"
            "urllib3==1.26.4 \\\r\n    --hash=sha256:aaaa \\\r\n    --hash=sha256:bbbb\r\n"
            "torch [cpu] == 2.1.0+cpu\r\n")
    report = check(text, lambda q: sent.extend(q) or osv(q))
    assert [(q["package"]["name"], q["version"]) for q in sent] == [
        ("uvicorn", "0.30.0"), ("pywin32", "306"), ("urllib3", "1.26.4"), ("torch", "2.1.0+cpu")]
    assert report["skipped"] == []


def test_une_version_illisible_n_est_pas_envoyee():
    report = check("requests==abc")
    assert report["decision"] == "incomplete"
    assert reasons(report) == [("requests abc", "version-not-readable")]
    lock = json.dumps({"packages": {"node_modules/a": {}}})
    assert reasons(check(lock)) == [("a", "version-not-readable")]


def test_un_service_muet_n_est_jamais_un_resultat_propre():
    wrong = [down, lambda q: {}, lambda q: {"results": []}, lambda q: {"results": [None]},
             lambda q: {"code": 3, "message": "invalid query"}]
    for fetch in wrong:
        report = check("django==4.2.9", fetch)
        assert (report["decision"], report["checked"]) == ("incomplete", 0)
        assert reasons(report) == [("django 4.2.9", "service-not-read")]


def test_une_panne_au_second_lot_garde_ce_qui_a_ete_trouve():
    calls = []

    def fetch(queries):
        calls.append(len(queries))
        return osv(queries) if len(calls) == 1 else down(queries)

    text = "pillow==9.0.0\n" + "".join(f"p{i}==1.0\n" for i in range(BATCH))
    report = check(text, fetch)
    assert calls == [BATCH, 1]
    assert (report["decision"], report["checked"]) == ("affected", BATCH)
    assert reasons(report) == [(f"p{BATCH - 1} 1.0", "service-not-read")]


def test_les_pages_suivantes_sont_demandees():
    def fetch(queries):
        if "page_token" not in queries[0]:
            return {"results": [{"next_page_token": "suite"}]}
        assert queries[0]["page_token"] == "suite"
        return {"results": [{"vulns": [{"id": "GHSA-aaaa"}]}]}

    report = check("django==4.2.9", fetch)
    assert report["affected"][0]["ids"] == ["GHSA-aaaa"]
    assert report["checked"] == 1


def test_des_pages_sans_fin_sont_dites_incompletes():
    calls = []

    def fetch(queries):
        calls.append(1)
        return {"results": [{"next_page_token": "encore"}]}

    report = check("django==4.2.9", fetch)
    assert len(calls) == MAX_PAGES
    assert report["decision"] == "incomplete"
    assert reasons(report) == [("django 4.2.9", "answer-incomplete")]


def test_un_fichier_qui_n_est_pas_un_verrou_est_refuse():
    for text in ['{"name":"app","dependencies":{"lodash":"^4.17.20"}}', '{"lockfileVersion":1,"dependencies":{}}',
                 "{pas du json", '{"packages": 3}', "{" + '"a":{' * 100000]:
        report = check(text)
        assert report["decision"] == "incomplete"
        assert reasons(report) == [("file", "file-not-read")]


def test_production_vide():
    for text in ["", "  \n\n", "# rien\n", '{"packages": {"": {}}}']:
        report = check(text)
        assert report["decision"] == "incomplete"
        assert reasons(report) == [("file", "no-package-read")]


def test_production_encodage_inattendu():
    assert check(chr(0xFEFF) + "pillow==9.0.0")["decision"] == "affected"
    utf16 = "pillow==9.0.0\r\n".encode("utf-16").decode("latin-1")
    assert check(utf16)["decision"] == "incomplete"
    assert check("pillow==9.0.0" + chr(0x200B))["decision"] == "incomplete"
    assert check("bibliothèque==1.0 🚀")["decision"] == "incomplete"


def test_production_gros_fichier_et_lignes_hostiles():
    start = time.perf_counter()
    assert check("".join(f"p{i}==1.0\n" for i in range(20000)))["checked"] == 20000
    for line in ["a" + " " * 50000 + "x", "a==1" + " " * 50000 + "x", "a==" + "1." * 20000 + "!x",
                 "a==1" + "rc" * 20000 + "!", "a[" * 20000, "a==1" + " --hash=x" * 5000 + " y"]:
        assert check(line)["decision"] == "incomplete"
    assert time.perf_counter() - start < 20


def test_le_client_par_defaut_envoie_noms_et_versions_et_rien_d_autre(monkeypatch):
    seen = []

    def fake(request, timeout):
        seen.append((request.full_url, request.get_method(), json.loads(request.data)))
        return io.BytesIO(b'{"results": [{}]}')

    monkeypatch.setattr(urllib.request, "urlopen", fake)
    assert check_dependencies("django==4.2.9  # client Durand")["decision"] == "none-reported"
    assert seen == [("https://api.osv.dev/v1/querybatch", "POST", {"queries": [
        {"package": {"ecosystem": "PyPI", "name": "django"}, "version": "4.2.9"}]})]


def test_parite_avec_le_javascript():
    cases = ["# a \\\n\nurllib3==1.26.4 \\\r\n --hash=x\nflask>=2", *[json.dumps({"packages": {
        f"node_modules/{f}": {"version": v, "resolved": a}}}) for f, v, a in OTHER],
             "Django==4.2.9\nrequests>=2\npillow-simd==9.0.0.post1", LOCK, "", '{"a":1}', "requests==abc",
             chr(0xFEFF) + "pillow==9.0.0\r\n", "express==4.17.1 ; x\n-e .\n"]
    script = """
import { checkDependencies } from './n0.js';
const osv = new Map(TABLE);
const fetchBatch = async (queries) => ({ results: queries.map((q) => ({
  vulns: (osv.get([q.package.ecosystem, q.package.name, q.version].join(' ')) ?? []).map((id) => ({ id })) })) });
const out = [];
for (const text of CASES) out.push(await checkDependencies(text, fetchBatch));
console.log(JSON.stringify(out));
""".replace("TABLE", json.dumps([[" ".join(k), v] for k, v in OSV.items()])).replace("CASES", json.dumps(cases))
    done = subprocess.run(["node", "--input-type=module", "-e", script], cwd=Path(__file__).parent,
                          capture_output=True, text=True, check=True)
    assert json.loads(done.stdout) == [check(text) for text in cases]
