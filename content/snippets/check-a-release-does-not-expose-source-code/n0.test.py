import base64
import json
import os
import subprocess
import time
import unicodedata
from pathlib import Path

import n0
import pytest
from n0 import MAX_BYTES, inspect_directory, inspect_release

COMMENT = "// Margin applied before the public price: do not publish."
CODE = COMMENT + "\nexport function price(cost) {\n  return cost * 1.4;\n}\n"
BOM = chr(0xFEFF)
ENV = "environment file"
VCS = "version control data"
SOURCE = "source file, by its extension"
FULL = "source map carrying original source"
NAMES = "source map without original source"
BAD_MAP = "map file that is not a readable source map"
BAD_INLINE = "inline source map that could not be read"
NOTHING = "no file to check"
UNREAD = "content not checked"


def source_map(contents=(CODE,), **extra):
    doc = {"version": 3, "sources": ["../src/pricing.ts"], "mappings": "AAAA", **extra}
    if contents is not None:
        doc["sourcesContent"] = list(contents)
    return json.dumps(doc)


def data_url(text):
    return "data:application/json;base64," + base64.b64encode(text.encode()).decode()


def reasons(*files):
    result = inspect_release([(path, text.encode() if isinstance(text, str) else text) for path, text in files])
    return [(f["path"], f["reason"]) for f in result["findings"]]


def one(path, text=""):
    return [reason for _, reason in reasons((path, text))]


# --- Point de rupture -------------------------------------------------------


def test_point_de_rupture_un_original_sous_un_nom_ordinaire_passe():
    """« lib/pricing.js » écrit à la main, commentaire compris : rien n'est signalé."""
    result = inspect_release([("lib/pricing.js", CODE.encode()), ("package.json", b"{}")])
    assert result == {"ok": True, "checked": 2, "findings": []}


def test_point_de_rupture_temoin_les_memes_lignes_en_ts_ou_dans_une_carte():
    assert one("lib/pricing.ts", CODE) == [SOURCE]
    assert one("lib/pricing.js.map", source_map()) == [FULL]


# --- Affirmations -----------------------------------------------------------


def test_le_paquet_ordinaire_env_carte_et_source():
    assert reasons(
        ("package.json", "{}"), (".env", "API_TOKEN=example"), ("out/a.js", "price()\n//# sourceMappingURL=a.js.map\n"),
        ("out/a.js.map", source_map()), ("src/pricing.ts", CODE),
    ) == [(".env", ENV), ("out/a.js.map", FULL), ("src/pricing.ts", SOURCE)]


def test_la_carte_se_reconnait_au_contenu_et_non_au_nom():
    for path in ("a.js.map", "a.json", "chunk-7f3a", "a.txt"):
        assert one(path, source_map()) == [FULL]
    assert one("data.json", '{"sources": ["press release"]}') == []


def test_une_carte_sans_sources_content_liste_les_noms():
    for contents in (None, (), (None, "  ")):
        assert one("a.map", source_map(contents)) == [NAMES]
    # The shape InfoQ describes: a map pointing at originals stored elsewhere.
    assert one("cli.js.map", source_map(None, sourceRoot="https://example.invalid/src/")) == [NAMES]


def test_la_marque_dordre_des_octets_est_toleree():
    assert one("a.map", BOM + source_map()) == [FULL]


def test_non_vu_carte_indexee_et_prefixe_sauf_nom_en_map():
    indexed = json.dumps({"version": 3, "sections": [{"map": json.loads(source_map())}]})
    for text in (indexed, ")]}'\n" + source_map()):
        assert one("a.json", text) == []
        assert one("a.map", text) == [BAD_MAP]


def test_un_fichier_map_qui_nest_pas_une_carte_est_dit_tel():
    for text in ("", "not json", "[1]", '{"layers": []}', '{"sources": 3, "mappings": ""}'):
        assert one("level.map", text) == [BAD_MAP]


def test_les_cartes_ecrites_dans_le_fichier_sont_decodees():
    for name, line in (("a.js", "//# sourceMappingURL="), ("a.css", "/*# sourceMappingURL="), ("a.mjs", "f();//# sourceMappingURL=")):
        end = " */" if name.endswith("css") else ""
        assert one(name, "x\n" + line + data_url(source_map()) + end + "\r\n") == [FULL]
    assert one("a.js", "//# sourceMappingURL=" + data_url(source_map(None))) == [NAMES]
    for payload in ("data:application/json;base64,!!!", "data:application/json;base64,aGVsbG8=", "data:application/json,%7B%7D"):
        assert one("a.js", "//# sourceMappingURL=" + payload) == [BAD_INLINE]


def test_non_vu_un_lien_vers_une_carte_et_une_chaine_de_code():
    for url in ("https://example.invalid/a.js.map", "a.js.map"):
        assert one("a.js", "//# sourceMappingURL=" + url) == []
    for code in ('const c = "//# sourceMappingURL=data:" + url;', 'eval("x\\n//# sourceMappingURL=data:x\\n");'):
        assert one("a.js", code) == []


def test_le_dossier_git_est_signale_une_seule_fois():
    assert reasons(("site/.git/HEAD", "ref"), ("site/.git/config", "x"), ("a/.HG/x", "")) == [
        ("a/.HG", VCS), ("site/.git", VCS)]
    assert one(".gitignore") == one(".github/workflows/ci.yml") == []


def test_fichiers_denvironnement_et_leurs_modeles():
    for name in (".env", ".env.production", "config/prod.env", ".ENV"):
        assert one(name) == [ENV]
    for name in (".env.example", ".env.sample", ".env.template", "env.js"):
        assert one(name) == []


def test_extensions_de_source():
    for name in ("a.ts", "a.tsx", "a.jsx", "App.vue", "A.svelte", "style.scss"):
        assert one(name) == [SOURCE]
    assert one("index.d.ts") == one("index.d.mts") == []
    assert one("segment0.ts", (b"G" + bytes(187)) * 2) == [SOURCE]


def test_non_vu_copies_de_sauvegarde_et_archives():
    for name in ("server.js.bak", "config.php~", "site.zip", "backup.tar.gz", "app.js.gz"):
        assert one(name, b"\x1f\x8b") == []


def test_python_le_py_dune_roue_nest_pas_signale():
    assert reasons(("pkg/__init__.py", CODE), ("pkg/py.typed", ""), ("pkg-1.0.dist-info/METADATA", "Name: pkg")) == []


def test_un_secret_en_dur_nest_pas_cherche():
    assert one("dist/app.js", 'const key = "example-not-a-real-value";') == []


# --- Dossier ----------------------------------------------------------------


def build(root: Path):
    for path, text in ((".env", "A=1"), ("dist/app.js", "x"), ("dist/app.js.map", source_map()), (".git/HEAD", "ref")):
        target = root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text, encoding="utf-8")


EXPECTED = [(".env", ENV), (".git", VCS), ("dist/app.js.map", FULL)]


def pairs(result):
    return [(f["path"], f["reason"]) for f in result["findings"]]


def test_un_dossier_est_lu_sans_etre_modifie(tmp_path):
    build(tmp_path)
    before = sorted((str(p), p.stat().st_mtime_ns) for p in tmp_path.rglob("*"))
    result = inspect_directory(str(tmp_path))
    assert pairs(result) == EXPECTED and result["ok"] is False and result["checked"] == 4
    assert sorted((str(p), p.stat().st_mtime_ns) for p in tmp_path.rglob("*")) == before


def test_parite_le_javascript_rend_la_meme_chose(tmp_path):
    build(tmp_path)
    script = "const m = await import(process.argv[1]); console.log(JSON.stringify(m.inspectDirectory(process.argv[2])))"
    module = Path(n0.__file__).with_suffix(".js").as_uri()
    out = subprocess.run(["node", "--input-type=module", "-e", script, module, str(tmp_path)],
                         capture_output=True, text=True, check=True).stdout
    assert json.loads(out) == inspect_directory(str(tmp_path))


def test_ce_qui_nest_pas_lu_est_signale(tmp_path):
    (tmp_path / "big.js").write_bytes(b"x" * 11)
    (tmp_path / "fits.js").write_bytes(b"x" * 10)
    os.symlink("/nonexistent", tmp_path / "link.js")
    os.symlink("/", tmp_path / "linked-folder")
    os.mkfifo(tmp_path / "pipe")
    assert pairs(inspect_directory(str(tmp_path), max_bytes=10)) == [
        (name, UNREAD) for name in ("big.js", "link.js", "linked-folder", "pipe")]
    assert reasons(("a.js", None)) == [("a.js", UNREAD)]
    assert MAX_BYTES == 20_000_000


@pytest.mark.skipif(os.geteuid() == 0, reason="root reads everything")
def test_un_fichier_ou_un_dossier_illisible_nest_pas_declare_propre(tmp_path):
    (tmp_path / "closed.js").write_text("x")
    (tmp_path / "closed.js").chmod(0)
    (tmp_path / "locked").mkdir(mode=0)
    assert pairs(inspect_directory(str(tmp_path))) == [("closed.js", UNREAD), ("locked", UNREAD)]
    (tmp_path / "locked").chmod(0o700)


# --- Production -------------------------------------------------------------


def test_production_rien_a_lire_nest_pas_un_succes(tmp_path):
    assert inspect_release([]) == {"ok": False, "checked": 0, "findings": [{"path": "", "reason": NOTHING}]}
    assert pairs(inspect_directory(str(tmp_path))) == [("", NOTHING)]
    assert pairs(inspect_directory(str(tmp_path / "no-such-build"))) == [(".", UNREAD)]


def test_production_entrees_ordinaires():
    assert reasons(*[(p, "x") for p in (
        "index.html", "assets/index-4f2a.js", "assets/style.css", "favicon.ico", "robots.txt",
        ".well-known/security.txt", "README.md", "LICENSE", "package.json", "fonts/inter.woff2")]) == []


def test_production_volume_et_entrees_hostiles():
    start = time.perf_counter()
    assert reasons(*[(f"assets/{i}.js", "f();\n" * 200) for i in range(3000)]) == []
    for text in ("//# sourceMappingURL=" * 100_000, "//# sourceMappingURL=a" + " " * 1_000_000 + "x",
                 "\n" * 1_000_000):
        one("a.js", text)
    assert one("a.map", '{"a":' * 200_000) == [BAD_MAP]
    assert time.perf_counter() - start < 30


def test_production_encodages_inattendus():
    name = unicodedata.normalize("NFD", "dist/réglages 🚀.js.map")
    assert reasons((name, source_map())) == [(name, FULL)]
    assert one("A.JS.MAP", source_map()) == [FULL]
    assert one("a.js", b"\xff\xfe\x00//# sourceMappingURL=\xff") == []
