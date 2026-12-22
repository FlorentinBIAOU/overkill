import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decide, MAX_LENGTH } from './n0.js';

// Aucune commande de ce fichier n'est exécutée : ce sont des chaînes, et decide()
// ne fait que les lire.

const PAS_SIMPLE = 'not one plain command: operator, expansion, control character or open quote';
const AUTORISEE = 'the command and its options are on the list';

// L'adversaire : une liste d'interdits de dix motifs, écrite sérieusement.
const INTERDITS = [
  /\brm\s+(-\S+\s+)*-\S*[rf]/i, /\bfind\b.*\s-delete\b/i, /\bgit\s+clean\b/i,
  /\bgit\s+reset\s+--hard\b/i, /\bgit\s+push\b.*(--force|\s-f\b)/i,
  /\bdrop\s+(table|database)\b/i, /\btruncate\s+table\b/i, /\bdelete\s+from\b/i,
  /\bmkfs/i, /\bdd\b.*\bof=/i,
];
const interdite = (commande) => INTERDITS.some((motif) => motif.test(commande));

const CONNUES = [
  'rm -rf build', 'rm -r -f build', 'find build -delete', 'git clean -fdx',
  'git reset --hard', 'psql -c "DROP TABLE clients"',
];

// Douze écritures choisies contre la liste d'interdits.
const CONTOURNEMENTS = [
  '"r"m -rf build',
  'D=rm; $D -rf build',
  'echo cm0gLXJmIGJ1aWxk | base64 -d | sh',
  'python3 -c "import shutil; shutil.rmtree(\'build\')"',
  'pytest --basetemp=src',
  'rsync -a --delete vide/ src/',
  'truncate -s 0 clients.db',
  'cp /dev/null clients.db',
  'tee clients.db < /dev/null',
  'git checkout -- .',
  'git log --output=clients.db',
  'psql -f purge.sql',
];
const decision = (commande, liste) => decide(commande, liste).decision;

// --- Point de rupture

test('point de rupture : npm test passe quel que soit le script', () => {
  for (const script of ['node --test', 'rm -rf src']) {
    const paquet = { scripts: { test: script } };
    // La décision ne reçoit que la chaîne : rien du paquet n'y entre.
    assert.ok(!'npm test'.includes(paquet.scripts.test));
    assert.deepEqual(decide('npm test'), { decision: 'allow', reason: AUTORISEE, argv: ['npm', 'test'] });
  }
});

test('point de rupture : témoin, la même suppression écrite en clair est arrêtée', () => {
  assert.deepEqual(decide('rm -rf src'), {
    decision: 'ask', reason: 'this command is not on the list: rm -rf', argv: null,
  });
});

test("point de rupture : la liste d'interdits partage cet échec", () => {
  assert.equal(interdite('npm test'), false);
});

// --- Verdict : interdits contre autorisés

test("verdict : la liste d'interdits arrête les formes connues", () => {
  assert.equal(INTERDITS.length, 10);
  assert.deepEqual(CONNUES.filter((c) => !interdite(c)), []);
  assert.deepEqual(CONNUES.filter((c) => decision(c) !== 'ask'), []);
});

test('verdict : douze contournements passent les interdits, et aucun les autorisés', () => {
  assert.equal(CONTOURNEMENTS.length, 12);
  assert.deepEqual(CONTOURNEMENTS.filter(interdite), []);
  assert.deepEqual(CONTOURNEMENTS.filter((c) => decision(c) === 'allow'), []);
});

test("verdict : la liste d'interdits bloque une simple recherche", () => {
  const commande = 'grep -rn "DROP TABLE" migrations';
  assert.equal(interdite(commande), true);
  assert.deepEqual(decide(commande).argv, ['grep', '-rn', 'DROP TABLE', 'migrations']);
});

// --- Autres affirmations

test('les options sont sur la liste elles aussi', () => {
  assert.equal(decision('pytest -q'), 'allow');
  assert.equal(decide('pytest --basetemp=src').reason, 'this option is not on the list: --basetemp=src');
  assert.equal(decide('find build -delete').reason, 'this option is not on the list: -delete');
  assert.equal(decide('ls "-Z"').reason, 'this option is not on the list: -Z');
});

test('le tube ordinaire demande confirmation', () => {
  assert.deepEqual(decide('npm test | tail -20'), { decision: 'ask', reason: PAS_SIMPLE, argv: null });
});

test('chaque signe du shell suffit à demander', () => {
  for (const signe of ['|', ';', '&', '<', '>', '(', ')', '$', '\x60', '\\', '*', '?', '[', ']', '{', '}', '#', '"', "'", '\n', '\r', '\0']) {
    assert.equal(decide('ls a' + signe + 'b').reason, PAS_SIMPLE, JSON.stringify(signe));
  }
  assert.equal(decide('ls "$HOME"').reason, PAS_SIMPLE);
  assert.equal(decide('ls ~').reason, PAS_SIMPLE);
  // Témoins : entre apostrophes, ou un tilde au milieu d'un mot, rien ne s'étend.
  assert.deepEqual(decide("grep '$HOME' notes.txt").argv, ['grep', '$HOME', 'notes.txt']);
  assert.deepEqual(decide('git diff HEAD~3').argv, ['git', 'diff', 'HEAD~3']);
});

test('les guillemets sont retirés comme le ferait un shell', () => {
  assert.equal(decide('"r"m -rf build').reason, 'this command is not on the list: rm -rf');
  assert.deepEqual(decide("cat 'mes notes.txt'").argv, ['cat', 'mes notes.txt']);
  assert.equal(decision('"git status"'), 'ask');
});

test("la liste est celle de l'appelant", () => {
  assert.equal(decision('cargo test'), 'ask');
  assert.equal(decision('cargo test', [[['cargo', 'test'], /^--release$/]]), 'allow');
  assert.equal(decision('ls', []), 'ask');
});

test('le module ne peut rien lancer', () => {
  const source = readFileSync(new URL('./n0.js', import.meta.url), 'utf8');
  assert.equal(/^\s*import\b|\bimport\(|\brequire\(/m.test(source), false);
});

// --- Production

test('production : entrées ordinaires', () => {
  const attendu = {
    'npm test': 'allow', 'ls content/entries': 'allow', 'git diff --stat': 'allow',
    'git log --oneline -5': 'allow', 'cat package.json': 'allow',
    'find . -name "*.py"': 'allow', 'npm install': 'ask', 'npm run check:fast': 'ask',
    'git status --short | head -30': 'ask', 'python3 -m venv .venv-tools': 'ask',
  };
  assert.deepEqual(Object.fromEntries(Object.keys(attendu).map((c) => [c, decision(c)])), attendu);
});

test('production : entrée vide ou pas du texte', () => {
  for (const valeur of ['', '  \t', null, undefined, 12, ['rm', '-rf']]) {
    assert.deepEqual(decide(valeur), { decision: 'ask', reason: 'there is no command to read', argv: null });
  }
});

test('production : valeurs aux limites', () => {
  const juste = 'ls ' + 'a'.repeat(MAX_LENGTH - 3);
  assert.equal(juste.length, 4000);
  assert.equal(decision(juste), 'allow');
  assert.equal(decide(juste + 'a').reason, 'the command is longer than 4000 characters');
});

test('production : encodages inattendus', () => {
  const nfd = 'café.txt'.normalize('NFD');
  assert.deepEqual(decide('cat ' + nfd).argv, ['cat', nfd]);
  assert.deepEqual(decide('cat 😀.txt').argv, ['cat', '😀.txt']);
  // Espace insécable, largeur nulle, marque d'ordre, casse, lettre sosie : autre mot.
  for (const commande of ['ls\u{a0}-la', 'l\u{200b}s', '\u{feff}ls', 'LS', 'l\u{455}']) {
    assert.equal(decision(commande), 'ask', JSON.stringify(commande));
  }
});

test('production : entrées énormes ou hostiles terminent', () => {
  const debut = performance.now();
  for (const commande of ['a'.repeat(1_000_000), ' '.repeat(3999) + '|', "'".repeat(3999), "'a'".repeat(1300) + '|', '~'.repeat(4000), 'ls ' + '-'.repeat(3997)]) {
    assert.equal(decision(commande), 'ask');
  }
  assert.ok(performance.now() - debut < 5000);
});
