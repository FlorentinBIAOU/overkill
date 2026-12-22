import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { MAX_SETTINGS, checkConfig } from './n0.js';

const EMPTY = 'empty value';
const EXAMPLE = 'example value left in';
const GUESS = 'guessable secret';
const DEBUG = 'debug or development setting is on';
const OPEN = 'open to every origin or host';
const TLS = 'certificate check is off';
const LOCAL = 'address of this machine';
const TWICE = 'set twice with different values';
const ABSENT = 'expected setting not found in what was read';
const NOTHING = 'no setting read';
const LIMIT = 'too many settings: the end was not read';
const OUTSIDE = 'not fully checked: the value is set or resolved elsewhere';
const UNREAD = 'line not read';
const OPENED = 'a quote or a key block is left open: the end was not read';
const INVALID = 'not valid YAML or JSON';

const found = (text, kind = 'findings', required = []) => checkConfig(text, required)[kind].map((item) => [item.line, item.reason]);

test('point de rupture : l’ancienne base passe, la machine locale non', () => {
  for (const [text, expected] of [
    ['DATABASE_URL=postgres://shop:Vq8rTz2mLp@db-old.internal/shop', []],
    ['DATABASE_URL=postgres://shop:Vq8rTz2mLp@localhost/shop', [[1, LOCAL]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('ce que la docstring dit laisser passer', () => {
  for (const [text, expected] of [
    ['SHOW_ERRORS=true', []],
    ['REALTIME_DB_ENC_KEY=supabaserealtime', []],
    ['DB_SSL=false', []],
    ['A=1\nAPP_DEBUG = env("APP_DEBUG", True)', []],
  ]) assert.deepEqual(found(text), expected, text);
});

test('chaque raison sur un env', () => {
  for (const [text, expected] of [
    ['API_KEY=\nSECRET_KEY=changeme\nDB_PASSWORD=admin\nDEBUG=true\nCORS_ORIGINS=https://shop.fr,*\nNODE_TLS_REJECT_UNAUTHORIZED=0\nREDIS_URL=redis://127.0.0.1:6379\nLOG_LEVEL=debug', [[1, EMPTY], [2, EXAMPLE], [3, GUESS], [4, DEBUG], [5, OPEN], [6, TLS], [7, LOCAL], [8, DEBUG]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('un secret devinable suivi de chiffres', () => {
  for (const [text, expected] of [
    ['MINIO_ROOT_PASSWORD=secret1234', [[1, GUESS]]],
    ['DB_PASSWORD=admin123', [[1, GUESS]]],
    ['DB_PASSWORD=secret1', [[1, GUESS]]],
    ['DB_PASSWORD=root123', [[1, GUESS]]],
    ['DB_PASSWORD=password123', [[1, GUESS]]],
    ['DB_PASS=admin', [[1, GUESS]]],
    ['API_KEY=test_2024', [[1, GUESS]]],
    ['DB_PASSWORD=Admin@2024!', [[1, GUESS]]],
    ['U=postgres://u:secret1234@db/x', [[1, GUESS]]],
    ['DB_PASSWORD=Vq8rTz2mLp', []],
    ['secretName=postgres', []],
    ['key=password', []],
    ['PASSWORD_FILE=secret', []],
    ['TEST_NAME=admin', []],
  ]) assert.deepEqual(found(text), expected, text);
});

test('les valeurs d’exemple d’un vrai fichier publié', () => {
  for (const [text, expected] of [
    ['SMTP_SETTING=your-super-secret-and-long-postgres-password', [[1, EXAMPLE]]],
    ['SMTP_SETTING=this_password_is_insecure_and_should_be_updated', [[1, EXAMPLE]]],
    ['SMTP_SETTING=your-32-character-encryption-key', [[1, EXAMPLE]]],
    ['SMTP_SETTING=sk-proj-xxxxxxxx', [[1, EXAMPLE]]],
    ['SMTP_SETTING=<your-api-key>', [[1, EXAMPLE]]],
    ['SMTP_SETTING=ops@example.com', [[1, EXAMPLE]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('les variantes d’un réglage de développement', () => {
  for (const [text, expected] of [
    ['DEBUG=1', [[1, DEBUG]]],
    ['export DEBUG=\'True\'  # temporaire', [[1, DEBUG]]],
    ['FLASK_DEBUG=yes', [[1, DEBUG]]],
    ['debugMode=on', [[1, DEBUG]]],
    ['DEBUG=express:*', [[1, DEBUG]]],
    ['NODE_ENV=development', [[1, DEBUG]]],
    ['ENV APP_ENV=dev', [[1, DEBUG]]],
    ['APP_ENV=local', [[1, DEBUG]]],
    ['ENVIRONMENT=test', [[1, DEBUG]]],
    ['debug:\n  enabled: true', [[2, DEBUG]]],
    ['DEBUG=false', []],
    ['DEBUG=0', []],
    ['NODE_ENV=production', []],
    ['DEBUG_TOOLBAR=False', []],
    ['LOG_LEVEL=info', []],
    ['NO_DEBUG=true', []],
    ['STORAGE_MODE=local', []],
    ['{"dependencies": {"debug": "^4.3.4"}}', []],
  ]) assert.deepEqual(found(text), expected, text);
});

test('les adresses locales voulues ne sont pas signalées', () => {
  for (const [text, expected] of [
    ['REDIS_HOST=::1', [[1, LOCAL]]],
    ['NO_PROXY=localhost,127.0.0.1', []],
    ['BIND_ADDRESS=127.0.0.1', []],
    ['services:\n  db:\n    ports: ["127.0.0.1:5432:5432"]\n    healthcheck:\n      test: ["CMD", "curl", "http://localhost"]\n', []],
  ]) assert.deepEqual(found(text), expected, text);
});

test('un certificat non vérifié', () => {
  for (const [text, expected] of [
    ['GIT_SSL_NO_VERIFY=true', [[1, TLS]]],
    ['GIT_SSL_NO_VERIFY=false', []],
    ['PGSSLMODE=disable', [[1, TLS]]],
    ['U=postgres://db.internal/x?sslmode=disable', [[1, TLS]]],
    ['SSL_VERIFY=true', []],
  ]) assert.deepEqual(found(text), expected, text);
});

test('compose : listes, tables et valeurs par défaut', () => {
  for (const [text, expected] of [
    ['services:\n  web:\n    environment:\n      - DEBUG=true\n      - API_URL=${API_URL:-http://localhost:3000}\n    build:\n      args:\n        - NODE_ENV=development\n        - serve\n', [[4, DEBUG], [5, LOCAL], [8, DEBUG]]],
    ['DB_PASSWORD=${A:-${B:-admin}}', [[1, GUESS]]],
    ['DB_PASSWORD=${B:-admin}', [[1, GUESS]]],
    ['U=postgres://u:${PW:-secret}@db/x', [[1, GUESS]]],
    ['U=${U:-http://${H:-localhost}:80}', [[1, LOCAL]]],
    ['services:\n  db:\n    volumes: [data:/x]\nvolumes:\n  data:\nnetworks:\n  back:\n', []],
  ]) assert.deepEqual(found(text), expected, text);
});

test('kubernetes : nom et valeur', () => {
  for (const [text, expected] of [
    ['env:\n  - name: DEBUG\n    value: "true"\n---\nenv:\n  - name: PASSWORD\n    value: admin\n', [[3, DEBUG], [7, GUESS]]],
    ['rules:\n  - apiGroups:\n      - ""\n    resources: [pods]\n', []],
    ['nginx.ingress.kubernetes.io/cors-allow-origin: "*"\n', [[1, OPEN]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('yaml, json et cors', () => {
  for (const [text, expected] of [
    ['server:\n  cors:\n    allowed_origins:\n      - "*"\n  password:\n', [[4, OPEN], [5, EMPTY]]],
    ['{\n\t"cors": {"origin": true},\n\t"db": {"ssl": {"rejectUnauthorized": false}},\n\t"ALLOWED_HOSTS": ["*"]\n}', [[2, OPEN], [3, TLS], [4, OPEN]]],
    ['base: &b\n  debug: yes\nweb:\n  <<: *b\n', [[2, DEBUG], [2, DEBUG]]],
    ['debug: true\ndebug: false\n', [[1, DEBUG]]],
    ['on:\n  password:\n', [[2, EMPTY]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('une variable donnée deux fois', () => {
  for (const [text, expected] of [
    ['PORT=80\nPORT=81', [[2, TWICE]]],
    ['PORT=80\nPORT=80', []],
    ['[a]\nPORT=80\n[b]\nPORT=81', []],
    ['extension=a\nextension=b', []],
  ]) assert.deepEqual(found(text), expected, text);
});

test('production : fins de ligne Windows', () => {
  for (const [text, expected] of [
    ['# prod\r\nDEBUG=true\r\nSECRET_KEY=changeme\r\n', [[2, DEBUG], [3, EXAMPLE]]],
    ['; c\r\n[db]\r\npassword = admin\r\n', [[3, GUESS]]],
    ['a: 1\r\ndebug: true\r\n', [[2, DEBUG]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('production : rien à lire n’est pas un succès', () => {
  for (const [text, expected] of [
    ['', [[0, NOTHING]]],
    ['\n\n', [[0, NOTHING]]],
    ['# rien\n', [[0, NOTHING]]],
    ['{}', [[0, NOTHING]]],
    ['du texte simple', [[0, NOTHING]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('production : encodages', () => {
  for (const [text, expected] of [
    [String.fromCharCode(65279) + 'DEBUG=true\r\nPORT=80\r\n', [[1, DEBUG]]],
    ['NOM=Épicerie 🚀\nDEBUG=true', [[2, DEBUG]]],
    ['A=1\nB=' + String.fromCharCode(160) + 'changeme' + String.fromCharCode(160), [[2, EXAMPLE]]],
  ]) assert.deepEqual(found(text), expected, text);
});

test('ce qui n’est pas lu ou pas contrôlé est dit', () => {
  for (const [text, expected] of [
    ['A=1\nceci n’est pas un reglage', [[2, UNREAD]]],
    ['A=1\nB="ouvert\nDEBUG=true', [[2, OPENED]]],
    ['a: [1,\n', [[0, INVALID]]],
    ['{"a": 1', [[0, INVALID]]],
    ['origins: *.shop.fr\n', [[0, INVALID]]],
    ['A=1\nKEY=-----BEGIN PRIVATE KEY-----\nMIIE\nc2VjcmV0VmFsdWUx0=\n-----END PRIVATE KEY-----', [[2, OPENED]]],
    ['Resources:\n  Shop: !Ref Shop\n', [[2, OUTSIDE]]],
    ['image: {{ .Values.image }}\n', [[1, OUTSIDE]]],
    ['A=$HOME\nB=${B}\nC=postgres://u:${P}@db/x\nD=${E:-}', [[1, OUTSIDE], [2, OUTSIDE], [3, OUTSIDE], [4, OUTSIDE]]],
    ['password: \'%env(DB_PASSWORD)%\'\n', [[1, OUTSIDE]]],
    ['services:\n  web:\n    env_file: .env\n', [[3, OUTSIDE]]],
  ]) assert.deepEqual(found(text, 'skipped'), expected, text);
});

test('un secret rangé ailleurs n’est pas déclaré absent', () => {
  for (const text of [
    'env:\n  - name: DB_PASSWORD\n    valueFrom:\n      secretKeyRef:\n        name: pg\n        key: password\n',
    'services:\n  web:\n    environment:\n      - DB_PASSWORD\n',
    'services:\n  web:\n    environment:\n      DB_PASSWORD:\n',
  ]) {
    const report = checkConfig(text, ['DB_PASSWORD']);
    assert.deepEqual(report.findings, [], text);
    assert.deepEqual(report.skipped.map((item) => [item.key, item.reason]), [['DB_PASSWORD', OUTSIDE]], text);
  }
});

test('réglage attendu', () => {
  assert.deepEqual(checkConfig('PORT=80', ['PORT', 'DATABASE_URL']).findings, [{ key: 'DATABASE_URL', line: 0, reason: ABSENT }]);
  assert.deepEqual(checkConfig('db:\n  url:\n', ['db.url']).findings, [{ key: 'db.url', line: 2, reason: EMPTY }]);
  assert.deepEqual(found('db:\n  url: postgres://db.internal/shop', 'findings', ['url', 'db.url']), []);
  assert.deepEqual(found('# Production\r\nDATABASE_URL=postgres://db.internal/x\r\nDEBUG=true\r\n', 'findings', ['DATABASE_URL']), [[3, DEBUG]]);
});

test('le rapport ne recopie rien du fichier', () => {
  // Deux mille secrets tirés au hasard, à dix places : seul un nom demandé peut être rendu.
  for (let i = 0; i < 2000; i += 1) {
    const secret = randomBytes(32).toString('base64');
    for (const form of [
      'session:\n  secrets:\n    - %s\n',
      '{"keys": ["%s"], "tokens": {"%s": ""}}',
      'services:\n  web:\n    environment:\n      - %s\n      - PASSWORD=%s\n',
      'A=1\nKEY=-----BEGIN PRIVATE KEY-----\n%s\n',
      'A=1\n%s\n%s=\nDB_PASSWORD=%s\nDB_PASSWORD=x%s',
      'env:\n  - name: "%s"\n    valueFrom: {}\n  - name: "%s"\n    value: admin\n',
      '"%s": admin\n',
      'A="%s\n%s',
      'url: postgres://u:%s@localhost/x\nkey: !vault %s\n',
      'A=${%s:-admin}\nB=${X:-%s}',
    ]) {
      const report = checkConfig(form.replaceAll('%s', secret), ['DB_PASSWORD']);
      assert.ok([...report.findings, ...report.skipped].every((item) => ['', 'DB_PASSWORD'].includes(item.key)), form);
      assert.ok(!JSON.stringify(report).includes(secret.slice(0, 12)), form);
    }
  }
});

test('production : entrée ordinaire propre', () => {
  const text = 'APP_ENV=production\nDEBUG=false\nDATABASE_URL=postgres://shop:Vq8rTz2mLp@db.internal:5432/shop\n'
    + 'CORS_ORIGINS=https://boutique.fr\nLOG_LEVEL=info\n';
  assert.deepEqual(checkConfig(text, ['DATABASE_URL']), { ok: true, checked: 5, findings: [], skipped: [] });
});

test('production : la limite de réglages', () => {
  assert.deepEqual(found('A=1\n'.repeat(MAX_SETTINGS)), []);
  assert.deepEqual(found('A=1\n'.repeat(MAX_SETTINGS + 1)), [[0, LIMIT]]);
});

test('production : volume et entrées hostiles', () => {
  const start = performance.now();
  assert.deepEqual(found('svc:\n' + Array.from({ length: MAX_SETTINGS }, (_, i) => '  key_' + i + ': v' + i + '\n').join('')), []);
  for (const text of ['A=' + ' '.repeat(200000) + 'x', 'A=1\n' + '\n'.repeat(100000), 'A=${x:-'.repeat(20000),
    'A=://'.repeat(20000), '#\n'.repeat(100000) + '?', '['.repeat(100000), 'a: ' + '<'.repeat(100000), 'A'.repeat(200000), 'A=' + ', '.repeat(50000), 'a: &a [*a]']) {
    checkConfig(text, []);
  }
  let bomb = 'a: &a [x,x,x,x,x,x,x,x,x,x]\n';
  for (let i = 1; i < 8; i += 1) bomb += 'abcdefgh'[i] + ': &' + 'abcdefgh'[i] + ' [' + Array(10).fill('*' + 'abcdefgh'[i - 1]).join(',') + ']\n';
  assert.deepEqual(found(bomb), [[0, LIMIT]]);
  assert.ok(performance.now() - start < 60000);
});
