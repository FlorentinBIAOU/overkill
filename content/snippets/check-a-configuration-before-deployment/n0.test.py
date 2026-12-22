import json
import subprocess
import time
import unicodedata
from pathlib import Path

import pytest
from n0 import check_config

EMPTY = "empty value"
EXAMPLE = "example value left in"
GUESS = "guessable secret"
DEBUG = "debug or development setting is on"
OPEN = "open to every origin or host"
TLS = "certificate check is off"
LOCAL = "address of this machine"
TWICE = "set twice with different values"
ABSENT = "expected setting is absent"
NOTHING = "no setting read"
LIMIT = "too many settings: the end was not read"
OUTSIDE = "value set outside this file"
UNREAD = "line not read"
OPENED = "a quote is never closed: the end was not read"
INVALID = "not valid YAML or JSON"
UNCHECKED = "no expected setting given: absences not checked"


def found(text, required=()):
    return [(f["key"], f["reason"]) for f in check_config(text, required)["findings"]]


def skipped(text):
    return [(s["line"], s["reason"]) for s in check_config(text, ["X"])["skipped"]]


# --- Point de rupture -------------------------------------------------------


def test_point_de_rupture_un_mot_de_passe_dexemple_hors_liste_passe():
    assert found("MINIO_ROOT_PASSWORD=secret1234") == []


def test_point_de_rupture_temoin_le_mot_de_la_liste_est_signale():
    assert found("MINIO_ROOT_PASSWORD=secret") == [("MINIO_ROOT_PASSWORD", GUESS)]


def test_point_de_rupture_lancienne_base_passe_la_machine_locale_non():
    assert found("DATABASE_URL=postgres://shop:Vq8rTz2mLp@db-old.internal/shop") == []
    assert found("DATABASE_URL=postgres://shop:Vq8rTz2mLp@localhost/shop") == [("DATABASE_URL", LOCAL)]


def test_un_reglage_dangereux_sous_un_nom_inconnu_passe():
    assert found("SHOW_ERRORS=true\nPAYMENT_KEY=sk_test_4eC39HqLyjWZ") == []
    assert found("REALTIME_DB_ENC_KEY=supabaserealtime") == []


# --- Ce que la docstring annonce --------------------------------------------


def test_chaque_raison_sur_un_env():
    text = ("API_KEY=\nSECRET_KEY=changeme\nDB_PASSWORD=admin\nDEBUG=true\nCORS_ORIGINS=https://shop.fr,*\n"
            "NODE_TLS_REJECT_UNAUTHORIZED=0\nREDIS_URL=redis://127.0.0.1:6379\nLOG_LEVEL=debug")
    assert found(text) == [
        ("API_KEY", EMPTY), ("SECRET_KEY", EXAMPLE), ("DB_PASSWORD", GUESS), ("DEBUG", DEBUG),
        ("CORS_ORIGINS", OPEN), ("NODE_TLS_REJECT_UNAUTHORIZED", TLS), ("REDIS_URL", LOCAL), ("LOG_LEVEL", DEBUG)]


def test_les_valeurs_dexemple_dun_vrai_fichier_publie():
    for value in ("your-super-secret-and-long-postgres-password", "this_password_is_insecure_and_should_be_updated",
                  "your-32-character-encryption-key", "sk-proj-xxxxxxxx", "<your-api-key>", "ops@example.com"):
        assert found("SMTP_SETTING=" + value) == [("SMTP_SETTING", EXAMPLE)]


def test_les_variantes_dun_debug_allume():
    for line in ("DEBUG=1", "export DEBUG='True'  # temporaire", "FLASK_DEBUG=yes", "debugMode=on",
                 "DEBUG=express:*", "NODE_ENV=development", "ENV APP_ENV=dev"):
        assert [r for _, r in found(line)] == [DEBUG], line
    for line in ("DEBUG=false", "DEBUG=0", "NODE_ENV=production", "DEBUG_TOOLBAR=False", "LOG_LEVEL=info"):
        assert found(line) == [], line


def test_compose_liste_et_valeur_par_defaut():
    text = ("services:\n  web:\n    environment:\n      - DEBUG=true\n      - DB_PASSWORD=${DB_PASSWORD}\n"
            "      - API_URL=${API_URL:-http://localhost:3000}\n")
    assert found(text) == [("DEBUG", DEBUG), ("API_URL", LOCAL)]
    assert skipped(text) == [(0, OUTSIDE)]


def test_kubernetes_nom_et_valeur():
    text = 'env:\n  - name: DEBUG\n    value: "true"\n---\nenv:\n  - name: PASSWORD\n    value: admin\n'
    assert found(text) == [("DEBUG", DEBUG), ("PASSWORD", GUESS)]


def test_yaml_json_et_cors():
    assert found('server:\n  cors:\n    allowed_origins:\n    - "*"\n  password:\n') == [
        ("server.cors.allowed_origins", OPEN), ("server.password", EMPTY)]
    text = json.dumps({"cors": {"origin": True}, "db": {"ssl": {"rejectUnauthorized": False}}, "ALLOWED_HOSTS": ["*"]})
    assert found(text) == [("cors.origin", OPEN), ("db.ssl.rejectUnauthorized", TLS), ("ALLOWED_HOSTS", OPEN)]
    assert found("networks:\n  backnet:\nvolumes:\n  data:\n") == []


def test_variable_donnee_deux_fois_et_reglage_attendu():
    assert found("PORT=80\nPORT=81") == [("PORT", TWICE)]
    assert found("PORT=80\nPORT=80") == []
    assert found("PORT=80", ["PORT", "DATABASE_URL"]) == [("DATABASE_URL", ABSENT)]
    assert found("db:\n  url: postgres://db.internal/shop", ["url", "db.url"]) == []
    assert check_config("PORT=80")["skipped"] == [{"key": "", "line": 0, "reason": UNCHECKED}]


def test_le_rapport_ne_recopie_jamais_une_valeur():
    secret = "Vq8rTz2mLp"
    pem = '"-----BEGIN PRIVATE KEY-----\nMIIEvQIBADAN' + secret + '=\n-----END PRIVATE KEY-----"'
    for text in (f"DB_PASSWORD={secret}\nDB_PASSWORD=autre{secret}", f"DATABASE_URL=postgres://u:{secret}@localhost/x",
                 "JWT_KEY=" + pem, f'JWT_KEY="{secret}\nAAAA{secret}=', f"password: [{secret}\n",
                 '{"password": "' + secret, f"A=1\n{secret}"):
        assert secret not in json.dumps(check_config(text)), text


def test_ce_qui_nest_pas_lu_est_dit():
    assert skipped("A=1\nceci n'est pas un reglage") == [(2, UNREAD)]
    assert skipped('A=1\nB="ouvert\nDEBUG=true') == [(2, OPENED)]
    assert found('A=1\nB="ouvert\nDEBUG=true') == []
    for text in ("a: [1,\n", "Resources: !Ref Shop\n", '{"a": 1'):
        assert skipped(text) == [(0, INVALID)], text
        assert found(text) == [("", NOTHING)]


def test_non_vu_le_code_et_la_cle_yaml_ecrite_deux_fois():
    assert found('A=1\nAPP_DEBUG = env("APP_DEBUG", True)') == []
    assert found("debug: true\ndebug: false\n") == []


def test_ecart_yaml_une_cle_on_devient_true_en_python():
    assert found("on:\n  password:\n") == [("True.password", EMPTY)]


# --- Production -------------------------------------------------------------


@pytest.mark.parametrize("text", ["", "\n\n", "# rien\n", "{}", "du texte simple"])
def test_production_rien_a_lire_nest_pas_un_succes(text):
    assert found(text) == [("", NOTHING)]


def test_production_entree_ordinaire_propre():
    text = ("APP_ENV=production\nDEBUG=false\nDATABASE_URL=postgres://shop:Vq8rTz2mLp@db.internal:5432/shop\n"
            "CORS_ORIGINS=https://boutique.fr\nLOG_LEVEL=info\n")
    assert check_config(text, ["DATABASE_URL"]) == {"ok": True, "checked": 5, "findings": [], "skipped": []}
    assert check_config('{"name": "shop", "dependencies": {"debug": "^4.3.4"}}')["ok"] is True


def test_production_encodages():
    assert found(chr(0xFEFF) + "DEBUG=true\r\nPORT=80\r\n") == [("DEBUG", DEBUG)]
    assert found(unicodedata.normalize("NFD", "NOM=Épicerie 🚀\nDEBUG=true")) == [("DEBUG", DEBUG)]
    assert found("A=1\nB=" + chr(0xA0) + "changeme" + chr(0xA0)) == [("B", EXAMPLE)]


def test_production_la_limite_de_reglages():
    assert found("A=1\n" * 10_000) == []
    assert found("A=1\n" * 10_001) == [("", LIMIT)]


def test_production_volume_et_entrees_hostiles():
    start = time.perf_counter()
    assert found("".join(f"KEY_{i}=v{i}\n" for i in range(9000))) == []
    for text in ("A=" + " " * 200_000 + "x", "A=1\n" + "\n" * 200_000, "A=${x:-" * 20_000, "A=://" * 20_000,
                 "#\n" * 100_000 + "?", "[" * 100_000, "a: " + "<" * 100_000, "A" * 200_000):
        check_config(text)
    bomb = "a: &a [x,x,x,x,x,x,x,x,x,x]\n" + "".join(
        f"{n}: &{n} [" + ",".join([f"*{p}"] * 10) + "]\n" for p, n in zip("abcdefg", "bcdefgh"))
    assert check_config(bomb)["ok"] is False
    assert time.perf_counter() - start < 60


# --- Parité -----------------------------------------------------------------

PARITY = [
    "APP_ENV=production\nSECRET_KEY=changeme\nPORT=80\nPORT=81\nbad line\nB=${B}\n",
    "services:\n  web:\n    environment:\n      - DEBUG=true\n      - URL=${U:-http://localhost}\n",
    'env:\n  - name: DEBUG\n    value: "true"\n  - name: LOG_LEVEL\n    value: debug\n',
    '{"cors": {"origin": true}, "ALLOWED_HOSTS": ["*"], "db": {"password": null}}',
    "[database]\npassword = admin\nsslmode = disable\n",
    'KEY="-----BEGIN KEY-----\nabc=\n-----END KEY-----"\nDEBUG=true\n',
    "base: &b\n  debug: yes\nweb:\n  <<: *b\n",
    "Resources: !Ref Shop\n", "A=1\nB='ouvert", "", "du texte",
]


def test_parite_le_javascript_rend_la_meme_chose():
    script = ("const {checkConfig} = await import(process.argv[1]);"
              "console.log(JSON.stringify(JSON.parse(process.argv[2]).map((t) => checkConfig(t, ['PORT']))))")
    module = Path(__file__).with_name("n0.js").as_uri()
    out = subprocess.run(["node", "--input-type=module", "-e", script, module, json.dumps(PARITY)],
                         capture_output=True, text=True, check=True, cwd=Path(__file__).parent).stdout
    assert json.loads(out) == [check_config(text, ["PORT"]) for text in PARITY]
