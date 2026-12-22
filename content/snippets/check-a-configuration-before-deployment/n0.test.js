import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkConfig } from './n0.js';

const EMPTY = 'empty value';
const EXAMPLE = 'example value left in';
const GUESS = 'guessable secret';
const DEBUG = 'debug or development setting is on';
const OPEN = 'open to every origin or host';
const TLS = 'certificate check is off';
const LOCAL = 'address of this machine';
const TWICE = 'set twice with different values';
const ABSENT = 'expected setting is absent';
const NOTHING = 'no setting read';
const LIMIT = 'too many settings: the end was not read';
const OUTSIDE = 'value set outside this file';
const UNREAD = 'line not read';
const OPENED = 'a quote is never closed: the end was not read';
const INVALID = 'not valid YAML or JSON';
const UNCHECKED = 'no expected setting given: absences not checked';

const found = (text, required) => checkConfig(text, required).findings.map((f) => [f.key, f.reason]);
const skipped = (text) => checkConfig(text, ['X']).skipped.map((s) => [s.line, s.reason]);
const VAR = (body) => '$' + '{' + body + '}';

test('point de rupture : un mot de passe d’exemple hors liste passe', () => {
  assert.deepEqual(found('MINIO_ROOT_PASSWORD=secret1234'), []);
});

test('point de rupture : témoin, le mot de la liste est signalé', () => {
  assert.deepEqual(found('MINIO_ROOT_PASSWORD=secret'), [['MINIO_ROOT_PASSWORD', GUESS]]);
});

test('point de rupture : l’ancienne base passe, la machine locale non', () => {
  assert.deepEqual(found('DATABASE_URL=postgres://shop:Vq8rTz2mLp@db-old.internal/shop'), []);
  assert.deepEqual(found('DATABASE_URL=postgres://shop:Vq8rTz2mLp@localhost/shop'), [['DATABASE_URL', LOCAL]]);
});

test('un réglage dangereux sous un nom inconnu passe', () => {
  assert.deepEqual(found('SHOW_ERRORS=true\nPAYMENT_KEY=sk_test_4eC39HqLyjWZ'), []);
  assert.deepEqual(found('REALTIME_DB_ENC_KEY=supabaserealtime'), []);
});

test('chaque raison sur un env', () => {
  const text = 'API_KEY=\nSECRET_KEY=changeme\nDB_PASSWORD=admin\nDEBUG=true\nCORS_ORIGINS=https://shop.fr,*\n'
    + 'NODE_TLS_REJECT_UNAUTHORIZED=0\nREDIS_URL=redis://127.0.0.1:6379\nLOG_LEVEL=debug';
  assert.deepEqual(found(text), [
    ['API_KEY', EMPTY], ['SECRET_KEY', EXAMPLE], ['DB_PASSWORD', GUESS], ['DEBUG', DEBUG],
    ['CORS_ORIGINS', OPEN], ['NODE_TLS_REJECT_UNAUTHORIZED', TLS], ['REDIS_URL', LOCAL], ['LOG_LEVEL', DEBUG]]);
});

test('les valeurs d’exemple d’un vrai fichier publié', () => {
  for (const value of ['your-super-secret-and-long-postgres-password', 'this_password_is_insecure_and_should_be_updated',
    'your-32-character-encryption-key', 'sk-proj-xxxxxxxx', '<your-api-key>', 'ops@example.com']) {
    assert.deepEqual(found('SMTP_SETTING=' + value), [['SMTP_SETTING', EXAMPLE]]);
  }
});

test('les variantes d’un debug allumé', () => {
  for (const line of ['DEBUG=1', "export DEBUG='True'  # temporaire", 'FLASK_DEBUG=yes', 'debugMode=on',
    'DEBUG=express:*', 'NODE_ENV=development', 'ENV APP_ENV=dev']) {
    assert.deepEqual(found(line).map(([, reason]) => reason), [DEBUG], line);
  }
  for (const line of ['DEBUG=false', 'DEBUG=0', 'NODE_ENV=production', 'DEBUG_TOOLBAR=False', 'LOG_LEVEL=info']) {
    assert.deepEqual(found(line), [], line);
  }
});

test('compose : liste et valeur par défaut', () => {
  const text = 'services:\n  web:\n    environment:\n      - DEBUG=true\n      - DB_PASSWORD=' + VAR('DB_PASSWORD')
    + '\n      - API_URL=' + VAR('API_URL:-http://localhost:3000') + '\n';
  assert.deepEqual(found(text), [['DEBUG', DEBUG], ['API_URL', LOCAL]]);
  assert.deepEqual(skipped(text), [[0, OUTSIDE]]);
});

test('kubernetes : nom et valeur', () => {
  const text = 'env:\n  - name: DEBUG\n    value: "true"\n---\nenv:\n  - name: PASSWORD\n    value: admin\n';
  assert.deepEqual(found(text), [['DEBUG', DEBUG], ['PASSWORD', GUESS]]);
});

test('yaml, json et cors', () => {
  assert.deepEqual(found('server:\n  cors:\n    allowed_origins:\n    - "*"\n  password:\n'), [
    ['server.cors.allowed_origins', OPEN], ['server.password', EMPTY]]);
  const text = JSON.stringify({ cors: { origin: true }, db: { ssl: { rejectUnauthorized: false } }, ALLOWED_HOSTS: ['*'] });
  assert.deepEqual(found(text), [['cors.origin', OPEN], ['db.ssl.rejectUnauthorized', TLS], ['ALLOWED_HOSTS', OPEN]]);
  assert.deepEqual(found('networks:\n  backnet:\nvolumes:\n  data:\n'), []);
});

test('variable donnée deux fois et réglage attendu', () => {
  assert.deepEqual(found('PORT=80\nPORT=81'), [['PORT', TWICE]]);
  assert.deepEqual(found('PORT=80\nPORT=80'), []);
  assert.deepEqual(found('PORT=80', ['PORT', 'DATABASE_URL']), [['DATABASE_URL', ABSENT]]);
  assert.deepEqual(found('db:\n  url: postgres://db.internal/shop', ['url', 'db.url']), []);
  assert.deepEqual(checkConfig('PORT=80').skipped, [{ key: '', line: 0, reason: UNCHECKED }]);
});

test('le rapport ne recopie jamais une valeur', () => {
  const secret = 'Vq8rTz2mLp';
  const pem = '"-----BEGIN PRIVATE KEY-----\nMIIEvQIBADAN' + secret + '=\n-----END PRIVATE KEY-----"';
  for (const text of ['DB_PASSWORD=' + secret + '\nDB_PASSWORD=autre' + secret, 'DATABASE_URL=postgres://u:' + secret + '@localhost/x',
    'JWT_KEY=' + pem, 'JWT_KEY="' + secret + '\nAAAA' + secret + '=', 'password: [' + secret + '\n',
    '{"password": "' + secret, 'A=1\n' + secret]) {
    assert.ok(!JSON.stringify(checkConfig(text)).includes(secret), text);
  }
});

test('ce qui n’est pas lu est dit', () => {
  assert.deepEqual(skipped("A=1\nceci n'est pas un reglage"), [[2, UNREAD]]);
  assert.deepEqual(skipped('A=1\nB="ouvert\nDEBUG=true'), [[2, OPENED]]);
  assert.deepEqual(found('A=1\nB="ouvert\nDEBUG=true'), []);
  for (const text of ['a: [1,\n', 'Resources: !Ref Shop\n', '{"a": 1']) {
    assert.deepEqual(skipped(text), [[0, INVALID]], text);
    assert.deepEqual(found(text), [['', NOTHING]]);
  }
});

test('non vu : le code et la clé yaml écrite deux fois', () => {
  assert.deepEqual(found('A=1\nAPP_DEBUG = env("APP_DEBUG", True)'), []);
  assert.deepEqual(found('debug: true\ndebug: false\n'), []);
});

test('écart yaml : une clé on reste on en JavaScript', () => {
  assert.deepEqual(found('on:\n  password:\n'), [['on.password', EMPTY]]);
});

test('production : rien à lire n’est pas un succès', () => {
  for (const text of ['', '\n\n', '# rien\n', '{}', 'du texte simple']) assert.deepEqual(found(text), [['', NOTHING]]);
});

test('production : entrée ordinaire propre', () => {
  const text = 'APP_ENV=production\nDEBUG=false\nDATABASE_URL=postgres://shop:Vq8rTz2mLp@db.internal:5432/shop\n'
    + 'CORS_ORIGINS=https://boutique.fr\nLOG_LEVEL=info\n';
  assert.deepEqual(checkConfig(text, ['DATABASE_URL']), { ok: true, checked: 5, findings: [], skipped: [] });
  assert.equal(checkConfig('{"name": "shop", "dependencies": {"debug": "^4.3.4"}}').ok, true);
});

test('production : encodages', () => {
  assert.deepEqual(found(String.fromCharCode(0xfeff) + 'DEBUG=true\r\nPORT=80\r\n'), [['DEBUG', DEBUG]]);
  assert.deepEqual(found('NOM=Épicerie 🚀\nDEBUG=true'.normalize('NFD')), [['DEBUG', DEBUG]]);
  const nbsp = String.fromCharCode(0xa0);
  assert.deepEqual(found('A=1\nB=' + nbsp + 'changeme' + nbsp), [['B', EXAMPLE]]);
});

test('production : la limite de réglages', () => {
  assert.deepEqual(found('A=1\n'.repeat(10000)), []);
  assert.deepEqual(found('A=1\n'.repeat(10001)), [['', LIMIT]]);
});

test('production : volume et entrées hostiles', () => {
  const start = performance.now();
  assert.deepEqual(found(Array.from({ length: 9000 }, (_, i) => 'KEY_' + i + '=v' + i).join('\n')), []);
  for (const text of ['A=' + ' '.repeat(200000) + 'x', 'A=1\n' + '\n'.repeat(200000), ('A=' + VAR('x:-').slice(0, -1)).repeat(20000),
    'A=://'.repeat(20000), '#\n'.repeat(100000) + '?', '['.repeat(100000), 'a: ' + '<'.repeat(100000), 'A'.repeat(200000)]) {
    checkConfig(text);
  }
  let bomb = 'a: &a [x,x,x,x,x,x,x,x,x,x]\n';
  for (let i = 1; i < 8; i += 1) bomb += 'abcdefgh'[i] + ': &' + 'abcdefgh'[i] + ' [' + Array(10).fill('*' + 'abcdefgh'[i - 1]).join(',') + ']\n';
  assert.equal(checkConfig(bomb).ok, false);
  assert.ok(performance.now() - start < 60000);
});
