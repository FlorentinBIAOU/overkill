import test from 'node:test';
import assert from 'node:assert/strict';

import { cents, reconcile } from './n0.js';

const L = (id, amount, jour = 10, autres = {}) => ({ id, date: `2026-11-${String(jour).padStart(2, '0')}`, amount, ...autres });
const statuts = (r) => r.operations.map((o) => o.status);
const seul = (op, ecritures, reglages) => reconcile([op], ecritures, reglages).operations[0];
const suite = (n, f) => Array.from({ length: n }, (_, i) => f(i));

// Dix lignes d'un mois ordinaire, toutes inventées.
const RELEVE = [
  L('B1', '1 200,00', 3, { label: 'VIR SEPA DUPONT SARL FACTURE F-2026-0142' }),
  L('B2', '-89,90', 4, { label: 'PRLV SEPA ORANGE SA' }),
  L('B3', '540.00', 5, { label: 'VIR MARTIN' }),
  L('B4', '-12,50', 6, { label: 'FRAIS TENUE DE COMPTE' }),
  L('B5', '780,00', 9, { label: 'REMISE CHEQUES 4471' }),
  L('B6', '-1.450,00', 10, { label: 'VIR LOYER NOVEMBRE' }),
  L('B7', '300,00', 12, { label: 'VIR BOULANGERIE DU PARC' }),
  L('B8', '65,00', 30, { label: 'CB 29/11 CAFE' }),
  L('B9', '1188,00', 17, { label: 'VIR DURAND' }),
  L('B10', '12,500', 18, { label: 'VIR' }),
];
const JOURNAL = [
  L('E1', '1200.00', 2, { ref: 'F-2026-0142' }), L('E2', '-89.90', 3), L('E3', '540.00', 5),
  L('E4', '260.00', 9), L('E5', '520.00', 9), L('E6', '-1450.00', 10),
  L('E7', '300.00', 12), L('E8', '300.00', 12), L('E9', '65.00', 10), L('E10', '1200.00', 17),
];

test('production : dix lignes ordinaires', () => {
  const r = reconcile(RELEVE, JOURNAL);
  assert.deepEqual(statuts(r), [
    'matched_by_reference', 'matched_by_amount', 'matched_by_amount', 'unmatched', 'proposed',
    'matched_by_amount', 'ambiguous', 'unmatched', 'unmatched']);
  assert.deepEqual(r.operations[4].entries, [['E4', 'E5']]);
  assert.deepEqual(r.operations[6].entries, [['E7'], ['E8']]);
  assert.deepEqual(r.open_entries, ['E4', 'E5', 'E7', 'E8', 'E9', 'E10']);
  assert.deepEqual(r.rejected, [{ side: 'statement', row: 9 }]);
});

test('point de rupture : le montant ne dit pas qui a payé', () => {
  const virement = L('B', '120,00', 10, { label: 'VIR DUPONT F-2026-0041' });
  const martin = L('MARTIN', '120.00', 8, { ref: 'F-2026-0042' });
  const faux = seul(virement, [martin]);
  assert.deepEqual([faux.status, faux.entries], ['matched_by_amount', [['MARTIN']]]);
  // Témoin : la facture Dupont saisie, la référence citée désigne la bonne.
  const juste = seul(virement, [martin, L('DUPONT', '120.00', 9, { ref: 'F-2026-0041' })]);
  assert.deepEqual([juste.status, juste.entries], ['matched_by_reference', [['DUPONT']]]);
});

test('deux lignes identiques ne sont jamais tranchées', () => {
  let r = reconcile([L('B1', '49,00'), L('B2', '49,00')], [L('E1', '49.00'), L('E2', '49.00')]);
  assert.deepEqual(statuts(r), ['ambiguous', 'ambiguous']);
  assert.deepEqual(r.open_entries, ['E1', 'E2']);
  r = reconcile([L('B1', '49,00'), L('B2', '49,00')], [L('E1', '49.00')]);
  assert.deepEqual(statuts(r), ['ambiguous', 'ambiguous']);
});

test('référence', () => {
  const deux = [L('E1', '120.00', 10, { ref: 'F-2026-0041' }), L('E2', '120.00', 10, { ref: 'F-2026-0042' })];
  assert.deepEqual(seul(L('B', '120', 10, { label: 'VIR f 2026 0042.' }), deux).entries, [['E2']]);
  const o = seul(L('B', '120', 10, { label: 'ACOMPTE F-2026-0041' }), [L('E1', '500.00', 10, { ref: 'F-2026-0041' }), L('E2', '120.00')]);
  assert.deepEqual([o.status, o.entries], ['review', []]);
  assert.equal(seul(L('B', '120', 10, { label: 'F-2026-0041 F-2026-0042' }),
    [L('E1', '120.00', 10, { ref: 'F-2026-0041' }), L('E2', '80.00', 10, { ref: 'F-2026-0042' })]).status, 'review');
  const g = seul(L('B', '200', 10, { label: 'F-2026-0041 F-2026-0042' }),
    [L('E1', '120.00', 10, { ref: 'F-2026-0041' }), L('E2', '80.00', 10, { ref: 'F-2026-0042' }), L('E3', '80.00')]);
  assert.deepEqual([g.status, g.entries], ['proposed', [['E1', 'E2']]]);
  const r = reconcile([L('B1', '120', 10, { label: 'VIR' }), L('B2', '120', 10, { label: 'F-2026-0041' })], deux);
  assert.deepEqual(statuts(r), ['matched_by_amount', 'matched_by_reference']);
});

test('une référence citée réserve son écriture', () => {
  const r = reconcile([L('B1', '120', 10, { label: 'VIR' }), L('B2', '90', 10, { label: 'F-2026-0041' })],
    [L('E', '120.00', 10, { ref: 'F-2026-0041' })]);
  assert.deepEqual(statuts(r), ['unmatched', 'review']);
  assert.deepEqual(r.open_entries, ['E']);
});

test('limite : référence trop courte ou écrite autrement', () => {
  let deux = [L('E1', '120.00', 10, { ref: 'A12' }), L('E2', '120.00', 10, { ref: 'A123' })];
  assert.equal(seul(L('B', '120', 10, { label: 'A12' }), deux).status, 'ambiguous');
  assert.equal(seul(L('B', '120', 10, { label: 'A123' }), deux).status, 'matched_by_reference');
  deux = [L('E1', '120.00', 10, { ref: 'F-2026-0142' }), L('E2', '120.00')];
  assert.equal(seul(L('B', '120', 10, { label: 'F20260142' }), deux).status, 'ambiguous');
});

test('limite : fenêtre de cinq jours', () => {
  const op = L('B', '65,00', 15);
  assert.equal(seul(op, [L('E', '65.00', 10)]).status, 'matched_by_amount');
  assert.equal(seul(op, [L('E', '65.00', 20)]).status, 'matched_by_amount');
  assert.equal(seul(op, [L('E', '65.00', 9)]).status, 'unmatched');
  assert.equal(seul(op, [L('E', '65.00', 9)], { windowDays: 6 }).status, 'matched_by_amount');
  // La fenêtre passe d'un mois à l'autre.
  const octobre = { id: 'E', date: '2026-10-30', amount: '65.00' };
  assert.equal(seul(L('B', '65,00', 4), [octobre]).status, 'matched_by_amount');
  assert.equal(seul(L('B', '65,00', 5), [octobre]).status, 'unmatched');
});

test('signe et devise', () => {
  assert.equal(seul(L('B', '-65,00'), [L('E', '65.00')]).status, 'unmatched');
  assert.equal(seul(L('B', '65,00', 10, { currency: 'EUR' }), [L('E', '65.00')]).status, 'unmatched');
  assert.equal(seul(L('B', '65,00', 10, { currency: 'eur ' }), [L('E', '65.00', 10, { currency: 'EUR' })]).status, 'matched_by_amount');
});

test('groupes de deux à quatre', () => {
  const dix = suite(5, (i) => L(`E${i}`, '10.00'));
  assert.equal(seul(L('B', '40'), dix.slice(0, 4)).status, 'proposed');
  assert.equal(seul(L('B', '50'), dix).status, 'unmatched'); // cinq écritures : pas cherché au-delà de quatre
  let o = seul(L('B', '20'), dix);
  assert.deepEqual([o.status, o.entries.length], ['ambiguous', 10]);
  o = seul(L('B', '30'), [L('E1', '30.00'), L('E2', '10.00'), L('E3', '20.00')]);
  assert.deepEqual([o.status, o.entries], ['matched_by_amount', [['E1']]]);
  const r = reconcile([L('B1', '100'), L('B2', '200')], [L('E', '300.00')]);
  assert.deepEqual(statuts(r), ['unmatched', 'unmatched']);
});

test('groupe dont une écriture sert ailleurs', () => {
  const r = reconcile([L('B1', '30'), L('B2', '10')], [L('E1', '10.00'), L('E2', '20.00')]);
  assert.deepEqual(statuts(r), ['ambiguous', 'ambiguous']);
});

test('limite : trente écritures puis non cherché', () => {
  const trente = suite(30, (i) => L(`E${i}`, '1.00'));
  assert.equal(seul(L('B', '1000'), trente).status, 'unmatched');
  assert.equal(seul(L('B', '1000'), [...trente, L('X', '1.00')]).status, 'not_searched');
});

test("limite : budget d'essais", () => {
  const trente = suite(30, (i) => L(`E${i}`, '1.00'));
  const r = reconcile(suite(70, (i) => L(`B${i}`, '1000')), trente);
  assert.deepEqual(statuts(r), [...Array(62).fill('unmatched'), ...Array(8).fill('not_searched')]);
});

test('montants exacts', () => {
  const cas = [
    ['1234.56', 123456], ['1 234,56', 123456], ['1\u{a0}234,56', 123456], ['1\u{202f}234,56', 123456],
    ['1.234,56', 123456], ['1,234.56', 123456], ["1'234.50", 123450], ['\u{2212}12,50', -1250], ['+7', 700],
    [' 7,5\r\n', 750], ['0,10', 10], ['999999999999,99', 99999999999999], ['1000000000000', null],
    ['12,500', null], ['1.234', null], ['1,234', null], ['12,00 €', null], ['', null], ['١٢', null],
    ['1e3', null], ['(12,00)', null], [12.5, null], [12, null], [null, null],
  ];
  for (const [texte, attendu] of cas) assert.equal(cents(texte), attendu, String(texte));
});

test('production : aucun flottant', () => {
  assert.equal(seul(L('B', '0,30'), [L('E1', '0.10'), L('E2', '0.20')]).status, 'proposed');
});

test('production : entrées illisibles, les autres passent', () => {
  const r = reconcile([null, L('B', '1'), L('B', '1'), { id: 'C', date: '2026-02-30', amount: '1' },
    { id: 'F', date: '03/11/2026', amount: '1' }, { id: 'G', date: '2026-11-10\r', amount: '1' }], [L('E', '1.00')]);
  assert.deepEqual(statuts(r), ['matched_by_amount']);
  assert.deepEqual(r.rejected.map((x) => x.row), [0, 2, 3, 4, 5]);
});

test('production : doublons', () => {
  const r = reconcile([L('B', '49,00')], [L('E1', '49.00'), L('E2', '49.00')]);
  assert.deepEqual([statuts(r), r.operations[0].entries], [['ambiguous'], [['E1'], ['E2']]]);
  assert.deepEqual(statuts(reconcile([L('B1', '49'), L('B2', '49')], [L('E', '49')])), ['ambiguous', 'ambiguous']);
});

test('production : fins de ligne Windows', () => {
  const deux = [L('E1', '120.00\r\n', 10, { ref: 'F-2026-0041\r' }), L('E2', '120.00', 10, { ref: 'F-2026-0042\r', currency: '\r\n' })];
  const o = seul(L('B', '120,00\r\n', 10, { label: 'VIR F-2026-0042\r\n', currency: '\r' }), deux);
  assert.deepEqual([o.status, o.entries], ['matched_by_reference', [['E2']]]);
});

test('production : vide', () => {
  assert.deepEqual(reconcile([], []), { operations: [], open_entries: [], rejected: [] });
  assert.equal(seul(L('B', '0'), []).status, 'unmatched');
});

test('production : accents décomposés', () => {
  const label = 'Règlement F-2026-0142 reçu'.normalize('NFD');
  assert.equal(seul(L('B', '1', 10, { label }), [L('E', '1', 10, { ref: 'F-2026-0142' })]).status, 'matched_by_reference');
});

test('production : volume', () => {
  const jour = (i) => 1 + (i % 28);
  const ref = (i) => `F-${String(i).padStart(5, '0')}`;
  const releve = suite(5000, (i) => L(`B${i}`, `${i + 1},00`, jour(i), { label: `VIR ${ref(i)}` }));
  const journal = suite(5000, (i) => L(`E${i}`, `${i + 1}.00`, jour(i), { ref: ref(i) }));
  const debut = performance.now();
  assert.deepEqual(statuts(reconcile(releve, journal)), Array(5000).fill('matched_by_reference'));
  const r = reconcile(suite(5000, (i) => L(`B${i}`, '1')), suite(5000, (i) => L(`E${i}`, '1')));
  assert.equal(r.operations[0].entries.length, 20);
  assert.ok(performance.now() - debut < 90_000);
});
