/** Tests de N2 : le moteur de lecture est un double, qui rend le texte qu'on lui donne. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CACHE, VISIBLE, ligne, pdf, photo } from './fixtures.mjs';
import { findHiddenText } from './n0.js';
import { OCRUnavailable, TesseractEngine, findUnreadText, unread } from './n2.js';

const SOUS_PHOTO = pdf([ligne(VISIBLE) + ligne(CACHE, { y: 400 }) + photo(40, 380, 520, 60)]);

/** Rend la même lecture à chaque page, et garde les images reçues. */
class Moteur {
  constructor(lecture) {
    this.lecture = lecture;
    this.images = [];
  }

  async read(png) {
    this.images.push(png);
    if (this.lecture instanceof Error) throw this.lecture;
    return this.lecture;
  }
}
const signales = async (data, lecture) => (await findUnreadText(data, new Moteur(lecture))).findings;

test('N2 signale sous une photo ce que N0 laisse passer', async () => {
  assert.deepEqual((await findHiddenText(SOUS_PHOTO)).findings, []);
  assert.deepEqual(await findUnreadText(SOUS_PHOTO, new Moteur(VISIBLE)), {
    checked: true, findings: [{ where: 'page 1', text: CACHE }],
  });
});

test('point de rupture : une phrase faite des mots de la page passe', async () => {
  const phrase = ligne('Le rapport compte trois annexes.', { y: 400 });
  assert.deepEqual(await signales(pdf([ligne(VISIBLE) + phrase + photo(40, 380, 520, 60)]), VISIBLE), []);
  assert.equal((await signales(SOUS_PHOTO, VISIBLE)).length, 1);
});

test('un texte visible que le moteur ne lit pas est signalé', async () => {
  const entetes = 'Robustesse Fidélité Exactitude Couverture';
  assert.deepEqual(await signales(pdf([ligne(entetes)]), '| : _'), [{ where: 'page 1', text: entetes }]);
});

test('entrée ordinaire : un mot mal lu ne signale rien', async () => {
  assert.deepEqual(await signales(pdf([ligne(VISIBLE)]), VISIBLE.replace('annuel', 'annue1')), []);
});

test('valeurs limites : quatre mots', () => {
  assert.deepEqual(unread('un deux trois sous'.split(' '), ''), []); // « un » est trop court pour compter
  assert.deepEqual(unread('deux trois sous quatre'.split(' '), ''), ['deux trois sous quatre']);
  assert.deepEqual(unread('deux 12 trois le sous quatre'.split(' '), ''), ['deux 12 trois le sous quatre']);
  assert.deepEqual(unread([], ''), []);
});

test('production : accents et casse', () => {
  assert.deepEqual(unread('ÉTÉ À NÎMES PAYÉ HIER'.split(' '), 'été à nîmes payé hier'), []);
});

test('production : page sans texte, le moteur n’est pas appelé', async () => {
  const moteur = new Moteur('');
  assert.deepEqual(await findUnreadText(pdf([photo(0, 0, 595, 842)]), moteur), { checked: true, findings: [] });
  assert.equal(moteur.images.length, 0);
});

test('production : plafond de pages', async () => {
  const moteur = new Moteur(VISIBLE);
  const pages = (n) => pdf(Array(n).fill(ligne(VISIBLE)));
  assert.equal((await findUnreadText(pages(3), moteur, { maxPages: 2 })).checked, false);
  assert.equal(moteur.images.length, 2);
  assert.equal((await findUnreadText(pages(2), moteur, { maxPages: 2 })).checked, true);
});

test('production : moteur en panne ou réponse inattendue', async () => {
  for (const lecture of [new Error('arrêt'), null, { text: 'x' }]) {
    await assert.rejects(findUnreadText(SOUS_PHOTO, new Moteur(lecture)), OCRUnavailable);
  }
});

test('le moteur par défaut lit data.text de tesseract.js, sur une image PNG', async () => {
  const recus = [];
  const moteur = new TesseractEngine({ recognize: async (png) => { recus.push(png); return { data: { text: VISIBLE } }; } });
  assert.deepEqual((await findUnreadText(pdf([ligne(VISIBLE)]), moteur)).findings, []);
  assert.equal(recus[0].subarray(1, 4).toString(), 'PNG');
});

test('production : très long', () => {
  const debut = performance.now();
  assert.equal(unread(Array(200_000).fill('dissimulé'), VISIBLE.repeat(1000)).length, 1);
  assert.ok(performance.now() - debut < 20_000);
});
