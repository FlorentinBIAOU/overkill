import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkStock } from './n0.js';

const dayOf = (i) => new Date(Date.UTC(2026, 9, 1) + i * 864e5).toISOString().slice(0, 10);
const history = (sold, left = 50) => sold.map((s, i) => ({ day: dayOf(i), sold: s, left: Array.isArray(left) ? left[i] : left }));
const cycle = (pattern, n = 56) => Array.from({ length: n }, (_, i) => pattern[i % pattern.length]);
const flat = (n = 56) => history(cycle([3], n));
const BREAD = history(cycle([4, 5, 3, 6, 4, 7, 0]));
const emptyOn = (stock, daily) => Math.ceil(stock / daily);

function noise(seed) {
  let state = seed;
  return () => (state = (state * 48271) % 2147483647);
}
const sum = (v) => v.reduce((a, b) => a + b, 0);
/** La droite des moindres carrés, prolongée de sept jours : le niveau N1 écarté. */
function trendWeek(y) {
  const mx = (y.length - 1) / 2;
  const my = sum(y) / y.length;
  const slope = sum(y.map((v, i) => (i - mx) * (v - my))) / sum(y.map((_, i) => (i - mx) ** 2));
  return sum(Array.from({ length: 7 }, (_, d) => my + slope * (y.length + d - mx)));
}
const meanWeek = (y) => (7 * sum(y)) / y.length;
const see = (...args) => { const r = checkStock(...args); return [r.status, r.reason]; };

test('point de rupture : la demande monte demain, le code répond « ok »', () => {
  const r = checkStock(flat(), 40, [7]);
  assert.deepEqual([r.status, r.rate, r.reorder_point, r.cover_days], ['ok', 3, 21, 13.3]);
  assert.equal(emptyOn(40, 10), 4); // canicule : vide le quatrième jour, livraison au septième
  assert.equal(emptyOn(40, 3), 14); // témoin : au rythme passé, le stock dépasse le délai
  assert.equal(checkStock(flat(), 21, [7]).status, 'order_now');
});

test('une droite de tendance fait moins bien sans tendance, et mieux sur une montée', () => {
  const next = noise(20261223);
  let meanError = 0;
  let trendError = 0;
  let trendWorse = 0;
  for (let k = 0; k < 200; k += 1) {
    const y = Array.from({ length: 63 }, () => next() % 9);
    const truth = sum(y.slice(56));
    const a = Math.abs(meanWeek(y.slice(0, 56)) - truth);
    const b = Math.abs(trendWeek(y.slice(0, 56)) - truth);
    meanError += a;
    trendError += b;
    if (b > a) trendWorse += 1;
  }
  assert.equal(Math.round(meanError / 20) / 10, 5.9);
  assert.equal(Math.round(trendError / 20) / 10, 6.7);
  assert.equal(trendWorse, 111);

  const ramp = Array.from({ length: 63 }, (_, i) => Math.round(2 + (i * i) / 300));
  assert.equal(sum(ramp.slice(56)), 95);
  assert.equal(Math.round(meanWeek(ramp.slice(0, 56))), 38);
  assert.equal(Math.round(trendWeek(ramp.slice(0, 56))), 78);
  assert.equal(checkStock(history(ramp.slice(0, 56)), 90, [7]).status, 'ok');
});

test('entrée banale : une boulangerie fermée un jour par semaine', () => {
  assert.deepEqual(checkStock(BREAD, 20, [3, 3, 4]), {
    status: 'order_now', reason: 'stock and open orders are at or below the reorder point',
    bad_line: null, usable_days: 56, rate: 4.14, reorder_point: 22, cover_days: 4.8, late_orders: 0,
  });
  assert.deepEqual(see(BREAD, 60, [3, 3, 4]), ['ok', 'above the reorder point at the average rate']);
});

test('un rayon vide n’est pas une demande nulle', () => {
  const sold = cycle([5]).map((v, i) => (i >= 30 && i < 40 ? 0 : v));
  const left = cycle([9]).map((v, i) => (i >= 30 && i < 40 ? 0 : v));
  const r = checkStock(history(sold, left), 40, [6]);
  assert.deepEqual([r.usable_days, r.rate], [46, 5]);
  assert.equal(checkStock(history(sold, 9), 40, [6]).rate, 4.11);
});

test('un jour marqué à sauter ne compte pas', () => {
  const days = history(cycle([3]).map((v, i) => (i >= 49 ? 15 : v)));
  assert.equal(checkStock(days, 60, [7]).rate, 4.5);
  assert.equal(checkStock(days.map((d) => (d.sold === 15 ? { ...d, skip: true } : d)), 60, [7]).rate, 3);
});

const SHUT = cycle([5, 5, 5, 5, 5, 0, 0]);
const marked = (sold, more = {}) => history(sold).map((d) => (d.sold === 0 ? { ...d, skip: true, ...more } : d));

test('fermé chaque week-end, marqué ou laissé à zéro : même réponse', () => {
  // Les huit jours à venir comptent six jours ouverts : trente ventes, trente-six en stock.
  const late = { onOrder: [{ qty: 100, due_in_days: 8 }] };
  const zero = checkStock(history(SHUT), 36, [7], late);
  const skip = checkStock(marked(SHUT), 36, [7], late);
  assert.deepEqual([zero.usable_days, skip.usable_days], [56, 40]);
  assert.deepEqual({ ...zero, usable_days: 40 }, skip);
  assert.deepEqual([skip.status, skip.rate, skip.cover_days], ['ok', 3.57, 10]);
  assert.equal(checkStock(marked(SHUT), 40, [7]).cover_days, 11.2);
  // Rayon vide le jour de fermeture : marqué, même réponse ; non marqué, lu comme une rupture.
  assert.deepEqual(checkStock(marked(SHUT, { left: 0 }), 36, [7], late), skip);
  const empty = history(SHUT).map((d) => (d.sold === 0 ? { ...d, left: 0 } : d));
  assert.equal(checkStock(empty, 36, [7], late).rate, 5);
});

test('l’attente d’une commande se compte jour par jour', () => {
  // Quatre jours ouverts devant soi : vingt ventes, et non quatre fois la moyenne.
  const status = (stock, due) => checkStock(history(SHUT), stock, [4], { onOrder: [{ qty: 100, due_in_days: due }] }).status;
  assert.deepEqual([status(16, 4), status(20, 4), status(29, 8), status(30, 8)],
    ['short_before_delivery', 'ok', 'short_before_delivery', 'ok']);
  assert.deepEqual([status(12, 2.5), status(12, 2), status(12, 1e11)], ['short_before_delivery', 'ok', 'short_before_delivery']);
});

test('une fermeture exceptionnelle sort de la moyenne', () => {
  const sold = SHUT.map((v, i) => (i >= 20 && i < 34 ? 0 : v));
  const days = history(sold).map((d, i) => (i >= 20 && i < 34 ? { ...d, skip: true } : d));
  assert.equal(checkStock(days, 40, [7]).rate, 3.57);
  // Une promotion chaque semaine, marquée, n'est pas une fermeture.
  const promo = history(cycle([3, 3, 3, 3, 3, 3, 15])).map((d) => (d.sold === 15 ? { ...d, skip: true } : d));
  assert.equal(checkStock(promo, 40, [7]).rate, 3);
  // Un dimanche ouvert sur huit n'efface pas la fermeture ; cinq semaines fermées laissent trop peu de jours.
  const sunday = cycle([5, 5, 5, 5, 5, 5, 0]).map((v, i) => (i === 48 ? 9 : v));
  assert.equal(checkStock(marked(sunday), 40, [7]).rate, 4.45);
  assert.equal(checkStock(marked(cycle([5]).map((v, i) => (i < 35 ? 0 : v))), 40, [7]).status, 'not_enough_data');
  // Fermé le week-end et deux semaines, tout marqué : la moyenne baisse un peu.
  assert.equal(checkStock(marked(sold), 40, [7]).rate, 3.26);
});

test('des ventes au poids s’arrondissent juste', () => {
  assert.equal(checkStock(history(cycle([0.7])), 7, [3]).cover_days, 10);
  assert.equal(checkStock(history(cycle([0.1])), 0.3, [1]).cover_days, 3);
  const r = checkStock(history(cycle([0.7])), 7, [10]);
  assert.deepEqual([r.status, r.reorder_point, r.rate], ['order_now', 7, 0.7]);
  assert.equal(checkStock(history(cycle([0.7])), 7, [3], { onOrder: [{ qty: 5, due_in_days: 10 }] }).status, 'ok');
});

test('une grosse vente isolée gonfle le point de commande', () => {
  const days = history(cycle([2, 3, 2, 1, 3, 2, 2]).map((v, i) => (i === 40 ? 120 : v)));
  assert.equal(checkStock(days, 60, [5]).reorder_point, 80);
  assert.equal(checkStock(days.map((d) => (d.sold === 120 ? { ...d, skip: true } : d)), 60, [5]).reorder_point, 14);
});

test('un délai fournisseur variable relève le point de commande', () => {
  assert.equal(checkStock(flat(), 40, [7]).reorder_point, 21);
  assert.equal(checkStock(flat(), 40, [4, 7, 10]).reorder_point, 36);
});

test('commande en route : comptée, trop tardive, ou en retard', () => {
  const days = history(cycle([5]));
  assert.equal(checkStock(days, 12, [6], { onOrder: [{ qty: 100, due_in_days: 2 }] }).status, 'ok');
  assert.deepEqual(see(days, 12, [6], { onOrder: [{ qty: 100, due_in_days: 8 }] }),
    ['short_before_delivery', 'stock runs out before an open order arrives, at the usual weekday sales']);
  const r = checkStock(days, 12, [6], { onOrder: [{ qty: 100, due_in_days: -2 }] });
  assert.deepEqual([r.status, r.late_orders], ['order_now', 1]);
});

test('pas assez de données : le code le dit', () => {
  const cases = [
    [flat(27), [7], 'fewer than 28 usable days of sales'],
    [[], [7], 'fewer than 28 usable days of sales'],
    [history(cycle([0])), [7], 'no sale on any usable day'],
    [flat(), [], 'no supplier lead time given'],
  ];
  for (const [days, lead, reason] of cases) {
    const r = checkStock(days, 30, lead);
    assert.deepEqual([r.status, r.reason, r.cover_days], ['not_enough_data', reason, null]);
  }
  assert.equal(checkStock(flat(28), 30, [7]).status, 'ok');
});

test('plus de vente sur un article qui se vend : compter le rayon', () => {
  const stopped = (n) => history(cycle([5]).map((v, i) => (i >= 56 - n ? 0 : v)));
  assert.deepEqual(see(stopped(12), 8, [6]), ['check_shelf', 'no sale lately on an item that usually sells: count the shelf']);
  assert.equal(checkStock(stopped(3), 80, [6]).status, 'check_shelf');
  assert.equal(checkStock(stopped(2), 80, [6]).status, 'ok');
  assert.equal(checkStock(history(cycle([0, 0, 1, 0, 0])), 9, [6]).status, 'ok');
});

test('stock nul, négatif ou manquant', () => {
  assert.deepEqual(see(flat(), 0, [7]), ['out_of_stock', 'nothing left on the shelf']);
  assert.deepEqual(see(flat(), -4, [7]), ['bad_data', 'recorded stock is negative: count the shelf']);
  for (const stock of [null, undefined, '12', NaN, true]) {
    assert.deepEqual(see(flat(), stock, [7]), ['bad_data', 'stock is missing or is not a number']);
  }
});

test('production : un export qui saute les jours sans vente est refusé', () => {
  assert.deepEqual(see(flat().filter((_, i) => i % 7 !== 6), 30, [5]),
    ['bad_data', 'a day is missing from the history or out of order']);
  assert.equal(checkStock([...flat()].reverse(), 30, [5]).status, 'bad_data');
  assert.equal(checkStock(flat().filter((_, i) => i % 7 !== 6), 30, [5]).bad_line, 7);
});

test('production : une ligne illisible est refusée', () => {
  const day = '2026-11-25';
  const bad = [null, 'x', {}, { day, sold: -1, left: 2 }, { day, sold: '3', left: 2 }, { day, sold: 3 },
    { day: '25/11/2026', sold: 3, left: 2 }, { day: '2026-02-30', sold: 3, left: 2 },
    { day: String.fromCharCode(0xfeff) + day, sold: 3, left: 2 }, { day: '２０２６-11-25', sold: 3, left: 2 },
    { day: '0000-01-01', sold: 3, left: 2 }, { day: new Date(), sold: 3, left: 2 }];
  for (const line of bad) {
    const days = flat();
    days[55] = line;
    const r = checkStock([...flat(4), ...days], 30, [5]);
    assert.deepEqual([r.reason, r.bad_line], ['a history line is not a day with its sales and closing stock', 60]);
  }
});

test('production : des réglages impossibles lèvent une erreur nommée', () => {
  assert.throws(() => checkStock(flat(), 9, [-1]), /lead_days must be numbers of days, zero or more/);
  assert.throws(() => checkStock(flat(), 9, [7], { z: -1 }), /z must be a number, zero or more/);
  assert.throws(() => checkStock(flat(), 9, [7], { onOrder: [{ qty: 5 }] }), /each open order needs a positive qty and a due_in_days/);
});

test('production : un long historique est lu en temps borné', () => {
  const days = history(cycle([3], 5600));
  const start = performance.now();
  for (let i = 0; i < 100; i += 1) checkStock(days, 40, [7]);
  assert.ok(performance.now() - start < 2000);
});

test('parité des ventes au poids, avec un jour fermé', () => {
  // Les mêmes nombres sont écrits dans la suite Python : un dernier chiffre qui diffère la fait tomber.
  const next = noise(11);
  const sums = [0, 0, 0];
  for (let k = 0; k < 300; k += 1) {
    const days = marked(Array.from({ length: 56 }, (_, i) => (i % 7 === 6 ? 0 : (next() % 900) / 100 + 0.1)));
    const r = checkStock(days, ((next() % 800) + 1) / 10, [(next() % 9) + 1, (next() % 9) + 1]);
    sums[0] += Math.round(r.rate * 100);
    sums[1] += r.reorder_point;
    sums[2] += Math.round(r.cover_days * 10);
  }
  assert.deepEqual(sums, [117819, 11850, 32847]);
});

test('parité : mêmes points de commande et mêmes statuts sur cent séries', () => {
  const next = noise(7);
  const counts = {};
  let points = 0;
  for (let k = 0; k < 100; k += 1) {
    const days = history(Array.from({ length: 56 }, () => next() % 9));
    const stock = (next() % 80) + 1;
    const lead = [(next() % 9) + 1, (next() % 9) + 1];
    const qty = (next() % 30) + 1;
    const r = checkStock(days, stock, lead, { onOrder: [{ qty, due_in_days: next() % 12 }] });
    counts[r.status] = (counts[r.status] ?? 0) + 1;
    points += r.reorder_point ?? 0;
  }
  assert.deepEqual([points, counts], [3860, { ok: 59, order_now: 27, short_before_delivery: 14 }]);
});
