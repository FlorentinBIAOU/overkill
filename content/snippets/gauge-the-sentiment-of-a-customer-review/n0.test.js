import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CHARS, ratingLabel, readReview } from './n0.js';

const IRONY = 'Bravo, trois semaines pour recevoir un carton vide';
const FAR = 'Je ne pense pas que ce soit une bonne affaire';
const ORDINARY = [
  ["Très bon produit, je recommande !", "positive"],
  ["Colis arrivé cassé, je suis très déçu.", "negative"],
  ["Livraison rapide mais l'emballage était abîmé", "mixed"],
  ["Pas mal du tout", "positive"],
  ["Rien à redire", "positive"],
  ["J'ai commandé le 3 mars et reçu le 12.", "unknown"],
  ["Ne fonctionne plus au bout de deux semaines", "negative"],
  ["Franchement pas terrible", "negative"],
  ["Je n'ai jamais été aussi satisfait", "positive"],
  ["Le serveur nous a ignorés toute la soirée", "unknown"],
  ["Aucun souci, nickel", "positive"],
  ["Great value, would buy again", "positive"],
];
const label = (text, stars = null, scale = 5) => readReview(text, stars, scale).label;

test('point de rupture : sans note, l’ironie passe pour un compliment', () => {
  assert.equal(label(IRONY), 'positive');
  assert.equal(readReview(IRONY).review, false);
  assert.equal(label('Trois semaines de retard et un carton vide, je suis très déçu'), 'negative');
});

test('point de rupture : une négation à plus de trois mots est perdue', () => {
  assert.equal(label(FAR), 'positive');
  assert.equal(label("Ce n'est pas une bonne affaire"), 'negative');
});

test('la note rattrape l’ironie et signale le désaccord', () => {
  const got = readReview(IRONY, 1);
  assert.deepEqual([got.label, got.source, got.review], ['negative', 'stars', true]);
  assert.equal(got.reason, 'rating and listed words disagree');
  const calm = readReview('Très bon produit', 5);
  assert.deepEqual([calm.review, calm.reason], [false, 'rating given by the author']);
  assert.equal(readReview('Rapide mais cher', 4).review, false);
});

test('production : entrées ordinaires', () => {
  for (const [text, expected] of ORDINARY) assert.equal(label(text), expected, text);
});

test('production : les raisons sans note', () => {
  assert.equal(readReview("On ne m'y reprendra pas.").reason, 'no rating: no listed word found');
  assert.equal(readReview('Rapide mais cher').reason, 'no rating: listed words point both ways');
  assert.equal(readReview('Parfait').reason, 'no rating: listed words point one way');
  for (const empty of ['', null, '  \n ']) {
    const got = readReview(empty);
    assert.deepEqual([got.label, got.source, got.review], ['unknown', null, true]);
    assert.equal(got.reason, 'no rating and no text');
  }
});

test('limites de l’échelle', () => {
  assert.deepEqual([1, 2, 2.5, 3, 3.5, 4, 5].map((s) => ratingLabel(s)),
    ['negative', 'negative', 'mixed', 'mixed', 'mixed', 'positive', 'positive']);
  assert.deepEqual([3, 4, 7, 8].map((s) => ratingLabel(s, 10)), ['negative', 'mixed', 'mixed', 'positive']);
  assert.equal(label('', 8, 10), 'positive');
  for (const scale of [1, 0]) assert.throws(() => readReview('x', 1, scale), RangeError);
});

test('une note inutilisable est dite et le texte est lu', () => {
  for (const stars of [0, 6, Infinity]) {
    const got = readReview('Parfait', stars);
    assert.deepEqual([got.source, got.skipped], ['words', 'rating outside the scale, not used']);
  }
  for (const stars of ['4', NaN, true]) {
    const got = readReview('Parfait', stars);
    assert.deepEqual([got.source, got.skipped], ['words', 'rating is not a number, not used']);
  }
});

test('production : encodages', () => {
  const [zero, bom, nbsp] = [0x200b, 0xfeff, 0xa0].map((c) => String.fromCodePoint(c));
  const texts = ['Très déçu'.normalize('NFD'), 'tres decu', 'TRÈS DÉÇU', `dé${zero}çu`,
    `${bom}déçu`, `très${nbsp}déçu 😡`];
  for (const text of texts) assert.equal(label(text), 'negative', text);
  assert.equal(label('It doesn’t work, not good'), 'negative');
  assert.equal(label("Je n'y retournerai pas\r\nBon courage"), 'positive');
});

test('les mots qui ne jugent pas', () => {
  assert.equal(label('Voici le bon de commande'), 'unknown');
  assert.equal(label('Bien reçu'), 'unknown');
  assert.equal(label('See the content of the box'), 'unknown');
});

test('production : entrée énorme et hostile', () => {
  const start = performance.now();
  assert.equal(label('pas '.repeat(5_000)), 'unknown');
  assert.equal(label('a.'.repeat(10_000)), 'unknown');
  assert.ok(performance.now() - start < 10_000);
  const big = readReview('nul '.repeat(MAX_CHARS));
  assert.deepEqual([big.label, big.reason], ['unknown', 'no rating: text too long to read']);
  const rated = readReview('nul '.repeat(MAX_CHARS), 5);
  assert.deepEqual([rated.label, rated.skipped], ['positive', 'text too long, words not checked']);
  assert.equal(readReview('a'.repeat(MAX_CHARS)).reason, 'no rating: no listed word found');
});
