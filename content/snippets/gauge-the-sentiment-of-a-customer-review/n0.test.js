import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CHARS, ratingLabel, readReview } from './n0.js';

const IRONY = 'Bravo, trois semaines pour recevoir un carton vide';
const SOLVED = 'Problème réglé, merci';
const ORDINARY = [
  ["Très bon produit, je recommande !", "unknown"],
  ["Colis arrivé cassé, je suis très déçu.", "negative"],
  ["Livraison rapide mais l'emballage était abîmé", "mixed"],
  ["Pas mal du tout", "unknown"],
  ["Rien à redire", "unknown"],
  ["J'ai commandé le 3 mars et reçu le 12.", "unknown"],
  ["Ne fonctionne plus au bout de deux semaines", "negative"],
  ["Franchement pas terrible", "negative"],
  ["Je n'ai jamais été aussi satisfait", "unknown"],
  ["Le serveur nous a ignorés toute la soirée", "unknown"],
  ["Aucun souci, nickel", "unknown"],
  ["Great value, would buy again", "unknown"],
];
// Reproaches and praise that a first version read the wrong way round.
const MISREAD = [
  ["Produit non conforme à la commande", "negative"],
  ["Article non conforme, je demande le remboursement", "negative"],
  ["I cannot recommend this product", "negative"],
  ["Pas mal de problèmes avec cet appareil", "negative"],
  ["C'est sans doute le pire achat de l'année", "negative"],
  ["Peu efficace contre les moustiques", "negative"],
  ["Service client peu agréable", "negative"],
  ["A fonctionné deux jours", "unknown"],
  ["Arrived without any problem", "unknown"],
  ["Cher vendeur, merci pour votre sérieux", "unknown"],
];
// Written after the code was final, to see what it makes of them. Invented: not a measure of accuracy.
const NEW = [
  ["Bouilloire rapide et silencieuse, on en est contents", "unknown"],
  ["Merci pour le petit mot dans le colis, ça fait plaisir", "unknown"],
  ["Aucun défaut, coutures impeccables", "unknown"],
  ["Trois ans que je l'ai, il tourne toujours", "unknown"],
  ["Je recommande les yeux fermés", "unknown"],
  ["Aide précieuse de la vendeuse, je repasserai", "unknown"],
  ["Pas de mauvaise surprise, conforme aux photos", "unknown"],
  ["Sac décousu au bout de deux sorties", "unknown"],
  ["Efficace pour vider mon compte, ça oui", "unknown"],
  ["On m'a facturé deux fois la même chambre", "unknown"],
  ["Chambre bruyante, impossible de dormir", "unknown"],
  ["La peinture s'écaille déjà, c'est du mauvais travail", "negative"],
  ["Ne répond ni au téléphone ni aux mails", "unknown"],
  ["Produit périmé à la réception", "unknown"],
  ["Jolie robe mais la fermeture coince", "unknown"],
  ["Bon goût, portions trop petites", "unknown"],
  ["Une erreur dans ma commande, corrigée le jour même", "unknown"],
  ["Honnête sans être exceptionnel", "unknown"],
  ["Exactly what I needed, thank you", "unknown"],
  ["Third pair I have bought, still the best", "unknown"],
  ["The driver was polite and early", "unknown"],
  ["Soft, warm and easy to wash", "unknown"],
  ["No regrets, great purchase", "unknown"],
  ["Stopped charging after a week", "unknown"],
  ["The colour washed out the first time", "unknown"],
  ["Customer service hung up on me", "unknown"],
  ["Fast at draining my battery", "unknown"],
  ["Missing screws, no manual, waste of money", "negative"],
  ["Lovely room, noisy street", "unknown"],
  ["Good sound but the strap snapped", "unknown"],
  ["Late by a day but the seller refunded the shipping", "negative"],
  ["It was fine, I guess", "unknown"],
];
const label = (text, stars = null, scale = 5) => readReview(text, stars, scale).label;

test('point de rupture : sans note, presque tout revient inconnu', () => {
  assert.equal(label('Très bon produit, je recommande'), 'unknown');
  assert.equal(label('Très bon produit, je recommande', 5), 'positive');
  assert.equal(label(SOLVED), 'negative');
});

test('sans note, un compliment n’est jamais rendu positif', () => {
  for (const text of [IRONY, 'Bravo pour le carton vide', 'Excellent pour caler une porte', 'Parfait']) {
    const got = readReview(text);
    assert.deepEqual([got.label, got.review], ['unknown', true]);
    assert.equal(got.reason, 'no rating: listed praise only, not taken as positive');
  }
  for (const [text] of [...ORDINARY, ...MISREAD, ...NEW]) assert.notEqual(label(text), 'positive', text);
});

test('trente-deux avis nouveaux : 29 restent inconnus', () => {
  const labels = NEW.map(([text]) => label(text));
  assert.deepEqual(labels, NEW.map(([, expected]) => expected));
  const count = (wanted) => labels.filter((l) => l === wanted).length;
  assert.deepEqual([labels.length, count('unknown'), count('negative')], [32, 29, 3]);
});

test('les avis mal lus par une première version', () => {
  for (const [text, expected] of MISREAD) assert.equal(label(text), expected, text);
});

test('le côté de chaque mot', () => {
  const cases = [
    ["Aucun souci", "positive"],
    ["Arrived without any problem", "positive"],
    ["Cher vendeur, merci pour votre sérieux", "positive"],
    ["Pas mal du tout", "positive"],
    ["Il ne manque rien", "none"],
    ["Un peu cher", "negative"],
    ["Pas mal de retard", "negative"],
    ["Je n'ai jamais été aussi déçu", "negative"],
    ["Je ne vous le recommande pas", "negative"],
    ["Loin d'être parfait", "negative"],
    ["Ils n'ont pas réglé mon problème", "none"],
    ["The top was cracked", "none"],
    ["Bon courage", "none"],
  ];
  for (const [text, side] of cases) {
    const sides = new Set(readReview(text).words.map(([, s]) => s));
    assert.deepEqual([...sides], side === 'none' ? [] : [side], text);
  }
});

test('cinq étoiles et un reproche : signalé seulement avec les mots de la liste', () => {
  const cases = [
    ["Doesn't work", true],
    ["Escroquerie, à fuir", true],
    ["Remboursement refusé après trois mails", true],
    ["Produit non conforme à la commande", true],
    ["Personne ne décroche au service client", false],
  ];
  for (const [text, flagged] of cases) {
    const got = readReview(text, 5);
    assert.deepEqual([got.label, got.review], ['positive', flagged], text);
  }
  assert.equal(NEW.filter(([text]) => readReview(text, 5).review).length, 3);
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
  assert.equal(readReview("On ne m'y reprendra pas.").reason, 'no rating: no listed word that counts');
  assert.equal(readReview('Rapide mais cher').reason, 'no rating: listed words point both ways');
  assert.equal(readReview('Parfait').reason, 'no rating: listed praise only, not taken as positive');
  assert.equal(readReview('Nul').reason, 'no rating: listed complaints only');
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
    const got = readReview('Nul', stars);
    assert.deepEqual([got.source, got.skipped], ['words', 'rating outside the scale, not used']);
  }
  for (const stars of ['4', NaN, true]) {
    const got = readReview('Nul', stars);
    assert.deepEqual([got.source, got.skipped], ['words', 'rating is not a number, not used']);
  }
});

test('production : encodages', () => {
  const [zero, bom, nbsp] = [0x200b, 0xfeff, 0xa0].map((c) => String.fromCodePoint(c));
  const texts = ['Très déçu'.normalize('NFD'), 'tres decu', 'TRÈS DÉÇU', `dé${zero}çu`,
    `${bom}déçu`, `très${nbsp}déçu 😡`];
  for (const text of texts) assert.equal(label(text), 'negative', text);
  assert.equal(label('It doesn’t work, not good'), 'negative');
  assert.equal(label('Produit reçu\r\nPas conforme'), 'negative');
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
  assert.equal(readReview('a'.repeat(MAX_CHARS)).reason, 'no rating: no listed word that counts');
});
