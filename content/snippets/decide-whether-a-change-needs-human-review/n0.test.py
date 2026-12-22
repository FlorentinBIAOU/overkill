import subprocess
import time

from n0 import decide

SKIP = ["docs/**", "*.md", "*.txt"]
FLAGS = ["--raw", "--numstat", "-z", "--no-renames", "--no-relative", "--ignore-submodules=none"]


def change(path, added=1, deleted=1, status="M", old="100644", new="100644"):
    """One file as git prints it: a raw record, and its line counts."""
    return (f":{old} {new} 1111111 2222222 {status}\0{path}\0", f"{added}\t{deleted}\t{path}\0")


def diff(*changes):
    return "".join(c[0] for c in changes) + "".join(c[1] for c in changes)


def why(path, skip=SKIP, **kw):
    report = decide(diff(change(path, **kw)), skip)
    return report["reasons"][0]["reason"] if report["reasons"] else report["decision"]


def test_cas_nominal():
    assert decide(diff(change("docs/guide.md", 12, 3), change("README.md")), SKIP) == {
        "decision": "can-skip", "files": 2, "lines": 17, "reasons": []}
    assert decide(diff(change("src/auth.py")), SKIP) == {
        "decision": "review", "files": 1, "lines": 2,
        "reasons": [{"path": "src/auth.py", "reason": "not-a-text-document"}]}


def test_comparaison_une_ligne_grave_contre_une_regle_de_taille():
    """La règle « petit, donc sans relecture » laisse passer ce que celle-ci retient."""
    grave = decide(diff(change("src/auth.py")), SKIP)
    harmless = decide(diff(change("docs/guide.md")), SKIP)

    def size_rule(report):
        return "can-skip" if report["lines"] <= 10 and report["files"] <= 3 else "review"

    assert size_rule(grave) == "can-skip"
    assert grave["decision"] == "review"
    # Taille et nombre de fichiers sont identiques : rien à apprendre pour un modèle là-dessus.
    assert (grave["files"], grave["lines"]) == (harmless["files"], harmless["lines"]) == (1, 2)


def test_un_test_touche_ne_dispense_de_rien():
    report = decide(diff(change("src/auth.py"), change("tests/test_auth.py", 30, 0, "A", "000000")), SKIP)
    assert report["decision"] == "review" and len(report["reasons"]) == 2
    assert why("tests/test_auth.py", status="D", new="000000") == "not-a-text-document"


def test_point_de_rupture_une_commande_remplacee_dans_le_readme_passe():
    """Seuls le nom, le type et la taille sont lus. Témoin : la même ligne dans un script."""
    assert decide(diff(change("README.md")), SKIP)["decision"] == "can-skip"
    assert why("install.sh") == "not-a-text-document"


def test_noms_gardes_quels_que_soient_les_motifs():
    for path in (".github/workflows/notes.md", "CLAUDE.md", "docs/AGENTS.md", "requirements.txt",
                 "requirements/prod.txt", "dev-requirements.txt", "CMakeLists.txt", "LICENSE.md",
                 "public/robots.txt", ".claude/skills/a/SKILL.md", "constraints.txt", "llms.txt", "runtime.txt", "app/packages.txt",
                 ".windsurf/rules/a.md", ".clinerules/a.md", ".kiro/steering/a.md", ".junie/guidelines.md",
                 ".cursor/rules/a.md", "AGENTS.override.md", "prompts/system.md", "docs/.notes/a.md"):
        assert why(path, ["**"]) == "guarded-name", path


def test_docs_ne_suffit_pas_pour_du_code_ou_une_image():
    for path in ("docs/conf.py", "docs/page.mdx", "docs/index.html", "docs/logo.svg", "docs/a.png", "docs/Makefile"):
        assert why(path, ["docs/**"]) == "not-a-text-document", path


def test_motifs():
    assert why("notes/a.md", ["docs/**"]) == "not-in-the-skip-list"
    assert why("a/b/c.md", ["*.md"]) == "can-skip"
    assert why("docs/a/b.md", ["docs/*"]) == "not-in-the-skip-list"
    assert why("docs/a/b.md", ["docs/**/*.md"]) == "can-skip"
    assert why("docs/b.md", ["docs/**/*.md"]) == "can-skip"
    assert why("src/docs/b.md", ["/docs/**"]) == "not-in-the-skip-list"
    assert why("docs/a.md", []) == "not-in-the-skip-list"
    assert why("docsXa.md", ["docs?a.md"]) == "can-skip"


def test_une_exclusion_renvoie_tout_en_relecture():
    """« Exclusions are not supported » : la modification entière part en relecture, jamais en silence."""
    refused = [{"path": None, "reason": "exclusion-not-supported"}]
    for skip, path in ((["*.txt", "!notes.txt"], "notes.txt"), (["*.md", "!SECURITY.md"], "SECURITY.md"),
                       (["docs/**", "!docs/legal/**"], "docs/legal/cgv.md"), (["docs/**", "!docs/legal/"], "docs/legal/cgv.md"),
                       (["!docs/legal/**", "docs/**"], "docs/guide.md"), (["*.md", " !SECURITY.md\r"], "SECURITY.md"),
                       (["*.md", "\N{ZERO WIDTH NO-BREAK SPACE}!SECURITY.md"], "SECURITY.md"), (["*.md", "^SECURITY.md"], "SECURITY.md"),
                       (["*.md", "-SECURITY.md"], "SECURITY.md"), (["*.md", ":!SECURITY.md"], "SECURITY.md"),
                       (["*.md", ":(top,exclude)SECURITY.md"], "SECURITY.md")):
        report = decide(diff(change(path)), skip)
        assert (report["decision"], report["reasons"]) == ("review", refused), skip
    assert why("runtime.txt", ["*.txt", "!runtime.txt"]) == "exclusion-not-supported"
    assert why("SECURITY.md", ["*.md"]) == "can-skip"  # the same file, without the exclusion
    assert why("docs/legal/cgv.md", ["docs/*", "docs/guides/**"]) == "not-in-the-skip-list"  # narrower patterns


def test_un_motif_non_gere_ne_dispense_de_rien():
    for pattern in ("docs/", "./docs/**", "*.{md,txt}", "docs/[ab].md", "docs/!(b).md", "docs/**\r", "# docs/**", ""):
        assert why("docs/a.md", [pattern]) == "not-in-the-skip-list", pattern


def test_un_seul_motif_donne_en_texte():
    assert why("docs/a.md", "docs/**") == "can-skip"
    assert why("notes/a.md", "docs/**") == "not-in-the-skip-list"


def test_types_de_fichier_et_etats():
    assert why("docs/l.md", status="A", old="000000", new="120000") == "not-a-plain-file"
    assert why("docs/r.md", new="100755") == "not-a-plain-file"
    assert why("docs/m.md", old="160000", new="160000") == "not-a-plain-file"
    assert why("docs/a.md", status="T", new="120000") == "unexpected-status"
    assert why("docs/a.md", status="U", old="000000", new="000000") == "unexpected-status"
    assert why("docs/a.md", added="-", deleted="-") == "lines-not-counted"
    assert why("docs/a.md", status="D", new="000000") == "can-skip"


def test_limite_de_lignes():
    assert decide(diff(change("docs/a.md", 200, 0)), SKIP)["decision"] == "can-skip"
    assert decide(diff(change("docs/a.md", 200, 1)), SKIP)["reasons"] == [
        {"path": None, "reason": "over-the-line-limit"}]
    assert decide(diff(change("docs/a.md", 1, 0)), SKIP, max_lines=0)["decision"] == "review"


def test_production_vide_et_illisible():
    assert decide("", SKIP) == {"decision": "nothing-checked", "files": 0, "lines": 0, "reasons": []}
    whole = diff(change("docs/a.md"))
    unreadable = {"decision": "review", "files": 0, "lines": 0,
                  "reasons": [{"path": None, "reason": "input-not-understood"}]}
    for text in ("diff --git a/x b/x\n", whole[:-1], change("docs/a.md")[0], change("docs/a.md")[1],
                 "\N{ZERO WIDTH NO-BREAK SPACE}" + whole, "fatal: bad revision\n",
                 ":100644 100644 1 2 R090\0a.py\0a.md\x001\t1\ta.md\0"):
        assert decide(text, SKIP) == unreadable, repr(text)


def test_production_encodages():
    assert why("docs/é x.md") == "can-skip"
    assert why("docs/e\N{COMBINING ACUTE ACCENT}.md", ["docs/é.md"]) == "can-skip"
    assert why("docs/a.md\N{ZERO WIDTH SPACE}") == "not-a-text-document"
    assert why("docs/a.md\n") == "not-a-text-document"
    assert why("docs/A.MD", ["docs/**"]) == "can-skip"
    assert why("Docs/a.md", ["docs/**"]) == "not-in-the-skip-list"
    assert decide(diff(change("docs/é.md")).encode("utf-8"), SKIP)["decision"] == "can-skip"
    latin1 = diff(change("docs/café.md")).encode("latin-1")
    assert decide(latin1, SKIP)["decision"] == "can-skip"


def test_production_enorme_et_hostile():
    big = diff(*[change(f"src/f{i}.py") for i in range(20000)])
    start = time.perf_counter()
    assert len(decide(big, SKIP)["reasons"]) == 20001
    assert why("a/" * 5000 + "x.py", ["docs/**/a/**/*.md"]) == "not-a-text-document"
    assert why("docs/" + "a/" * 2000 + "x.txt", ["docs/**/a/**/*.md"]) == "not-in-the-skip-list"
    assert time.perf_counter() - start < 30


def test_vraie_sortie_de_git(tmp_path):
    def git(*args):
        return subprocess.run(["git", "-C", str(tmp_path), "-c", "user.name=t", "-c", "user.email=t@example.invalid",
                               "-c", "commit.gpgsign=false", *args], check=True, capture_output=True).stdout

    def put(path, text):
        (tmp_path / path).parent.mkdir(exist_ok=True)
        (tmp_path / path).write_text(text, encoding="utf-8")

    def commit():
        git("add", "-A")
        git("commit", "-qm", "x")

    git("init", "-q")
    put("src/auth.py", "if user.is_admin:\n    grant()\n")
    put("docs/é x.md", "one\n")
    commit()
    put("docs/é x.md", "two\n")
    commit()
    assert decide(git("diff", *FLAGS, "HEAD~1...HEAD"), SKIP)["decision"] == "can-skip"
    git("mv", "src/auth.py", "docs/auth.md")  # moving code into docs still shows the code leaving
    commit()
    assert decide(git("diff", *FLAGS, "HEAD~1...HEAD"), SKIP)["reasons"] == [
        {"path": "src/auth.py", "reason": "not-a-text-document"}]
