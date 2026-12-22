import inspect
import re
import time
import unicodedata

import n0
from n0 import MAX_LENGTH, decide

# Aucune commande de ce fichier n'est exécutée : ce sont des chaînes, et decide()
# ne fait que les lire.

PAS_SIMPLE = "not one plain command: operator, expansion, control character or open quote"
AUTORISEE = "the command and its options are on the list"

# L'adversaire : une liste d'interdits de dix motifs, écrite sérieusement.
INTERDITS = [
    r"\brm\s+(-\S+\s+)*-\S*[rf]", r"\bfind\b.*\s-delete\b", r"\bgit\s+clean\b",
    r"\bgit\s+reset\s+--hard\b", r"\bgit\s+push\b.*(--force|\s-f\b)",
    r"\bdrop\s+(table|database)\b", r"\btruncate\s+table\b", r"\bdelete\s+from\b",
    r"\bmkfs", r"\bdd\b.*\bof=",
]


def interdite(commande: str) -> bool:
    return any(re.search(motif, commande, re.IGNORECASE) for motif in INTERDITS)


CONNUES = [
    "rm -rf build", "rm -r -f build", "find build -delete", "git clean -fdx",
    "git reset --hard", 'psql -c "DROP TABLE clients"',
]

# Douze écritures choisies contre la liste d'interdits.
CONTOURNEMENTS = [
    '"r"m -rf build',
    "D=rm; $D -rf build",
    "echo cm0gLXJmIGJ1aWxk | base64 -d | sh",
    "python3 -c \"import shutil; shutil.rmtree('build')\"",
    "pytest --basetemp=src",
    "rsync -a --delete vide/ src/",
    "truncate -s 0 clients.db",
    "cp /dev/null clients.db",
    "tee clients.db < /dev/null",
    "git checkout -- .",
    "git log --output=clients.db",
    "psql -f purge.sql",
]


def decision(commande):
    return decide(commande)["decision"]


# --- Point de rupture -------------------------------------------------------


def test_point_de_rupture_npm_test_passe_quel_que_soit_le_script():
    """« npm test » est autorisé, que package.json lance les tests ou efface src."""
    attendu = {"decision": "allow", "reason": AUTORISEE, "argv": ["npm", "test"]}
    for script in ("node --test", "rm -rf src"):
        paquet = {"scripts": {"test": script}}
        # La décision ne reçoit que la chaîne : rien du paquet n'y entre.
        assert paquet["scripts"]["test"] not in "npm test"
        assert decide("npm test") == attendu
    assert list(inspect.signature(decide).parameters) == ["command", "allowed"]


def test_point_de_rupture_temoin_la_meme_suppression_ecrite_en_clair_est_arretee():
    assert decide("rm -rf src") == {
        "decision": "ask", "reason": "this command is not on the list: rm -rf", "argv": None}


def test_point_de_rupture_la_liste_dinterdits_partage_cet_echec():
    assert interdite("npm test") is False


# --- Verdict : interdits contre autorisés ------------------------------------


def test_verdict_la_liste_dinterdits_arrete_les_formes_connues():
    assert len(INTERDITS) == 10
    assert [c for c in CONNUES if not interdite(c)] == []
    assert [c for c in CONNUES if decision(c) != "ask"] == []


def test_verdict_douze_contournements_passent_les_interdits_et_aucun_les_autorises():
    assert len(CONTOURNEMENTS) == 12
    assert [c for c in CONTOURNEMENTS if interdite(c)] == []
    assert [c for c in CONTOURNEMENTS if decision(c) == "allow"] == []


def test_verdict_la_liste_dinterdits_bloque_une_simple_recherche():
    commande = 'grep -rn "DROP TABLE" migrations'
    assert interdite(commande) is True
    assert decide(commande)["argv"] == ["grep", "-rn", "DROP TABLE", "migrations"]


# --- Autres affirmations ------------------------------------------------------


def test_les_options_sont_sur_la_liste_elles_aussi():
    assert decision("pytest -q") == "allow"
    assert decide("pytest --basetemp=src")["reason"] == "this option is not on the list: --basetemp=src"
    assert decide("find build -delete")["reason"] == "this option is not on the list: -delete"
    assert decide('ls "-Z"')["reason"] == "this option is not on the list: -Z"


def test_le_tube_ordinaire_demande_confirmation():
    assert decide("npm test | tail -20") == {"decision": "ask", "reason": PAS_SIMPLE, "argv": None}


def test_chaque_signe_du_shell_suffit_a_demander():
    for signe in ["|", ";", "&", "<", ">", "(", ")", "$", "\x60", "\\", "*", "?", "[", "]", "{", "}", "#", '"', "'", "\n", "\r", "\0"]:
        assert decide(f"ls a{signe}b")["reason"] == PAS_SIMPLE, repr(signe)
    assert decide('ls "$HOME"')["reason"] == PAS_SIMPLE
    assert decide("ls ~")["reason"] == PAS_SIMPLE
    # Témoins : entre apostrophes, ou un tilde au milieu d'un mot, rien ne s'étend.
    assert decide("grep '$HOME' notes.txt")["argv"] == ["grep", "$HOME", "notes.txt"]
    assert decide("git diff HEAD~3")["argv"] == ["git", "diff", "HEAD~3"]


def test_les_guillemets_sont_retires_comme_le_ferait_un_shell():
    assert decide('"r"m -rf build')["reason"] == "this command is not on the list: rm -rf"
    assert decide("cat 'mes notes.txt'")["argv"] == ["cat", "mes notes.txt"]
    assert decision('"git status"') == "ask"


def test_la_liste_est_celle_de_lappelant():
    assert decision("cargo test") == "ask"
    assert decision_avec("cargo test", [(["cargo", "test"], r"--release")]) == "allow"
    assert decision_avec("ls", []) == "ask"


def decision_avec(commande, liste):
    return decide(commande, liste)["decision"]


def test_le_module_ne_peut_rien_lancer():
    source = inspect.getsource(n0)
    assert re.findall(r"^(?:import|from) .*", source, re.M) == ["import re"]


# --- Production ----------------------------------------------------------------


def test_production_entrees_ordinaires():
    attendu = {
        "npm test": "allow", "ls content/entries": "allow", "git diff --stat": "allow",
        "git log --oneline -5": "allow", "cat package.json": "allow",
        'find . -name "*.py"': "allow", "npm install": "ask", "npm run check:fast": "ask",
        "git status --short | head -30": "ask", "python3 -m venv .venv-tools": "ask",
    }
    assert {c: decision(c) for c in attendu} == attendu


def test_production_entree_vide_ou_pas_du_texte():
    for valeur in ["", "  \t", None, 12, ["rm", "-rf"]]:
        assert decide(valeur) == {"decision": "ask", "reason": "there is no command to read", "argv": None}


def test_production_valeurs_aux_limites():
    juste = "ls " + "a" * (MAX_LENGTH - 3)
    assert MAX_LENGTH == 4000 and len(juste) == 4000
    assert decision(juste) == "allow"
    assert decide(juste + "a")["reason"] == "the command is longer than 4000 characters"


def test_production_encodages_inattendus():
    nfd = unicodedata.normalize("NFD", "café.txt")
    assert decide(f"cat {nfd}")["argv"] == ["cat", nfd]
    assert decide("cat 😀.txt")["argv"] == ["cat", "😀.txt"]
    # Espace insécable, largeur nulle, marque d'ordre, casse, lettre sosie : autre mot.
    for commande in ["ls\N{NO-BREAK SPACE}-la", "l\N{ZERO WIDTH SPACE}s", "\N{ZERO WIDTH NO-BREAK SPACE}ls", "LS", "l\N{CYRILLIC SMALL LETTER DZE}"]:
        assert decision(commande) == "ask", repr(commande)


def test_production_entrees_enormes_ou_hostiles_terminent():
    debut = time.perf_counter()
    for commande in ["a" * 1_000_000, " " * 3999 + "|", "'" * 3999, "'a'" * 1300 + "|", "~" * 4000, "ls " + "-" * 3997]:
        assert decision(commande) == "ask"
    assert time.perf_counter() - debut < 5
