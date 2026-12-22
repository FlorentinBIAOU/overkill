import math
import os
import subprocess
import tempfile
import time
from collections import Counter
from pathlib import Path

import pytest

import n0
from n0 import scan, scan_history

# Every fake key is assembled here: none of them sits whole in the repository.
AWS = "AK" + "IA" + "Q7RM2XKDPL4TNV6B"
GITHUB = "gh" + "p_" + "a8Kd02LmQz7RtY4wBn6VcX1sHj3Fg5Pu9EoI"
GITHUB_FINE = "github" + "_pat_" + "a8Kd02LmQz" * 8
STRIPE = "sk" + "_live_" + "4eC39HqLyjWDarjtT1zdp7dc"
SLACK = "xo" + "xb-" + "1234567890-abcdefghij"
GOOGLE = "AI" + "za" + "SyD4e8fGh1JkLm2NoPq3RsTu5VwXy7Za9BcD"
PEM = "-----BEGIN " + "RSA PRIVATE" + " KEY-----"
URL = "postgres://app:" + "Tr0ub4dor" + "@db.internal:5432/shop"
HIDDEN = "9f8a7c6b5d4e3f2a1b0c9d8e7f6a5b4c"


def rules(text):
    return [hit["rule"] for hit in scan(text)]


# --- point de rupture ------------------------------------------------------


def test_point_de_rupture_une_cle_sans_format_ni_nom_passe_sans_un_mot():
    assert scan(f'client = PaymentClient("shop-eu", "{HIDDEN}")') == []
    # Témoin : la même valeur derrière un nom qui la désigne.
    assert rules(f'api_key = "{HIDDEN}"') == ["named-value"]


def test_point_de_rupture_un_nom_de_champ_est_pris_pour_un_secret():
    hits = scan('{"password": "password_confirmation"}')
    assert [(h["rule"], h["starts_with"]) for h in hits] == [("named-value", "pas")]


# --- ce que la fiche affirme ------------------------------------------------


@pytest.mark.parametrize("line, rule", [
    (f'AWS_ACCESS_KEY_ID = "{AWS}"', "aws-access-key-id"),
    (f"clone with {GITHUB} today", "github-token"),
    (GITHUB_FINE, "github-token"),
    (f'stripe.api_key = "{STRIPE}"', "stripe-live-key"),
    (SLACK, "slack-token"),
    (GOOGLE, "google-api-key"),
    (PEM, "private-key"),
    (f'DATABASE_URL = "{URL}"', "password-in-url"),
])
def test_un_format_publie_est_repere_une_seule_fois(line, rule):
    assert rules(line) == [rule]


def test_un_mot_de_passe_choisi_par_une_personne_est_repere_par_son_nom():
    for line in ("DB_PASSWORD=Soleil2024!", 'password = "Soleil2024!"', "  password: Soleil2024!",
                 "export API_TOKEN=Soleil2024!", "'secret' => 'Soleil2024!'", 'mot_de_passe = "Soleil2024!"',
                 'config["password"] = "Soleil2024!"',
                 'password: str = "Soleil2024!"', "const apiToken: string = 'Soleil2024!'",
                 'password := "Soleil2024!"', 'if password == "Soleil2024!":', 'SECRET_KEY = "django-insecure-k3j9#v2m!x8q"'):
        assert rules(line) == ["named-value"], line


# Le mot de passe est inventé ; les écritures viennent de la relecture du 22 décembre 2026.
ECRITURES = [
    "DB_PASSWORD=Marseille13!",
    "      - DB_PASSWORD=Marseille13!",
    '      - "DB_PASSWORD=Marseille13!"',
    "      DB_PASSWORD: Marseille13!",
    "ENV DB_PASSWORD=Marseille13!",
    "ENV APP_ENV=prod DB_PASSWORD=Marseille13! \\",
    "DB_PASSWORD=Marseille13! # base de prod",
    "DB_PASSWORD=Marseille13! # base de prod\r",
    "  password: Marseille13!   # prod",
    "docker run -e MYSQL_ROOT_PASSWORD=Marseille13! mysql",
    "mysql --password=Marseille13!",
    "define('DB_PASSWORD', 'Marseille13!');",
    "define( 'DB_PASSWORD', 'Mars(13)eille' );",
    'os.environ.get("DB_PASSWORD", "Marseille13!")',
    "const password = `Marseille13!`;",
    "DB_PASS=Marseille13!",
    '"Default": "Server=db;User Id=app;Password=Marseille13!;Encrypt=True"',
    "Authorization: Bearer q7Zk2Lm9Xw4Rt6Yp1Vb8Nc3",
]


@pytest.mark.parametrize("line", ECRITURES)
def test_un_mot_de_passe_nomme_est_repere_dans_les_ecritures_courantes(line):
    start = "q7Z" if "Bearer" in line else "Mar"
    assert [(h["rule"], h["starts_with"]) for h in scan(line)] == [("named-value", start)]


def test_un_jeton_connu_derriere_bearer_n_est_signale_qu_une_fois():
    assert rules(f"Authorization: Bearer {GITHUB}") == ["github-token"]


def test_limite_ce_que_la_regle_sur_les_noms_ne_voit_pas():
    """Docstring : « It does not report… Nor does it see… »."""
    for line in ("password=" + "$" + "{DB_PASSWORD:-Marseille13!}", "DB_PASSWORD=Mars(13)eille", "DB_PASSWORD=Marseille",
                 "define('DB_PASSWORD', 'Marseille');", "DB_PASSWORD_PROD=Marseille13!",
                 "mysql --password Marseille13!", "ENV DB_PASSWORD Marseille13!", "mysql -pMarseille13!",
                 "<password>Marseille13!</password>", "- name: DB_PASSWORD\n  value: Marseille13!"):
        assert scan(line) == [], line


def test_entrees_ordinaires_des_noms_de_variables_ne_sont_pas_des_valeurs():
    for line in ("connect(user=user1, password=cfg.db1, timeout=3)", "connect(password=cfg.db1)",
                 "token = tokens2 if ok else other", "if token==expected1 :", "compass=north12", "bypass: rule123",
                 "['password', 'password2']", "t('password', 'Password')", "Bearer authentication-is-required-here",
                 'token = "user-' + "$" + '{id}"'):
        assert scan(line) == [], line


def test_le_rapport_ne_recopie_pas_la_valeur():
    report = str(scan(f'a = "{GITHUB}"\npassword = "Soleil2024!"'))
    assert GITHUB not in report and "Soleil2024!" not in report
    assert scan("DB_PASSWORD=Soleil2024!") == [{"line": 1, "rule": "named-value", "starts_with": "Sol"}]


def entropy(value):
    return -sum(n / len(value) * math.log2(n / len(value)) for n in Counter(value).values())


def test_aucun_seuil_d_entropie_ne_separe_le_mot_de_passe_de_l_anodin():
    """Un mot de passe humain est moins aléatoire qu'un hachage de commit."""
    commit = "e68afa0b4c5d9e1f2a3b4c5d6e7f8091a2b3c4d5"
    assert entropy("Soleil2024!") < entropy(commit) < entropy(GITHUB)
    assert scan(f'rev = "{commit}"') == []


def test_entrees_ordinaires_du_code_qui_lit_ses_secrets_ailleurs():
    for line in ('token = request.headers.get("Authorization")', 'password = form.cleaned_data["password"]',
                 'API_KEY = os.environ["API_KEY"]', 'TOKEN_URL = "https://auth.example.org/oauth/token"',
                 'PASSWORD_FIELD = "password"', 'input.type = "password"', 'secret_name = "prod/db/credentials"',
                 "password: ${DB_PASSWORD}", 'password = "<your-password>"', 'token: "{{ vault_token }}"',
                 'integrity="sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC"'):
        assert scan(line) == [], line


# --- limites -----------------------------------------------------------------


def test_limite_six_caracteres_un_chiffre_pas_d_espace():
    assert rules('password = "abc12"') == []
    assert rules('password = "abc123"') == ["named-value"]
    assert rules("password: motdepasse") == []
    assert rules("password: motdepasse1") == ["named-value"]
    assert rules('password = "correct horse battery"') == []
    assert rules("      POSTGRES_PASSWORD: example") == []


def test_limite_de_taille(monkeypatch):
    monkeypatch.setattr(n0, "MAX_CHARS", 10)
    assert scan("a" * 10) == []
    with pytest.raises(ValueError):
        scan("a" * 11)
    with pytest.raises(ValueError):
        scan_history("a" * 11)


def test_production_entree_vide():
    assert scan("") == [] and scan_history("") == []


def test_production_entree_enorme_et_hostile():
    big = "x = compute(y)\n" * 100_000
    hostile = ["password" + " " * 200_000, "token=" + "a" * 200_000, " " * 200_000 + "x",
               "://" * 50_000, "password_" * 30_000, "(" * 200_000, "('password'" * 20_000,
               "token=a1" * 25_000, "Bearer " * 30_000, "password: abc123" + " " * 200_000 + "x", "-----BEGIN " * 20_000]
    start = time.perf_counter()
    for text in [big, *hostile]:
        scan(text)
    assert time.perf_counter() - start < 30


def test_production_encodages_inattendus():
    bom, nbsp = chr(0xFEFF), chr(0xA0)
    assert rules(bom + "DB_PASSWORD=Soleil2024!\r\n") == ["named-value"]
    assert rules(f'password{nbsp}={nbsp}"Soleil2024!"') == ["named-value"]
    assert rules('mdp = "été-🔑-2024"') == ["named-value"]
    utf16 = "DB_PASSWORD=Soleil2024!\r\n".encode("utf-16").decode("utf-8", errors="replace")
    assert rules(utf16) == ["named-value"]


# --- l'historique ------------------------------------------------------------


def git(repo, *args):
    env = {**os.environ, "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1",
           "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@example.org",
           "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@example.org"}
    return subprocess.run(["git", *args], cwd=repo, env=env, check=True, capture_output=True).stdout


def commit(repo, name, content, message="change"):
    (repo / name).write_bytes(content if isinstance(content, bytes) else content.encode())
    git(repo, "add", "-A")
    git(repo, "commit", "-q", "-m", message)
    return git(repo, "rev-parse", "HEAD").decode().strip()


def history(repo):
    args = n0.HISTORY_COMMAND.split()[1:]
    return git(repo, *args).decode("utf-8", errors="replace")


@pytest.fixture
def repo():
    with tempfile.TemporaryDirectory() as folder:
        git(folder, "init", "-q", "-b", "main")
        yield Path(folder)


def test_une_cle_retiree_reste_dans_l_historique(repo):
    added = commit(repo, "réglages.py", f'import os\nSTRIPE = "{STRIPE}"\n')
    commit(repo, "réglages.py", 'import os\nSTRIPE = os.environ["STRIPE"]\n')
    assert scan((repo / "réglages.py").read_text()) == []
    assert scan_history(history(repo)) == [
        {"commit": added, "path": "réglages.py", "line": 2, "rule": "stripe-live-key", "starts_with": "sk_"}
    ]


def test_une_cle_posee_en_resolvant_une_fusion_est_lue(repo):
    commit(repo, "a.py", "x = 1\n")
    git(repo, "checkout", "-q", "-b", "other")
    commit(repo, "b.py", "y = 1\n")
    git(repo, "checkout", "-q", "main")
    commit(repo, "c.py", "z = 1\n")
    git(repo, "merge", "-q", "--no-commit", "other")
    merged = commit(repo, "d.py", f't = "{GITHUB}"\n')
    assert {(h["commit"], h["path"]) for h in scan_history(history(repo))} == {(merged, "d.py")}


def test_une_autre_branche_et_un_fichier_en_utf16_sont_lus(repo):
    commit(repo, "a.py", "x = 1\n")
    git(repo, "checkout", "-q", "-b", "other")
    commit(repo, "env.ps1", "DB_PASSWORD=Soleil2024!\r\n".encode("utf-16"))
    git(repo, "checkout", "-q", "main")
    assert [(h["path"], h["rule"]) for h in scan_history(history(repo))] == [("env.ps1", "named-value")]


def test_le_message_d_un_commit_n_est_pas_lu(repo):
    commit(repo, "a.py", "x = 1\n", message=f"try {GITHUB}")
    assert scan_history(history(repo)) == []
