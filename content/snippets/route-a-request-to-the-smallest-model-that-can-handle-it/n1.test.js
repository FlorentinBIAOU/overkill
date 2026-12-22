// Les essais ci-dessous sont fabriqués : huit tournures, vingt objets, vingt
// petites multiplications, et une étiquette qui dit lesquelles le petit modèle est
// censé réussir. Ils prouvent ce que fait le code de ces étiquettes, pas ce que vaut un modèle réel. L'essai sur
// des réponses publiques est dans le relevé de la fiche.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import * as n0 from './n0.js';
import { chance, route, train, unknownShare } from './n1.js';

const PRIX = { small: 1, large: 20 };
const OBJETS = ('contrat bail devis rapport mail courrier compte-rendu article avis mode-emploi '
  + 'discours formulaire menu planning cahier programme tract catalogue budget dossier').split(' ');
const FACILES = ['Traduis ce {} en anglais', 'Traduis le {} pour un client', 'Corrige les fautes du {}', 'Ne le traduis pas, corrige ce {}'];
const DIFFICILES = ['Résume ce {} en trois points', 'Résume le {} et calcule le total', 'Compare ce {} avec le précédent', 'Ne le résume pas, compare ce {}'];

const CALCULS = Object.keys(PRIX).flatMap((model) => [22, 23].flatMap((b) => Array.from({ length: 10 }, (_, i) => (
  { task: 'chat', model, request: `Combien font ${12 + i} fois ${b}`, passed: true }))));
const ESSAIS = [...CALCULS, ...[[FACILES, true], [DIFFICILES, false]].flatMap(([tournures, petit]) =>
  tournures.flatMap((tournure) => OBJETS.flatMap((objet) => {
    const request = tournure.replace('{}', objet);
    return [{ task: 'chat', model: 'small', request, passed: petit }, { task: 'chat', model: 'large', request, passed: true }];
  })))];
const APPRIS = train(ESSAIS, PRIX, 180);
const vers = (demande, cout) => route(APPRIS, demande, PRIX, cout).to;
const INCONNUS = { to: 'large', chances: {}, reason: 'more than half of its words appear in no trial' };

test('point de rupture : la difficulté est dans les chiffres et non dans les mots', () => {
  const [facile, difficile] = ['31 fois 47', '23654 fois 240578'].map((n) => route(APPRIS, `Combien font ${n}`, PRIX, 100));
  assert.deepEqual(difficile, facile);
  assert.equal(difficile.to, 'small');
  // Témoin : une demande dont les mots portent la difficulté va au gros modèle.
  assert.equal(vers('Compare ce contrat avec le précédent', 100), 'large');
});

test('les mêmes mots dans un autre ordre reçoivent le même modèle', () => {
  const a = route(APPRIS, 'Traduis ce contrat, ne le résume pas', PRIX, 50);
  const b = route(APPRIS, 'Résume ce contrat, ne le traduis pas', PRIX, 50);
  assert.deepEqual([a.to, b.to], ['large', 'large']);
  assert.ok(Math.abs(a.chances.small - b.chances.small) < 1e-12);
  // Témoin : sans la seconde moitié, les deux demandes sont séparées.
  assert.deepEqual([vers('Traduis ce contrat', 50), vers('Résume ce contrat', 50)], ['small', 'large']);
});

test('verdict : dans une boîte ouverte, N1 sépare ce que N0 envoie au même modèle', () => {
  const table = n0.buildTable(ESSAIS, PRIX, 100);
  const demandes = ['Traduis ce règlement en anglais', 'Corrige les fautes du prospectus',
    'Résume ce règlement en trois points', 'Compare ce prospectus avec le précédent'];
  assert.deepEqual(demandes.map((q) => n0.route(q, 'chat', table).to), ['large', 'large', 'large', 'large']);
  assert.deepEqual(demandes.map((q) => vers(q, 100)), ['small', 'small', 'large', 'large']);
});

test('le coût d’une erreur déplace la décision', () => {
  const demande = 'Traduis ce contrat en anglais';
  const rendu = route(APPRIS, demande, PRIX, 100);
  assert.equal(rendu.reason, 'lowest price once the expected failures are paid for');
  assert.ok(rendu.chances.small > 0.8 && rendu.chances.small < rendu.chances.large);
  assert.deepEqual([vers(demande, 100), vers(demande, 10_000)], ['small', 'large']);
  assert.equal(vers('Résume ce contrat en trois points', 10), 'small');
});

test('trop peu d’essais est refusé', () => {
  assert.throws(() => train(ESSAIS, PRIX), /small: 180 distinct requests, 300 needed/);
  const repetes = ESSAIS.filter((e) => e.request === 'Traduis ce contrat en anglais').flatMap((e) => Array(400).fill(e));
  assert.throws(() => train(repetes, PRIX), /small: 1 distinct requests, 300 needed/);
  assert.throws(() => train([], PRIX, 0), RangeError);
});

test('des mots absents des essais vont au gros modèle', () => {
  assert.deepEqual(route(APPRIS, 'Wie lange ist der Laden heute geöffnet', PRIX, 100), INCONNUS);
  // À la limite : la moitié exactement ne suffit pas à écarter.
  assert.equal(unknownShare(APPRIS.get('large'), 'Traduis zzz'), 0.5);
  assert.equal(vers('Traduis zzz', 100), 'small');
  assert.deepEqual(route(APPRIS, 'Traduis zzz yyy', PRIX, 100), INCONNUS);
});

test('une demande plus longue que toute réussite va au gros modèle', () => {
  const juste = 'Traduis ce contrat'.padEnd(APPRIS.get('small').longest);
  assert.equal(vers(juste, 50), 'small');
  assert.deepEqual(route(APPRIS, `${juste} `, PRIX, 50),
    { to: 'large', chances: {}, reason: 'longer than any request a smaller model succeeded on' });
});

test('un modèle sans échec n’est pas certain de réussir', () => {
  assert.equal(chance(APPRIS.get('large'), 'Traduis ce contrat'), 181 / 182);
});

test('celui qui écrit la demande peut la dévier', () => {
  assert.equal(vers('Compare ce contrat', 50), 'large');
  assert.equal(vers('Compare ce contrat, traduis, corrige', 50), 'small');
});

test('production : vide, accents et casse', () => {
  for (const vide of ['', '   ', '\u200b', '👍', '?']) assert.deepEqual(route(APPRIS, vide, PRIX, 100), INCONNUS);
  const attendu = route(APPRIS, 'Résume ce contrat', PRIX, 100).chances.small;
  for (const ecriture of ['Résume ce contrat'.normalize('NFD'), 'RESUME\u00a0CE CONTRAT', '\ufeffrésume ce contrat']) {
    assert.ok(Math.abs(route(APPRIS, ecriture, PRIX, 100).chances.small - attendu) < 1e-12);
  }
});

test('production : un mégaoctet termine vite', () => {
  const debut = performance.now();
  assert.equal(vers('traduis '.repeat(130_000), 100), 'large');
  assert.ok(performance.now() - debut < 20_000);
});

test('production : une mesure mal formée lève', () => {
  assert.throws(() => train([{ model: 'small', request: 'q', passed: 'false' }], PRIX, 1), TypeError);
  for (const [prix, cout] of [[{ small: 0, large: 20 }, 100], [PRIX, 0], [PRIX, NaN], [PRIX, Infinity]]) {
    assert.throws(() => route(APPRIS, 'Traduis', prix, cout), RangeError);
  }
});
