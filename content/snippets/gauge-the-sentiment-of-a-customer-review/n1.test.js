import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CHARS, features, predict, train } from './n1.js';

// Invented reviews, written for this test.
const RATED = [
  ["Produit super, très content", 5],
  ["Parfait, je recommande", 5],
  ["Excellent, livraison rapide", 4],
  ["Très bon rapport qualité prix", 4],
  ["Colis reçu cassé", 1],
  ["Jamais reçu, service client absent", 1],
  ["Qualité médiocre, très déçu", 2],
  ["Pas terrible, je ne recommande pas", 2],
  ["Correct sans plus", 3],
  ["Moyen, la taille est petite", 3],
];
const MODEL = train(RATED);
const FACT = 'Le colis est arrivé';
const label = (text) => predict(MODEL, text).label;

test('point de rupture : une phrase sans opinion reçoit un avis', () => {
  const got = predict(MODEL, FACT);
  assert.deepEqual([got.label, got.reason], ['negative', 'most probable label']);
  assert.equal(predict(MODEL, 'Ordinateur portable').reason, 'no word seen in training');
});

test('une tournure apprise est lue', () => {
  assert.equal(label('Pas terrible'), 'negative');
  assert.equal(label('Je recommande, parfait'), 'positive');
  assert.ok(features('Pas terrible').includes('pas terrible'));
  assert.ok(!features('Cher. Bon').includes('cher bon'));
});

test('la marge fait taire le modèle', () => {
  const got = predict(MODEL, FACT, 50);
  assert.deepEqual([got.label, got.reason], ['unknown', 'two labels too close']);
});

test('une étiquette sans exemple n’est jamais rendue', () => {
  const model = train(RATED.filter((row) => row[1] !== 3));
  assert.notEqual(predict(model, 'Correct sans plus').label, 'mixed');
  assert.equal(label('Correct sans plus'), 'mixed');
});

test('entraînement : il faut les deux côtés', () => {
  for (const rows of [[], [['Parfait', 5]], [['Nul', 1]]]) assert.throws(() => train(rows), RangeError);
});

test('les lignes inutilisables sont sautées', () => {
  const model = train([...RATED, ['', 5], [null, 1], ['zzz', 0], ['zzz', 9], ['zzz', '5'], ['zzz', true]]);
  assert.ok(!model.vocabulary.has('zzz'));
  assert.deepEqual(model.documents, MODEL.documents);
});

test('production : vide, encodage, taille', () => {
  for (const empty of ['', null, '👍']) assert.equal(predict(MODEL, empty).reason, 'no word seen in training');
  assert.equal(label('PARFAIT\r\nJE RECOMMANDE'), 'positive');
  assert.deepEqual(features(`dé${String.fromCodePoint(0x200b)}çu`), ['decu']);
  assert.equal(predict(MODEL, 'a'.repeat(MAX_CHARS + 1)).reason, 'text too long to read');
  const start = performance.now();
  assert.equal(label('parfait '.repeat(2_000)), 'positive');
  assert.ok(performance.now() - start < 10_000);
});
