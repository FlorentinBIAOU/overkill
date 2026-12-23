import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, RULES } from './n0.js';
import { decide, train } from './n1.js';

const FEATURES = ['cards_on_account', 'accounts_on_card', 'declines_on_card', 'declined_cards_on_ip', 'amount_ratio', 'new_account'];
// Boutique inventée : les parts de chaque profil sont des choix, pas des mesures.
const SIZE = 20_000;
const named = (values) => Object.fromEntries(FEATURES.map((name, i) => [name, values[i]]));

/** Même tirage que dans le test Python, au bit près. */
function random(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1) >>> 0;
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shop(seed) {
  const draw = random(seed);
  const pick = (low, high) => low + Math.floor(draw() * (high - low + 1));
  return Array.from({ length: SIZE }, () => {
    const [fraud, kind, cube, isNew] = [draw() < 0.006, draw(), draw(), Number(draw() < 0.4)];
    const ratio = 0.2 + 5 * cube * cube * cube;
    const is = (name, ...values) => ({ fraud, kind: name, order: named(values) });
    if (fraud && kind < 0.4) return is('card tester', pick(4, 9), 1, pick(0, 2), pick(3, 9), 0.2, 1);
    if (fraud && kind < 0.7) return is('a few cards', pick(2, 3), pick(1, 2), pick(1, 3), pick(1, 4), 1.5 + ratio, 1);
    if (fraud) return is('first time', 1, 1, 0, 0, 1.5 + ratio, 1);
    if (kind < 0.8) return is('plain', 1, 1, 0, 0, ratio, isNew);
    if (kind < 0.87) return is('mistyped', pick(1, 2), 1, pick(1, 3), pick(1, 2), ratio, isNew);
    if (kind < 0.9) return is('family', 1, 2, 0, 0, ratio, isNew);
    if (kind < 0.96) return is('shared address', 1, 1, 0, pick(1, 6), ratio, isNew);
    if (kind < 0.998) return is('gift', 1, 1, 0, 0, 1.5 + ratio, 1);
    return is('phone orders', pick(4, 6), 1, 0, 0, ratio, 0);
  });
}

// Limite d'adresse relevée de 5 à 7, les trois autres inchangées.
const RAISED = [...RULES.slice(0, 3), [...RULES[3].slice(0, 4), 7]];

/** Rejoue N0 sur des tentatives qui donnent ces quatre comptes. */
function byCounts(o, rules = RULES) {
  const me = { card: 'fp', email: 'me@shop.example', ip: '203.0.113.7', declined: false, at: 900 };
  const many = (n, make) => Array.from({ length: n }, (_, k) => ({ ...me, ...make(k) }));
  return check(me, [
    ...many(o.cards_on_account - 1, (k) => ({ card: `c${k}`, ip: '198.51.100.9' })),
    ...many(o.accounts_on_card - 1, (k) => ({ email: `p${k}@shop.example` })),
    ...many(o.declines_on_card, (k) => ({ at: 901 + k, ip: '198.51.100.7', declined: true })),
    ...many(o.declined_cards_on_ip, (k) => ({ card: `d${k}`, email: `q${k}@shop.example`, declined: true })),
  ], 1000, rules).status;
}

/** Montant perdu et frais de litige, en centimes inventés. */
const loss = (o) => Math.round(6000 * o.amount_ratio) + 1500;
const COST = 500;
const LEARNT = shop(1);
const LATER = shop(2);
const fit = (rows) => train(rows.map((r) => r.order), rows.map((r) => r.fraud));
const MODEL = fit(LEARNT);
const order = (cards = 1, accounts = 1, declines = 0, onIp = 0, ratio = 1, isNew = 0) => named([cards, accounts, declines, onIp, ratio, isNew]);
const verdict = (model, o) => decide(model, o, loss(o), COST).status;

/** [fraudes arrêtées, acheteurs honnêtes dérangés] sur les commandes suivantes. */
function flagged(status) {
  const hits = LATER.filter((r) => status(r.order) === 'verify');
  const frauds = hits.filter((r) => r.fraud).length;
  return [frauds, hits.length - frauds];
}

test('cas nominal : un essai de cartes, et un client habituel', () => {
  assert.equal(decide(MODEL, order(6, 1, 1, 6, 0.2, 1), 2700, COST).status, 'verify');
  assert.equal(decide(MODEL, order(), 7500, COST).status, 'no-signal');
});

test('verdict : N0 et N1 sur la boutique inventée, 20 000 commandes et 131 fraudes', () => {
  assert.deepEqual([LATER.length, LATER.filter((r) => r.fraud).length, LEARNT.filter((r) => r.fraud).length], [20_000, 131, 95]);
  assert.deepEqual(flagged((o) => byCounts(o)), [54, 407]);
  assert.deepEqual(flagged((o) => verdict(MODEL, o)), [93, 189]);
});

test('verdict : ce que coûte chaque niveau sur la boutique inventée', () => {
  // À 500 par acheteur dérangé, N0 coûte plus que ne rien faire ; il devient rentable à 358.
  const counted = new Set(LATER.filter((r) => byCounts(r.order) === 'verify'));
  const cost = (stops, bother) => LATER.reduce((sum, r) => sum + (stops(r) ? (r.fraud ? 0 : bother) : (r.fraud ? loss(r.order) : 0)), 0);
  const costs = (bother) => [
    cost(() => false, bother),
    cost((r) => counted.has(r), bother),
    cost((r) => decide(MODEL, r.order, loss(r.order), bother).status === 'verify', bother),
  ];
  assert.deepEqual(costs(COST), [1778123, 1835823, 838364]);
  assert.ok(costs(358)[1] < 1778123 && 1778123 < costs(359)[1]);
  // Chaque essai de cartes arrêté évite 2 700 ; N1 revient moins cher que N0 à chaque coût essayé.
  assert.ok([...counted].filter((r) => r.fraud).every((r) => loss(r.order) === 2700));
  for (const bother of [50, 100, 200, 358, 500, 1000, 2000]) {
    const [nothing, byRules, byModel] = costs(bother);
    assert.ok(byModel < byRules && byModel < nothing);
  }
  assert.equal([...counted].filter((r) => r.kind === 'shared address').length, 373);
});

test('verdict : la limite d’adresse à 7 rend N0 rentable sur cette boutique', () => {
  // Mêmes 54 fraudes, 34 acheteurs dérangés au lieu de 407, 1 649 323 au lieu de 1 835 823.
  const before = LATER.filter((r) => r.fraud && byCounts(r.order) === 'verify');
  const stopped = new Set(LATER.filter((r) => byCounts(r.order, RAISED) === 'verify'));
  assert.deepEqual([...stopped].filter((r) => r.fraud), before);
  assert.deepEqual([before.length, stopped.size - before.length], [54, 34]);
  const cost = (stops, bother) => LATER.reduce((sum, r) => sum + (stops(r) ? (r.fraud ? 0 : bother) : (r.fraud ? loss(r.order) : 0)), 0);
  const costs = (bother) => [
    cost((r) => stopped.has(r), bother),
    cost((r) => decide(MODEL, r.order, loss(r.order), bother).status === 'verify', bother),
  ];
  assert.deepEqual(costs(COST), [1649323, 838364]);
  // N1 revient moins cher que N0 ainsi réglé, à chaque coût essayé.
  for (const bother of [50, 100, 200, 358, 500, 1000, 2000]) {
    const [byRules, byModel] = costs(bother);
    assert.ok(byModel < byRules);
  }
  // Pourquoi 7 convient ici : l'adresse partagée la plus chargée porte 6 cartes refusées.
  const shared = LATER.filter((r) => r.kind === 'shared address').map((r) => r.order.declined_cards_on_ip);
  assert.equal(Math.max(...shared), 6);
});

test('verdict : un compte ancien détourné, N0 le voit, N1 non', () => {
  // Toutes les fraudes apprises venaient de comptes neufs.
  assert.ok(LEARNT.filter((r) => r.fraud).every((r) => r.order.new_account));
  const hijacked = order(6, 1, 0, 5, 0.2, 0);
  assert.equal(byCounts(hijacked), 'verify');
  assert.equal(verdict(MODEL, hijacked), 'no-signal');
  // Témoin : la même commande depuis un compte neuf est vue par les deux.
  assert.equal(verdict(MODEL, { ...hijacked, new_account: 1 }), 'verify');
});

test('point de rupture : la carte volée et le cadeau ont le même score', () => {
  // Mêmes six nombres : 3 fraudes sur 41 arrêtées, et 7 cadeaux sur 689 avec elles.
  const both = ['first time', 'gift'].map((kind) => LATER.filter((r) => r.kind === kind).map((r) => r.order));
  const stopped = (o) => verdict(MODEL, o) === 'verify';
  assert.deepEqual(both.map((list) => [list.length, list.filter(stopped).length]), [[41, 3], [689, 7]]);
  // Seul le montant décide, au même endroit pour les deux.
  const ratios = (keep) => both.flat().filter((o) => stopped(o) === keep).map((o) => o.amount_ratio);
  assert.ok(Math.max(...ratios(false)) < Math.min(...ratios(true)));
  // Témoin : les fraudes qui laissent des comptes sont arrêtées.
  assert.ok(LATER.filter((r) => r.kind === 'card tester').every((r) => verdict(MODEL, r.order) === 'verify'));
});

test('ne rien signaler a presque toujours raison', () => {
  assert.equal(LATER.filter((r) => !r.fraud).length / SIZE, 0.99345);
});

test('les scores sont des probabilités, et l’équilibrage les gonfle', () => {
  const expected = (model) => LEARNT.reduce((sum, r) => sum + decide(model, r.order, 1, 1).probability, 0);
  assert.ok(Math.abs(expected(MODEL) - 95) < 0.01);
  // Répéter chaque fraude jusqu'à peser autant que les commandes honnêtes.
  const repeat = Math.round((SIZE - 95) / 95);
  const balanced = fit([...LEARNT, ...Array(repeat - 1).fill(LEARNT.filter((r) => r.fraud)).flat()]);
  assert.ok(expected(balanced) > 10 * 95);
  assert.ok(flagged((o) => verdict(balanced, o))[1] > 10 * flagged((o) => verdict(MODEL, o))[1]);
});

test('le seuil suit les deux coûts', () => {
  const doubtful = order(2, 1, 1, 1, 2, 1);
  const p = decide(MODEL, doubtful, 1, 1).probability;
  const limit = (p / (1 - p)) * 10_000;
  assert.equal(decide(MODEL, doubtful, 10_000, Math.floor(limit)).status, 'verify');
  assert.equal(decide(MODEL, doubtful, 10_000, Math.ceil(limit)).status, 'no-signal');
});

test('parité : les mêmes probabilités dans les deux langages', () => {
  const cases = [order(), order(6, 1, 1, 6, 0.2, 1), order(2, 2, 3, 1, 3, 1), order(1, 1, 0, 0, 4, 1)];
  cases.forEach((o, i) => assert.ok(Math.abs(decide(MODEL, o, 1, 1).probability - PARITY[i]) < 1e-6));
});

const PARITY = [1.48e-06, 0.97912803, 0.28689543, 0.00685771];

test('production : une commande illisible n’est pas notée', () => {
  const unscored = { status: 'not-scored', probability: null };
  for (const bad of [null, undefined, '3', -1, NaN, Infinity]) {
    assert.deepEqual(decide(MODEL, { ...order(), amount_ratio: bad }, 7500, COST), unscored);
  }
  assert.deepEqual(decide(MODEL, {}, 7500, COST), unscored);
  for (const amounts of [[0, COST], [-1, COST], [7500, 0], [NaN, COST], [7500, NaN]]) {
    assert.deepEqual(decide(MODEL, order(), ...amounts), unscored);
  }
  // Un montant absent ou en texte, une commande absente : rien ne lève, rien n'est noté.
  for (const bad of [null, undefined, '7500', true, [7500], Infinity, 7500n]) {
    assert.deepEqual(decide(MODEL, order(), bad, COST), unscored);
    assert.deepEqual(decide(MODEL, order(), 7500, bad), unscored);
  }
  for (const bad of [null, undefined, 'commande', 7, []]) assert.deepEqual(decide(MODEL, bad, 7500, COST), unscored);
  // Témoins : des montants à virgule sont notés.
  assert.equal(decide(MODEL, order(), 7500.5, 0.5).status, 'no-signal');
});

test('production : l’entraînement refuse ce qui ne suffit pas', () => {
  const batch = (frauds, honest) => [
    ...Array(frauds).fill({ fraud: true, order: order(5, 1, 0, 0, 1, 1) }),
    ...Array(honest).fill({ fraud: false, order: order() }),
  ];
  for (const [frauds, honest] of [[0, 0], [49, 1000], [1000, 49], [0, 1000]]) {
    assert.throws(() => fit(batch(frauds, honest)), { message: 'too few frauds, or too few honest orders, to train on' });
  }
  assert.equal(decide(fit(batch(50, 1000)), order(5, 1, 0, 0, 1, 1), 7500, COST).status, 'verify');
  for (const [orders, frauds] of [[[order()], []], [[{}], [false]]]) {
    assert.throws(() => train(orders, frauds), { message: 'every order needs a label and six non-negative numbers' });
  }
});

test('production : valeurs extrêmes et durée', () => {
  const start = performance.now();
  fit(LATER);
  const { probability } = decide(MODEL, order(1e9, 1e9, 1e9, 1e9, 1e9, 1), 7500, COST);
  assert.ok(probability >= 0 && probability <= 1);
  assert.ok(performance.now() - start < 60_000);
});
