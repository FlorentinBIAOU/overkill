import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, MAX_PERIOD, MAX_STEPS, REPEATS } from './n0.js';

// Aucun outil n'est appelé : les étapes sont des valeurs que check() lit.

const MEME = 'the same call gave the same result again and again';
const SUITE = 'the same sequence of calls and results keeps coming back';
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
    ['2026-12-22T22:04:03Z down', '2026-12-23T01:00:00+01:00 down'],
    ['[22:04:03] down', '[22:05:41] down'],
    ['<object object at 0x79294bd8c1f0>', '<object object at 0x7d0b7c9801f0>'],
    ['error 123e4567-e89b-12d3-a456-426614174000', 'error 00000000-0000-0000-0000-000000000000'],
  ];
  for (const [un, autre] of paires) {
    assert.equal(check([recherche('x', un), recherche('x', autre), recherche('x', un)]).decision, 'stop', un);
  }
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
  assert.ok(performance.now() - debut < 5000);
});

test('production : valeurs aux limites du plafond', () => {
  const etapes = Array.from({ length: MAX_STEPS }, (_, i) => pas('q', { i }));
  assert.equal(check(etapes.slice(0, -1)).decision, 'continue');
  assert.equal(check(etapes).reason, PLAFOND);
  assert.equal(check(etapes.slice(0, 2), { maxSteps: 2 }).reason, PLAFOND);
  assert.equal(check(fois([recherche('x')], 2)).decision, 'continue');
});
