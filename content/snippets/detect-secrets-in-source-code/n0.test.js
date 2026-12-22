import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HISTORY_COMMAND, MAX_CHARS, scan, scanHistory } from './n0.js';

// Every fake key is assembled here: none of them sits whole in the repository.
const AWS = 'AK' + 'IA' + 'Q7RM2XKDPL4TNV6B';
const GITHUB = 'gh' + 'p_' + 'a8Kd02LmQz7RtY4wBn6VcX1sHj3Fg5Pu9EoI';
const GITHUB_FINE = 'github' + '_pat_' + 'a8Kd02LmQz'.repeat(8);
const STRIPE = 'sk' + '_live_' + '4eC39HqLyjWDarjtT1zdp7dc';
const SLACK = 'xo' + 'xb-' + '1234567890-abcdefghij';
const GOOGLE = 'AI' + 'za' + 'SyD4e8fGh1JkLm2NoPq3RsTu5VwXy7Za9BcD';
const PEM = '-----BEGIN ' + 'RSA PRIVATE' + ' KEY-----';
const URL_WITH_PASSWORD = 'postgres://app:' + 'Tr0ub4dor' + '@db.internal:5432/shop';
const HIDDEN = '9f8a7c6b5d4e3f2a1b0c9d8e7f6a5b4c';

const rules = (text) => scan(text).map((hit) => hit.rule);

test('point de rupture : une clé sans format ni nom passe sans un mot', () => {
  assert.deepEqual(scan(`client = PaymentClient("shop-eu", "${HIDDEN}")`), []);
  // Témoin : la même valeur derrière un nom qui la désigne.
  assert.deepEqual(rules(`api_key = "${HIDDEN}"`), ['named-value']);
});

test('point de rupture : un nom de champ est pris pour un secret', () => {
  const hits = scan('{"password": "password_confirmation"}');
  assert.deepEqual(hits.map((h) => [h.rule, h.startsWith]), [['named-value', 'pas']]);
});

test('un format publié est repéré une seule fois', () => {
  for (const [line, rule] of [
    [`AWS_ACCESS_KEY_ID = "${AWS}"`, 'aws-access-key-id'],
    [`clone with ${GITHUB} today`, 'github-token'],
    [GITHUB_FINE, 'github-token'],
    [`stripe.api_key = "${STRIPE}"`, 'stripe-live-key'],
    [SLACK, 'slack-token'],
    [GOOGLE, 'google-api-key'],
    [PEM, 'private-key'],
    [`DATABASE_URL = "${URL_WITH_PASSWORD}"`, 'password-in-url'],
  ]) assert.deepEqual(rules(line), [rule], rule);
});

test('un mot de passe choisi par une personne est repéré par son nom', () => {
  for (const line of ['DB_PASSWORD=Soleil2024!', 'password = "Soleil2024!"', '  password: Soleil2024!',
    'export API_TOKEN=Soleil2024!', "'secret' => 'Soleil2024!'", 'mot_de_passe = "Soleil2024!"',
    'config["password"] = "Soleil2024!"',
    'password: str = "Soleil2024!"', "const apiToken: string = 'Soleil2024!'",
    'password := "Soleil2024!"', 'if password == "Soleil2024!":', 'SECRET_KEY = "django-insecure-k3j9#v2m!x8q"']) {
    assert.deepEqual(rules(line), ['named-value'], line);
  }
});

// Le mot de passe est inventé ; les écritures viennent de la relecture du 22 décembre 2026.
const ECRITURES = [
  'DB_PASSWORD=Marseille13!',
  '      - DB_PASSWORD=Marseille13!',
  '      - "DB_PASSWORD=Marseille13!"',
  '      DB_PASSWORD: Marseille13!',
  'ENV DB_PASSWORD=Marseille13!',
  'ENV APP_ENV=prod DB_PASSWORD=Marseille13! \\',
  'DB_PASSWORD=Marseille13! # base de prod',
  'DB_PASSWORD=Marseille13! # base de prod\r',
  '  password: Marseille13!   # prod',
  'docker run -e MYSQL_ROOT_PASSWORD=Marseille13! mysql',
  'mysql --password=Marseille13!',
  "define('DB_PASSWORD', 'Marseille13!');",
  "define( 'DB_PASSWORD', 'Mars(13)eille' );",
  'os.environ.get("DB_PASSWORD", "Marseille13!")',
  'const password = `Marseille13!`;',
  'DB_PASS=Marseille13!',
  '"Default": "Server=db;User Id=app;Password=Marseille13!;Encrypt=True"',
  'Authorization: Bearer q7Zk2Lm9Xw4Rt6Yp1Vb8Nc3',
];

test('un mot de passe nommé est repéré dans les écritures courantes', () => {
  for (const line of ECRITURES) {
    const start = line.includes('Bearer') ? 'q7Z' : 'Mar';
    assert.deepEqual(scan(line).map((h) => [h.rule, h.startsWith]), [['named-value', start]], line);
  }
});

test("un jeton connu derrière Bearer n'est signalé qu'une fois", () => {
  assert.deepEqual(rules(`Authorization: Bearer ${GITHUB}`), ['github-token']);
});

test('limite : ce que la règle sur les noms ne voit pas', () => {
  for (const line of ['password=${DB_PASSWORD:-Marseille13!}', 'DB_PASSWORD=Mars(13)eille', 'DB_PASSWORD=Marseille',
    "define('DB_PASSWORD', 'Marseille');", 'DB_PASSWORD_PROD=Marseille13!',
    'mysql --password Marseille13!', 'ENV DB_PASSWORD Marseille13!', 'mysql -pMarseille13!',
    '<password>Marseille13!</password>', '- name: DB_PASSWORD\n  value: Marseille13!']) {
    assert.deepEqual(scan(line), [], line);
  }
});

test('entrées ordinaires : des noms de variables ne sont pas des valeurs', () => {
  for (const line of ['connect(user=user1, password=cfg.db1, timeout=3)', 'connect(password=cfg.db1)',
    'token = tokens2 if ok else other', 'if token==expected1 :', 'compass=north12', 'bypass: rule123',
    "['password', 'password2']", "t('password', 'Password')", 'Bearer authentication-is-required-here',
    'token = "user-${id}"']) {
    assert.deepEqual(scan(line), [], line);
  }
});

test('le rapport ne recopie pas la valeur', () => {
  const report = JSON.stringify(scan(`a = "${GITHUB}"\npassword = "Soleil2024!"`));
  assert.ok(!report.includes(GITHUB) && !report.includes('Soleil2024!'));
  assert.deepEqual(scan('DB_PASSWORD=Soleil2024!'), [{ line: 1, rule: 'named-value', startsWith: 'Sol' }]);
});

const entropy = (value) => [...new Set(value)].reduce((sum, c) => {
  const p = [...value].filter((other) => other === c).length / value.length;
  return sum - p * Math.log2(p);
}, 0);

test("aucun seuil d'entropie ne sépare le mot de passe de l'anodin", () => {
  const commit = 'e68afa0b4c5d9e1f2a3b4c5d6e7f8091a2b3c4d5';
  assert.ok(entropy('Soleil2024!') < entropy(commit) && entropy(commit) < entropy(GITHUB));
  assert.deepEqual(scan(`rev = "${commit}"`), []);
});

test('entrées ordinaires : du code qui lit ses secrets ailleurs', () => {
  for (const line of ['token = request.headers.get("Authorization")', 'password = form.cleaned_data["password"]',
    'API_KEY = os.environ["API_KEY"]', 'TOKEN_URL = "https://auth.example.org/oauth/token"',
    'PASSWORD_FIELD = "password"', 'input.type = "password"', 'secret_name = "prod/db/credentials"',
    'password: ${DB_PASSWORD}', 'password = "<your-password>"', 'token: "{{ vault_token }}"',
    'integrity="sha384-oqVuAfXRKap7fdgcCY5uykM6+R9GqQ8K/uxy9rx7HNQlGYl1kPzQho1wx4JwY8wC"']) {
    assert.deepEqual(scan(line), [], line);
  }
});

test("limite : six caractères, un chiffre, pas d'espace", () => {
  assert.deepEqual(rules('password = "abc12"'), []);
  assert.deepEqual(rules('password = "abc123"'), ['named-value']);
  assert.deepEqual(rules('password: motdepasse'), []);
  assert.deepEqual(rules('password: motdepasse1'), ['named-value']);
  assert.deepEqual(rules('password = "correct horse battery"'), []);
  assert.deepEqual(rules('      POSTGRES_PASSWORD: example'), []);
});

test('limite de taille', () => {
  assert.deepEqual(scan('a'.repeat(MAX_CHARS)), []);
  assert.throws(() => scan('a'.repeat(MAX_CHARS + 1)), RangeError);
  assert.throws(() => scanHistory('a'.repeat(MAX_CHARS + 1)), RangeError);
});

test('production : entrée vide', () => {
  assert.deepEqual(scan(''), []);
  assert.deepEqual(scanHistory(''), []);
});

test('production : entrée énorme et hostile', () => {
  const start = performance.now();
  for (const text of ['x = compute(y)\n'.repeat(100_000), 'password' + ' '.repeat(200_000),
    'token=' + 'a'.repeat(200_000), ' '.repeat(200_000) + 'x', '://'.repeat(50_000),
    'password_'.repeat(30_000), '('.repeat(200_000), "('password'".repeat(20_000),
    'token=a1'.repeat(25_000), 'Bearer '.repeat(30_000), 'password: abc123' + ' '.repeat(200_000) + 'x', '-----BEGIN '.repeat(20_000)]) scan(text);
  assert.ok(performance.now() - start < 60_000);
});

test('production : encodages inattendus', () => {
  const bom = String.fromCharCode(0xfeff);
  const nbsp = String.fromCharCode(0xa0);
  assert.deepEqual(rules(bom + 'DB_PASSWORD=Soleil2024!\r\n'), ['named-value']);
  assert.deepEqual(rules(`password${nbsp}=${nbsp}"Soleil2024!"`), ['named-value']);
  assert.deepEqual(rules('mdp = "été-🔑-2024"'), ['named-value']);
  const utf16 = readUtf16AsUtf8(bom + 'DB_PASSWORD=Soleil2024!\r\n');
  assert.deepEqual(rules(utf16), ['named-value']);
});

/** What reading a UTF-16 file as UTF-8 gives: two replacement marks, then a NUL after each letter. */
function readUtf16AsUtf8(text) {
  const bytes = new Uint8Array([...text].flatMap((c) => [c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8]));
  return new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes);
}

const ENV = {
  ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.org',
  GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.org',
};
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8', stdio: 'pipe' });
const history = (cwd) => git(cwd, ...HISTORY_COMMAND.split(' ').slice(1));

function commit(repo, name, content, message = 'change') {
  writeFileSync(join(repo, name), content);
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', message);
  return git(repo, 'rev-parse', 'HEAD').trim();
}

function withRepo(body) {
  const repo = mkdtempSync(join(tmpdir(), 'n0-'));
  try {
    git(repo, 'init', '-q', '-b', 'main');
    body(repo);
  } finally {
    rmSync(repo, { recursive: true, force: true });
  }
}

test("une clé retirée reste dans l'historique", () => withRepo((repo) => {
  const added = commit(repo, 'réglages.py', `import os\nSTRIPE = "${STRIPE}"\n`);
  commit(repo, 'réglages.py', 'import os\nSTRIPE = os.environ["STRIPE"]\n');
  assert.deepEqual(scan(readFileSync(join(repo, 'réglages.py'), 'utf8')), []);
  assert.deepEqual(scanHistory(history(repo)), [
    { commit: added, path: 'réglages.py', line: 2, rule: 'stripe-live-key', startsWith: 'sk_' },
  ]);
}));

test('une clé posée en résolvant une fusion est lue', () => withRepo((repo) => {
  commit(repo, 'a.py', 'x = 1\n');
  git(repo, 'checkout', '-q', '-b', 'other');
  commit(repo, 'b.py', 'y = 1\n');
  git(repo, 'checkout', '-q', 'main');
  commit(repo, 'c.py', 'z = 1\n');
  git(repo, 'merge', '-q', '--no-commit', 'other');
  const merged = commit(repo, 'd.py', `t = "${GITHUB}"\n`);
  const found = scanHistory(history(repo));
  assert.ok(found.length > 0 && found.every((h) => h.commit === merged && h.path === 'd.py'));
}));

test('une autre branche et un fichier en UTF-16 sont lus', () => withRepo((repo) => {
  commit(repo, 'a.py', 'x = 1\n');
  git(repo, 'checkout', '-q', '-b', 'other');
  commit(repo, 'env.ps1', Buffer.from(String.fromCharCode(0xfeff) + 'DB_PASSWORD=Soleil2024!\r\n', 'utf16le'));
  git(repo, 'checkout', '-q', 'main');
  assert.deepEqual(scanHistory(history(repo)).map((h) => [h.path, h.rule]), [['env.ps1', 'named-value']]);
}));

test("le message d'un commit n'est pas lu", () => withRepo((repo) => {
  commit(repo, 'a.py', 'x = 1\n', `try ${GITHUB}`);
  assert.deepEqual(scanHistory(history(repo)), []);
}));
