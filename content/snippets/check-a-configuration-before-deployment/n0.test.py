import json
import random
import subprocess
import time
from base64 import b64encode
from pathlib import Path

import pytest
from n0 import MAX_SETTINGS, check_config

EMPTY = "empty value"
EXAMPLE = "example value left in"
GUESS = "guessable secret"
DEBUG = "debug or development setting is on"
OPEN = "open to every origin or host"
TLS = "certificate check is off"
LOCAL = "address of this machine"
TWICE = "set twice with different values"
ABSENT = "expected setting not found in what was read"
NOTHING = "no setting read"
LIMIT = "too many settings: the end was not read"
OUTSIDE = "not fully checked: the value is set or resolved elsewhere"
UNREAD = "line not read"
OPENED = "a quote or a key block is left open: the end was not read"
INVALID = "not valid YAML or JSON"


def found(text, kind="findings", required=()):
    return [(item["line"], item["reason"]) for item in check_config(text, required)[kind]]


@pytest.mark.parametrize(("text", "expected"), [
    ("DATABASE_URL=postgres://shop:Vq8rTz2mLp@db-old.internal/shop", []),
    ("DATABASE_URL=postgres://shop:Vq8rTz2mLp@localhost/shop", [(1, LOCAL)]),
])
def test_point_de_rupture_lancienne_base_passe_la_machine_locale_non(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("SHOW_ERRORS=true", []),
    ("REALTIME_DB_ENC_KEY=supabaserealtime", []),
    ("DB_SSL=false", []),
    ("A=1\nAPP_DEBUG = env(\"APP_DEBUG\", True)", []),
])
def test_ce_que_la_docstring_dit_laisser_passer(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("API_KEY=\nSECRET_KEY=changeme\nDB_PASSWORD=admin\nDEBUG=true\nCORS_ORIGINS=https://shop.fr,*\nNODE_TLS_REJECT_UNAUTHORIZED=0\nREDIS_URL=redis://127.0.0.1:6379\nLOG_LEVEL=debug", [(1, EMPTY), (2, EXAMPLE), (3, GUESS), (4, DEBUG), (5, OPEN), (6, TLS), (7, LOCAL), (8, DEBUG)]),
])
def test_chaque_raison_sur_un_env(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("MINIO_ROOT_PASSWORD=secret1234", [(1, GUESS)]),
    ("DB_PASSWORD=admin123", [(1, GUESS)]),
    ("DB_PASSWORD=secret1", [(1, GUESS)]),
    ("DB_PASSWORD=root123", [(1, GUESS)]),
    ("DB_PASSWORD=password123", [(1, GUESS)]),
    ("DB_PASS=admin", [(1, GUESS)]),
    ("API_KEY=test_2024", [(1, GUESS)]),
    ("DB_PASSWORD=Admin@2024!", [(1, GUESS)]),
    ("U=postgres://u:secret1234@db/x", [(1, GUESS)]),
    ("DB_PASSWORD=Vq8rTz2mLp", []),
    ("secretName=postgres", []),
    ("key=password", []),
    ("PASSWORD_FILE=secret", []),
    ("TEST_NAME=admin", []),
])
def test_un_secret_devinable_suivi_de_chiffres(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("SMTP_SETTING=your-super-secret-and-long-postgres-password", [(1, EXAMPLE)]),
    ("SMTP_SETTING=this_password_is_insecure_and_should_be_updated", [(1, EXAMPLE)]),
    ("SMTP_SETTING=your-32-character-encryption-key", [(1, EXAMPLE)]),
    ("SMTP_SETTING=sk-proj-xxxxxxxx", [(1, EXAMPLE)]),
    ("SMTP_SETTING=<your-api-key>", [(1, EXAMPLE)]),
    ("SMTP_SETTING=ops@example.com", [(1, EXAMPLE)]),
])
def test_les_valeurs_dexemple_dun_vrai_fichier_publie(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("DEBUG=1", [(1, DEBUG)]),
    ("export DEBUG='True'  # temporaire", [(1, DEBUG)]),
    ("FLASK_DEBUG=yes", [(1, DEBUG)]),
    ("debugMode=on", [(1, DEBUG)]),
    ("DEBUG=express:*", [(1, DEBUG)]),
    ("NODE_ENV=development", [(1, DEBUG)]),
    ("ENV APP_ENV=dev", [(1, DEBUG)]),
    ("APP_ENV=local", [(1, DEBUG)]),
    ("ENVIRONMENT=test", [(1, DEBUG)]),
    ("debug:\n  enabled: true", [(2, DEBUG)]),
    ("DEBUG=false", []),
    ("DEBUG=0", []),
    ("NODE_ENV=production", []),
    ("DEBUG_TOOLBAR=False", []),
    ("LOG_LEVEL=info", []),
    ("NO_DEBUG=true", []),
    ("STORAGE_MODE=local", []),
    ("{\"dependencies\": {\"debug\": \"^4.3.4\"}}", []),
])
def test_les_variantes_dun_reglage_de_developpement(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("REDIS_HOST=::1", [(1, LOCAL)]),
    ("NO_PROXY=localhost,127.0.0.1", []),
    ("BIND_ADDRESS=127.0.0.1", []),
    ("services:\n  db:\n    ports: [\"127.0.0.1:5432:5432\"]\n    healthcheck:\n      test: [\"CMD\", \"curl\", \"http://localhost\"]\n", []),
])
def test_les_adresses_locales_voulues_ne_sont_pas_signalees(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("GIT_SSL_NO_VERIFY=true", [(1, TLS)]),
    ("GIT_SSL_NO_VERIFY=false", []),
    ("PGSSLMODE=disable", [(1, TLS)]),
    ("U=postgres://db.internal/x?sslmode=disable", [(1, TLS)]),
    ("SSL_VERIFY=true", []),
])
def test_un_certificat_non_verifie(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("services:\n  web:\n    environment:\n      - DEBUG=true\n      - API_URL=${API_URL:-http://localhost:3000}\n    build:\n      args:\n        - NODE_ENV=development\n        - serve\n", [(4, DEBUG), (5, LOCAL), (8, DEBUG)]),
    ("DB_PASSWORD=${A:-${B:-admin}}", [(1, GUESS)]),
    ("DB_PASSWORD=${B:-admin}", [(1, GUESS)]),
    ("U=postgres://u:${PW:-secret}@db/x", [(1, GUESS)]),
    ("U=${U:-http://${H:-localhost}:80}", [(1, LOCAL)]),
    ("services:\n  db:\n    volumes: [data:/x]\nvolumes:\n  data:\nnetworks:\n  back:\n", []),
])
def test_compose_listes_tables_et_valeurs_par_defaut(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("env:\n  - name: DEBUG\n    value: \"true\"\n---\nenv:\n  - name: PASSWORD\n    value: admin\n", [(3, DEBUG), (7, GUESS)]),
    ("rules:\n  - apiGroups:\n      - \"\"\n    resources: [pods]\n", []),
    ("nginx.ingress.kubernetes.io/cors-allow-origin: \"*\"\n", [(1, OPEN)]),
])
def test_kubernetes_nom_et_valeur(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("server:\n  cors:\n    allowed_origins:\n      - \"*\"\n  password:\n", [(4, OPEN), (5, EMPTY)]),
    ("{\n\t\"cors\": {\"origin\": true},\n\t\"db\": {\"ssl\": {\"rejectUnauthorized\": false}},\n\t\"ALLOWED_HOSTS\": [\"*\"]\n}", [(2, OPEN), (3, TLS), (4, OPEN)]),
    ("base: &b\n  debug: yes\nweb:\n  <<: *b\n", [(2, DEBUG), (2, DEBUG)]),
    ("debug: true\ndebug: false\n", [(1, DEBUG)]),
    ("on:\n  password:\n", [(2, EMPTY)]),
])
def test_yaml_json_et_cors(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("PORT=80\nPORT=81", [(2, TWICE)]),
    ("PORT=80\nPORT=80", []),
    ("[a]\nPORT=80\n[b]\nPORT=81", []),
    ("extension=a\nextension=b", []),
])
def test_une_variable_donnee_deux_fois(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("# prod\r\nDEBUG=true\r\nSECRET_KEY=changeme\r\n", [(2, DEBUG), (3, EXAMPLE)]),
    ("; c\r\n[db]\r\npassword = admin\r\n", [(3, GUESS)]),
    ("a: 1\r\ndebug: true\r\n", [(2, DEBUG)]),
])
def test_production_fins_de_ligne_windows(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("", [(0, NOTHING)]),
    ("\n\n", [(0, NOTHING)]),
    ("# rien\n", [(0, NOTHING)]),
    ("{}", [(0, NOTHING)]),
    ("du texte simple", [(0, NOTHING)]),
])
def test_production_rien_a_lire_nest_pas_un_succes(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    (chr(65279) + "DEBUG=true\r\nPORT=80\r\n", [(1, DEBUG)]),
    ("NOM=Épicerie 🚀\nDEBUG=true", [(2, DEBUG)]),
    ("A=1\nB=" + chr(160) + "changeme" + chr(160), [(2, EXAMPLE)]),
])
def test_production_encodages(text, expected):
    assert found(text) == expected


@pytest.mark.parametrize(("text", "expected"), [
    ("A=1\nceci n’est pas un reglage", [(2, UNREAD)]),
    ("A=1\nB=\"ouvert\nDEBUG=true", [(2, OPENED)]),
    ("a: [1,\n", [(0, INVALID)]),
    ("{\"a\": 1", [(0, INVALID)]),
    ("origins: *.shop.fr\n", [(0, INVALID)]),
    ("A=1\nKEY=-----BEGIN PRIVATE KEY-----\nMIIE\nc2VjcmV0VmFsdWUx0=\n-----END PRIVATE KEY-----", [(2, OPENED)]),
    ("Resources:\n  Shop: !Ref Shop\n", [(2, OUTSIDE)]),
    ("image: {{ .Values.image }}\n", [(1, OUTSIDE)]),
    ("A=$HOME\nB=${B}\nC=postgres://u:${P}@db/x\nD=${E:-}", [(1, OUTSIDE), (2, OUTSIDE), (3, OUTSIDE), (4, OUTSIDE)]),
    ("password: '%env(DB_PASSWORD)%'\n", [(1, OUTSIDE)]),
    ("services:\n  web:\n    env_file: .env\n", [(3, OUTSIDE)]),
])
def test_ce_qui_nest_pas_lu_ou_pas_controle_est_dit(text, expected):
    assert found(text, "skipped") == expected


@pytest.mark.parametrize("text", [
    "env:\n  - name: DB_PASSWORD\n    valueFrom:\n      secretKeyRef:\n        name: pg\n        key: password\n",
    "services:\n  web:\n    environment:\n      - DB_PASSWORD\n",
    "services:\n  web:\n    environment:\n      DB_PASSWORD:\n",
])
def test_un_secret_range_ailleurs_nest_pas_declare_absent(text):
    report = check_config(text, ["DB_PASSWORD"])
    assert report["findings"] == []
    assert [(item["key"], item["reason"]) for item in report["skipped"]] == [("DB_PASSWORD", OUTSIDE)]


def test_reglage_attendu():
    assert check_config("PORT=80", ["PORT", "DATABASE_URL"])["findings"] == [{"key": "DATABASE_URL", "line": 0, "reason": ABSENT}]
    assert check_config("db:\n  url:\n", ["db.url"])["findings"] == [{"key": "db.url", "line": 2, "reason": EMPTY}]
    assert found("db:\n  url: postgres://db.internal/shop", required=["url", "db.url"]) == []
    assert found("# Production\r\nDATABASE_URL=postgres://db.internal/x\r\nDEBUG=true\r\n", required=["DATABASE_URL"]) == [(3, DEBUG)]


def test_le_rapport_ne_recopie_rien_du_fichier():
    """Deux mille secrets tirés au hasard, à dix places : seul un nom demandé peut être rendu."""
    draw = random.Random(7)
    for _ in range(2000):
        secret = b64encode(draw.randbytes(32)).decode()
        for form in (
            "session:\n  secrets:\n    - %s\n",
            "{\"keys\": [\"%s\"], \"tokens\": {\"%s\": \"\"}}",
            "services:\n  web:\n    environment:\n      - %s\n      - PASSWORD=%s\n",
            "A=1\nKEY=-----BEGIN PRIVATE KEY-----\n%s\n",
            "A=1\n%s\n%s=\nDB_PASSWORD=%s\nDB_PASSWORD=x%s",
            "env:\n  - name: \"%s\"\n    valueFrom: {}\n  - name: \"%s\"\n    value: admin\n",
            "\"%s\": admin\n",
            "A=\"%s\n%s",
            "url: postgres://u:%s@localhost/x\nkey: !vault %s\n",
            "A=${%s:-admin}\nB=${X:-%s}",
        ):
            report = check_config(form.replace("%s", secret), ["DB_PASSWORD"])
            assert {item["key"] for item in report["findings"] + report["skipped"]} <= {"", "DB_PASSWORD"}
            assert secret[:12] not in json.dumps(report), form


def test_production_entree_ordinaire_propre():
    text = ("APP_ENV=production\nDEBUG=false\nDATABASE_URL=postgres://shop:Vq8rTz2mLp@db.internal:5432/shop\n"
            "CORS_ORIGINS=https://boutique.fr\nLOG_LEVEL=info\n")
    assert check_config(text, ["DATABASE_URL"]) == {"ok": True, "checked": 5, "findings": [], "skipped": []}


def test_production_la_limite_de_reglages():
    assert found("A=1\n" * MAX_SETTINGS) == []
    assert found("A=1\n" * (MAX_SETTINGS + 1)) == [(0, LIMIT)]


def test_production_volume_et_entrees_hostiles():
    start = time.perf_counter()
    assert found("svc:\n" + "".join(f"  key_{i}: v{i}\n" for i in range(MAX_SETTINGS))) == []
    for text in ("A=" + " " * 200_000 + "x", "A=1\n" + "\n" * 100_000, "A=${x:-" * 20_000, "A=://" * 20_000,
                 "#\n" * 100_000 + "?", "[" * 100_000, "a: " + "<" * 100_000, "A" * 200_000, "A=" + ", " * 50_000, "a: &a [*a]"):
        check_config(text, [])
    bomb = "a: &a [x,x,x,x,x,x,x,x,x,x]\n" + "".join(
        f"{n}: &{n} [" + ",".join([f"*{p}"] * 10) + "]\n" for p, n in zip("abcdefg", "bcdefgh"))
    assert found(bomb) == [(0, LIMIT)]
    assert time.perf_counter() - start < 60


# --- Parité -----------------------------------------------------------------

PARITY = [
    "APP_ENV=production\nSECRET_KEY=changeme\nPORT=80\nPORT=81\nbad line\nB=${B}\n",
    "services:\n  web:\n    environment:\n      - DEBUG=true\n      - URL=${U:-http://localhost}\n      - PORT\n",
    'env:\n  - name: PORT\n    valueFrom: {}\n  - name: LOG_LEVEL\n    value: debug\n',
    '{"cors": {"origin": true}, "ALLOWED_HOSTS": ["*"], "db": {"password": null, "n": 1.50}}',
    "[database]\r\npassword = admin\r\nsslmode = disable\r\n",
    'KEY="-----BEGIN KEY-----\nabc=\n-----END KEY-----"\nDEBUG=true\n',
    "base: &b\n  debug: yes\n  port: .inf\nweb:\n  <<: *b\n  x: {a, b: {}}\n  on: ~\n",
    "Resources: !Ref Shop\n", "image: {{ .Values.image }}\n", "o: *.shop.fr\n", "A=1\nB='ouvert", "", "du texte", "é: admin\nclé_password: admin\n",
]


def test_parite_le_javascript_rend_la_meme_chose():
    script = ("const {checkConfig} = await import(process.argv[1]);"
              "console.log(JSON.stringify(JSON.parse(process.argv[2]).map((t) => checkConfig(t, ['PORT']))))")
    module = Path(__file__).with_name("n0.js").as_uri()
    out = subprocess.run(["node", "--input-type=module", "-e", script, module, json.dumps(PARITY)],
                         capture_output=True, text=True, check=True, cwd=Path(__file__).parent).stdout
    assert json.loads(out) == [check_config(text, ["PORT"]) for text in PARITY]
