import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, MAX_PERIOD, MAX_STEPS, REPEATS, VOLATILE } from './n0.js';

// Aucun outil n'est appelé : les étapes sont des valeurs que check() lit.

const MEME = 'the same call keeps giving the same result, apart from colours, line ends and the values listed as volatile';
const SUITE = 'the same calls and results keep coming back, apart from colours, line ends and the values listed as volatile';
const PLAFOND = 'the step cap is reached';
const RIEN = 'no repeat long enough at the end of the run';
const VIDE = 'there is no step yet';
const ILLISIBLE = 'a step cannot be read';

const pas = (tool, args = null, result = '') => ({ tool, args, result });
const fois = (liste, n) => Array.from({ length: n }, () => liste).flat();
// Rejoue le travail étape par étape et rend le rang du premier arrêt.
function premierArret(etapes, fonction = check) {
  for (let rang = 1; rang <= etapes.length; rang++) {
    if (fonction(etapes.slice(0, rang)).decision === 'stop') return rang;
  }
  return null;
}
const recherche = (query, result = 'no result') => pas('search', { query }, result);
const REFORMULEES = ['refund policy', 'policy for refunds', 'refunds rules', 'how to refund', 'money back'];
const reponse = (decision, reason, cycle = null, repeats = null) => ({ decision, reason, cycle, repeats });

test('point de rupture : une recherche reformulée n’est arrêtée que par le plafond', () => {
  const etapes = Array.from({ length: MAX_STEPS }, (_, i) =>
    recherche(REFORMULEES[i % 2] + ' '.repeat(Math.floor(i / 2))));
  assert.deepEqual(check(etapes.slice(0, 2)), reponse('continue', RIEN));
  assert.equal(premierArret(etapes), 50);
  assert.equal(MAX_STEPS, 50);
  assert.equal(check(etapes).reason, PLAFOND);
  assert.equal(premierArret(REFORMULEES.map((t) => recherche(t))), null);
});

test('point de rupture : un numéro de requête dans l’erreur cache la boucle', () => {
  const etapes = ['704bb5', '76fcbc', '9a01de'].map((n) => recherche('refund policy', `503, request id req_${n}`));
  assert.equal(premierArret(etapes), null);
});

test('point de rupture : témoin, la même recherche est arrêtée à la troisième', () => {
  const etapes = fois([recherche('refund policy')], 10);
  assert.equal(premierArret(etapes), 3);
  assert.equal(REPEATS, 3);
  assert.deepEqual(check(etapes.slice(0, 3)), reponse('stop', MEME, 1, 3));
});

test('limite : une étape différente entre deux répétitions cache la boucle', () => {
  const a = recherche('refund policy');
  const b = (i) => pas('note', { n: i }, 'ok');
  assert.equal(premierArret([a, a, b(0), a, a, b(1), a, a, b(2)]), null);
});

const plafondSeul = (etapes) => ({ decision: etapes.length >= MAX_STEPS ? 'stop' : 'continue' });
const appelsSeuls = (etapes) => check(etapes.map((e) => ({ ...e, result: '' })));

test('verdict : la boucle arrêtée bien avant le plafond', () => {
  const etapes = fois([recherche('refund policy')], MAX_STEPS);
  assert.equal(premierArret(etapes, plafondSeul), 50);
  assert.equal(premierArret(etapes), 3);
});

test('verdict : une attente qui avance passe ici, pas en comparant les appels', () => {
  const etapes = [10, 40, 70, 90].map((p) => pas('job_status', { id: 7 }, `running, ${p}%`));
  assert.equal(premierArret(etapes), null);
  assert.equal(premierArret(etapes, appelsSeuls), 3);
});

test('deux échecs puis une réussite passent', () => {
  const echec = pas('fetch', { url: '/orders' }, 'timeout');
  assert.equal(premierArret([echec, echec, pas('fetch', { url: '/orders' }, '200 OK')]), null);
});

test('trois échecs identiques sont arrêtés, sauf patience déclarée', () => {
  const echec = pas('fetch', { url: '/orders' }, 'timeout');
  assert.equal(check(fois([echec], 3)).reason, MEME);
  assert.equal(check(fois([echec], 3), { patience: { fetch: 5 } }).decision, 'continue');
  assert.deepEqual(check(fois([echec], 5), { patience: { fetch: 5 } }), reponse('stop', MEME, 1, 5));
});

test('attente déclarée dans un cycle', () => {
  const tour = [pas('sleep', { s: 5 }), pas('job_status', { id: 7 }, 'pending')];
  assert.equal(check(fois(tour, 3)).reason, SUITE);
  assert.equal(premierArret(fois(tour, 10), (e) => check(e, { patience: { job_status: 30 } })), null);
});

test('un outil qui répond ok à une action répétée est arrêté sans patience', () => {
  const descente = fois([pas('scroll', { by: 'page' }, 'ok')], 4);
  assert.equal(premierArret(descente), 3);
  assert.equal(premierArret(descente, (e) => check(e, { patience: { scroll: 20 } })), null);
});

test('cycle de deux étapes : modifier puis tester', () => {
  const edit = pas('edit', { file: 'total.py' }, 'saved');
  const tour = [edit, pas('run', { cmd: 'pytest' }, '1 failed in 0.42s')];
  const autre = [edit, pas('run', { cmd: 'pytest' }, '1 failed in 0.39s')];
  const etapes = [...tour, ...autre, ...tour];
  assert.equal(premierArret(etapes), 6);
  assert.deepEqual(check(etapes), reponse('stop', SUITE, 2, 3));
});

test('limite de longueur de cycle', () => {
  const tour = (n) => Array.from({ length: n }, (_, i) => pas(`outil${i}`, {}, 'x'));
  assert.equal(MAX_PERIOD, 5);
  assert.equal(check(fois(tour(5), 3)).cycle, 5);
  assert.equal(check(fois(tour(6), 3)).decision, 'continue');
});

test('les valeurs volatiles sont effacées', () => {
  const paires = [
    ['1 failed in 0.42s', '1 failed in 12s'],
    ['duration_ms: 0.741333', 'duration_ms: 1.098846'],
    ['# duration_ms 35.317731', '# duration_ms 51.165464'],
    ['ok (1.2ms)', 'ok (3ms)'],
    ['2026-12-22 22:04:03,445 connection refused', '2026-12-22 22:04:04,592 connection refused'],
    ['2026-12-22T22:04:03Z ERROR down', '2026-12-23T01:00:00+01:00 ERROR down'],
    ['[22:04:03] ERROR down', '[22:05:41] ERROR down'],
    ['<object object at 0x79294bd8c1f0>', '<object object at 0x7d0b7c9801f0>'],
  ];
  for (const [un, autre] of paires) {
    assert.equal(check([recherche('x', un), recherche('x', autre), recherche('x', un)]).decision, 'stop', un);
  }
});

// Le même échec, à la durée près. Jest, Vitest, Mocha, Gradle, Vite, npm, curl, wget et le shell :
// formats relevés sur de vraies sorties ; les autres d'après le format de l'outil.
const MEME_ECHEC = {
  'Jest': ['Time:        0.412 s', 'Time:        0.398 s', 'Time:        0.405 s, estimated 1 s'],
  'go test': ['FAIL example.com/total 0.003s', 'FAIL example.com/total 0.002s', 'FAIL example.com/total 0.004s'],
  'go test, tabulations': ['--- FAIL: TestTotal (0.00s)\nFAIL\texample.com/total\t0.003s', '--- FAIL: TestTotal (0.01s)\nFAIL\texample.com/total\t0.012s', '--- FAIL: TestTotal (0.00s)\nFAIL\texample.com/total\t0.004s'],
  'Vitest': ['Duration  312ms', 'Duration  298ms', 'Duration  305ms'],
  'Vitest, sortie complète': [' ❯ total.test.mjs (1 test | 1 failed) 11ms\n   × total 10ms\n   Start at  22:41:00\n   Duration  466ms (transform 45%, tests 12%)', ' ❯ total.test.mjs (1 test | 1 failed) 37ms\n   × total 24ms\n   Start at  22:41:03\n   Duration  276ms (tests 44%, transform 33%)', ' ❯ total.test.mjs (1 test | 1 failed) 9ms\n   × total 8ms\n   Start at  22:41:06\n   Duration  1.20s (tests 40%, transform 30%)'],
  'RSpec': ['Finished in 0.00212 seconds', 'Finished in 0.00198 seconds', 'Finished in 0.00205 seconds'],
  'Maven': ['Time elapsed: 0.05 s', 'Time elapsed: 0.041 s', 'Time elapsed: 0.06 s'],
  'PHPUnit': ['Time: 00:00.012', 'Time: 00:00.010', 'Time: 00:00.014'],
  'curl': ['Connection timed out after 2002 milliseconds', 'Connection timed out after 2004 milliseconds', 'Connection timed out after 2002 milliseconds'],
  'Mocha': ['  1 passing (70ms)\n  1 failing', '  1 passing (65ms)\n  1 failing', '  1 passing (1s)\n  1 failing'],
  'Gradle': ['BUILD FAILED in 5s', 'BUILD FAILED in 3s', 'BUILD FAILED in 1m 2s'],
  'Cargo': ['test result: FAILED. 0 passed; 1 failed; finished in 0.00s', 'test result: FAILED. 0 passed; 1 failed; finished in 0.01s', 'test result: FAILED. 0 passed; 1 failed; finished in 0.02s'],
  'Vite': ['✓ built in 171ms', '✓ built in 75ms', '✓ built in 1.02s'],
  'npm': ['up to date in 2s', 'up to date in 1s', 'up to date in 900ms'],
  'shell': ['real\t0m0.013s', 'real\t0m0.012s', 'real\t0m1.200s'],
  'wget': ['--2026-12-22 22:41:00--  http://127.0.0.1:9/', '--2026-12-22 22:41:01--  http://127.0.0.1:9/', '--2026-12-22 22:41:02--  http://127.0.0.1:9/'],
  'valeur dans un objet': [{ exit_code: 1, duration_ms: 412, stdout: 'FAIL\n1 failed in 0.42s\n' }, { exit_code: 1, duration_ms: 398, stdout: 'FAIL\n1 failed in 0.39s\n' }, { exit_code: 1, duration_ms: 405, stdout: 'FAIL\n1 failed in 0.40s\n' }],
};

MEME_ECHEC['pytest en couleur'] = [2, 0, 9].map((n) => `\x1b[31m\x1b[1m1 failed\x1b[0m\x1b[31m in 0.4${n}s\x1b[0m`);
MEME_ECHEC['Jest, ligne d’un test'] = [3, 4, 5].map((n) => `  ✕ total (${n} ms)`);
MEME_ECHEC['Cargo dans un journal'] = [1, 2, 3].map((n) => `2026-12-22 22:04:0${n} ERROR 1 failed; finished in 0.0${n}s`);
MEME_ECHEC['unittest'] = ['0.018', '0.012', '0.018'].map((n) => `F\n======\nFAIL: test_total\n\n------\nRan 1 test in ${n}s\n\nFAILED (failures=1)\n`);
MEME_ECHEC['journal'] = [1, 2, 3].map((n) => `2026-12-22 22:04:0${n} ERROR connection refused`);
MEME_ECHEC['pytest, aucun test'] = [1, 2, 3].map((n) => `no tests ran in 0.3${n}s`);
MEME_ECHEC['pytest, sous-tests'] = [1, 2, 3].map((n) => `1 failed, 2 subtests passed in 0.1${n}s`);
MEME_ECHEC['npm, retrait'] = [2, 1, 3].map((n) => `removed 1 package, and audited 12 packages in ${n}s`);
MEME_ECHEC['npm, changement'] = [2, 1, 3].map((n) => `changed 1 package, and audited 13 packages in ${n}s`);
MEME_ECHEC['npm, installation'] = [2, 1, 3].map((n) => `added 12 packages, and audited 13 packages in ${n}s`);

// Des résultats qui avancent : aucun ne doit être pris pour une répétition.
const PROGRES = {
  'compte à rebours': ['pending, ready in 45s', 'pending, ready in 30s', 'pending, ready in 15s'],
  'date au milieu': ['importing, last row dated 2026-12-20 10:00:00', 'importing, last row dated 2026-12-21 10:00:00', 'importing, last row dated 2026-12-22 10:00:00'],
  'heure au milieu': ['copied up to 08:00:00', 'copied up to 12:00:00', 'copied up to 16:00:00'],
  'date seule': ['2026-12-20 10:00:00', '2026-12-21 10:00:00', '2026-12-22 10:00:00'],
  'ligne datée sans niveau': ['2026-12-20 10:00:00 imported', '2026-12-21 10:00:00 imported', '2026-12-22 10:00:00 imported'],
  'réessai annoncé': ['retry after 45s', 'retry after 30s', 'retry after 15s'],
  'fin annoncée': ['will be done in 45s', 'will be done in 30s', 'will be done in 15s'],
  'temps restant': ['Time remaining: 45 s', 'Time remaining: 30 s', 'Time remaining: 15 s'],
  'file d’attente': [{ id: '123e4567-e89b-12d3-a456-426614174000', state: 'open' }, { id: '123e4567-e89b-12d3-a456-426614174001', state: 'open' }, { id: '123e4567-e89b-12d3-a456-426614174002', state: 'open' }],
  'lecture en mémoire': ['read block at 0x1000', 'read block at 0x2000', 'read block at 0x3000'],
  'échecs qui diminuent': ['3 failed in 0.42s', '2 failed in 0.42s', '1 failed in 0.42s'],
  'créneaux': ['Time: 08:00', 'Time: 08:30', 'Time: 09:00'],
  'position audio': ['transcribed up to 00:01:10.500', 'transcribed up to 00:02:10.500', 'transcribed up to 00:03:10.500'],
  'copie en secondes': ['ok, 45s left', 'ok, 30s left', 'ok, 15s left'],
  'étapes finies': ['Finished step 1 in 1.2s', 'Finished step 2 in 1.1s', 'Finished step 3 in 1.3s'],
  'octets reçus': ['timed out after 2002 milliseconds with 0 bytes received', 'timed out after 2001 milliseconds with 512 bytes received', 'timed out after 2003 milliseconds with 900 bytes received'],
  'page suivante': [{ next: '?after=2026-12-20T10:00:00Z', rows: 50 }, { next: '?after=2026-12-21T10:00:00Z', rows: 50 }, { next: '?after=2026-12-22T10:00:00Z', rows: 50 }],
  'journal, étapes': ['2026-12-22 22:04:03 INFO step 1', '2026-12-22 22:04:04 INFO step 2', '2026-12-22 22:04:05 INFO step 3'],
  'température': ['21.5', '21.7', '22.0'],
  'pourcentage de déploiement': ['rollout 1 of 3 updated', 'rollout 2 of 3 updated', 'rollout 3 of 3 updated'],
  'délai mesuré': ['latency 120 ms', 'latency 80 ms', 'latency 40 ms'],
  'clé suivante': ['running, 45s remaining', 'running, 30s remaining', 'running, 15s remaining'],
};
PROGRES['file, compte à rebours'] = [45, 30, 15].map((n) => `added to queue, starts in ${n}s`);
PROGRES['prochain contrôle'] = [45, 30, 15].map((n) => `up to date, next check in ${n}s`);
PROGRES['npm, puis autre chose'] = [3, 2, 1].map((n) => `changed 3 packages, ${n} left`);
PROGRES['deux lignes'] = [45, 30, 15].map((n) => `Finished copying\nnext in ${n}.5s`);

// Le même résultat, rendu en chaîne JSON comme le font LangGraph et FastMCP, puis dans un bloc de texte.
const formesJson = (valeur) => {
  const objet = { exit_code: 1, stderr: valeur };
  return [JSON.stringify(objet), JSON.stringify(objet, null, 2), JSON.stringify([valeur]) + '\n', JSON.stringify(JSON.stringify(valeur)),
    { type: 'text', text: JSON.stringify(objet) }, JSON.stringify([{ type: 'text', text: JSON.stringify(objet) }])];
};

test('une chaîne JSON donne la même décision que le texte', () => {
  for (const [attendu, series] of [[3, MEME_ECHEC], [null, PROGRES]]) {
    for (const [nom, suite] of Object.entries(series)) {
      const formes = suite.map(formesJson);
      for (const k of formes[0].keys()) {
        assert.equal(premierArret(formes.map((f) => recherche('x', f[k]))), attendu, `${nom} ${k}`);
      }
    }
  }
  // Un nombre que sa clé nomme est effacé ; une clé, ou un grand nombre, ne l'est pas.
  assert.equal(premierArret([412, 398, 405].map((n) => recherche('x', `{"code":1,"duration_ms":${n}}`))), 3);
  assert.equal(premierArret([1, 2, 3].map((n) => recherche('x', `{"Finished in 1.${n}s":1}`))), null);
  assert.equal(premierArret([3, 4, 5].map((n) => recherche('x', `{"id":900719925474099${n}}`))), null);
});

test('un texte entre crochets qui n’est pas du JSON est lu comme un texte', () => {
  for (const suite of [[1, 2, 3].map((n) => `[22:04:0${n}] ERROR down {"code": 1}`), [1, 2, 3].map((n) => `{"a": "x\\q", 1 failed in 0.${n}s }`)]) {
    assert.equal(premierArret(suite.map((r) => recherche('x', r))), 3, suite[0]);
  }
});

test('limite : du JSON au milieu d’un texte cache la boucle', () => {
  const suite = [1, 2, 3].map((n) => `Result: {"stderr": "Ran 1 test in 0.01${n}s\\n"}`);
  assert.equal(check(suite.map((r) => recherche('x', r))).reason, RIEN);
  assert.equal(check(suite.map((r) => recherche('x', r.replace('Result: ', '')))).reason, MEME);
});

// La même valeur, avec une autre fin de ligne.
const lignes = (valeur, fin) => {
  if (typeof valeur === 'string') return `${valeur}\n`.replaceAll('\n', fin);
  if (typeof valeur !== 'object') return valeur;
  return Object.fromEntries(Object.entries(valeur).map(([nom, v]) => [nom, lignes(v, fin)]));
};

test('les fins de ligne ne changent rien', () => {
  for (const fin of ['\r\n', '\r', '\u{2028}', '\u{2029}']) {
    for (const [outil, suite] of Object.entries(MEME_ECHEC)) {
      assert.equal(premierArret(suite.map((r) => recherche('x', lignes(r, fin)))), 3, outil + JSON.stringify(fin));
    }
    for (const [cas, suite] of Object.entries(PROGRES)) {
      assert.equal(premierArret(suite.map((r) => recherche('x', lignes(r, fin)))), null, cas + JSON.stringify(fin));
    }
  }
  for (const suite of [[1, 2, 3].map((n) => `FAIL\texample.com/total\t0.00${n}s\r\n`), [3, 4, 5].map((n) => `  ✕ total (${n} ms)\r\n`),
    ['a\r\nb', 'a\nb', '\x1b[31ma\x1b[0m\nb']]) {
    assert.equal(premierArret(suite.map((r) => recherche('x', r))), 3, suite[0]);
  }
});

test('les deux langages lisent les mêmes lettres', () => {
  for (const [debut, rang] of [['é ', 3], ['🎉🎉🎉 ', 3], ['abc ', null]]) {
    assert.equal(premierArret([1, 2, 3].map((n) => recherche('x', `${debut}Finished in 1.${n}s`))), rang, debut);
  }
});

test('le même échec, à la durée près, est arrêté à la troisième', () => {
  for (const [outil, suite] of Object.entries(MEME_ECHEC)) {
    assert.equal(premierArret(suite.map((r) => recherche('x', r))), 3, outil);
    // La même sortie, rendue par un outil qui répond un objet.
    assert.equal(premierArret(suite.map((stdout) => recherche('x', { code: 1, stdout }))), 3, outil);
  }
});

test('un progrès daté ou minuté continue', () => {
  for (const [cas, suite] of Object.entries(PROGRES)) {
    assert.equal(premierArret(suite.map((r) => recherche('x', r))), null, cas);
    assert.equal(premierArret(suite.map((stdout) => recherche('x', { code: 0, stdout }))), null, cas);
  }
});

test('limite : une ligne de journal dont seule l’heure avance est arrêtée', () => {
  const etapes = [10, 11, 12].map((h) => recherche('x', `${h}:00:00 INFO row imported`));
  assert.equal(check(etapes).reason, MEME);
  assert.equal(check(etapes, { patience: { search: 20 } }).decision, 'continue');
  assert.equal(check(etapes, { volatile: VOLATILE.slice(1) }).decision, 'continue');
});

test('limite : une valeur inconnue cache la boucle, jusqu’à ce que son motif soit ajouté', () => {
  for (const [motif, suite] of [
    ['req_[0-9a-f]+', ['704bb5', '76fcbc', '9a01de'].map((n) => `503, request id req_${n}`)],
    ['("timestamp": ")[^"]+', [3, 4, 5].map((n) => `{"timestamp": "2026-12-22T22:04:0${n}Z", "error": "down"}`)],
  ]) {
    const etapes = suite.map((r) => recherche('x', r));
    assert.equal(check(etapes).reason, RIEN);
    assert.equal(check(etapes, { volatile: [...VOLATILE, motif] }).reason, MEME);
  }
  // Sans aucun motif, seule l'égalité stricte compte.
  assert.equal(check(fois([recherche('x')], 3), { volatile: [] }).reason, MEME);
});

test('les valeurs qui disent un progrès restent', () => {
  for (const suite of [['1 failed', '2 failed', '3 failed'], ['page 1', 'page 2', 'page 3'],
    ['balance 0x1f', 'balance 0x2f', 'balance 0x3f'], ['45%', '46%', '47%']]) {
    assert.equal(premierArret(suite.map((r) => recherche('x', r))), null);
  }
});

test('production : entrée vide', () => {
  for (const vide of [[], null, undefined]) assert.deepEqual(check(vide), reponse('continue', VIDE));
});

test('production : l’ordre des clés ne change pas l’appel', () => {
  const a = pas('q', { a: 1, b: 2 }, { x: 1, y: 2 });
  const b = pas('q', { b: 2, a: 1 }, { y: 2, x: 1 });
  assert.equal(check([a, b, a]).decision, 'stop');
});

test('production : encodage, une forme décomposée est un autre appel', () => {
  const etapes = ['NFC', 'NFD', 'NFC'].map((f) => recherche('café\xa0👍'.normalize(f)));
  assert.equal(premierArret(etapes), null);
  const invisibles = String.fromCharCode(0xfeff) + 'café' + String.fromCharCode(0x200b) + ' 👍';
  assert.equal(premierArret(fois([recherche(invisibles)], 3)), 3);
});

test('production : étape illisible, arrête et le dit', () => {
  const boucle = {};
  boucle.soi = boucle;
  for (const mauvais of [null, 'texte', { args: {} }, { tool: 3 }, pas('q', boucle), pas('q', 1n)]) {
    assert.deepEqual(check([mauvais, mauvais, mauvais]), reponse('stop', ILLISIBLE));
  }
});

test('production : très grande entrée', () => {
  const etapes = Array.from({ length: 100_000 }, (_, i) => pas('q', { i }, 'r'));
  const gros = pas('read', {}, ('0'.repeat(50) + ' in ' + '1'.repeat(50) + ' (').repeat(20_000));
  const debut = performance.now();
  assert.equal(check(etapes).reason, PLAFOND);
  assert.equal(check([gros, gros, gros]).reason, MEME);
  for (const hostile of ['ok '.repeat(100_000), '✓' + ' '.repeat(200_000), ' '.repeat(200_000), 'Finished in '.repeat(50_000),
    '10:00:00 '.repeat(50_000), '1'.repeat(200_000), 'Time: ' + '1'.repeat(200_000), 'added '.repeat(50_000) + ' in '.repeat(50_000)]) {
    // Trois fins différentes : l'égalité brute ne suffit pas, chaque motif est exécuté.
    for (const forme of [String, (texte) => JSON.stringify([texte])]) {
      assert.equal(check(['a', 'b', 'c'].map((n) => pas('read', {}, forme(`${hostile} fin ${n}`)))).reason, RIEN);
    }
  }
  for (const brut of ['{"' + '\\"'.repeat(100_000), '[' + '"a'.repeat(100_000), '{"a": "' + '\\\\'.repeat(100_000), '{'.repeat(200_000), '["' + 'a'.repeat(1_000_000)]) {
    assert.equal(check(['a', 'b', 'c'].map((n) => pas('read', {}, `${brut}${n}}`))).reason, RIEN);
  }
  assert.ok(performance.now() - debut < 60_000);
});

test('production : valeurs aux limites du plafond', () => {
  const etapes = Array.from({ length: MAX_STEPS }, (_, i) => pas('q', { i }));
  assert.equal(check(etapes.slice(0, -1)).decision, 'continue');
  assert.equal(check(etapes).reason, PLAFOND);
  assert.equal(check(etapes.slice(0, 2), { maxSteps: 2 }).reason, PLAFOND);
  assert.equal(check(fois([recherche('x')], 2)).decision, 'continue');
});
