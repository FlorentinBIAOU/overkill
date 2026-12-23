/** Tests du niveau N0 : la bonne page, dans les droits de la personne, mot pour mot. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_PASSAGE, MAX_TERMS, buildIndex, find, split, terms } from './n0.js';

const BASE = [
  { id: 'teletravail', title: 'Télétravail', updated: '2026-03-02', readers: ['tous'],
    text: 'Le télétravail est ouvert après six mois d’ancienneté, à raison de 2 jours par semaine.\n'
      + 'Le télétravail n’est pas ouvert aux stagiaires.' },
  { id: 'conges', title: 'Congés payés', updated: '2025-11-10', readers: ['tous'],
    text: 'Chaque salarié acquiert 2,5 jours ouvrables par mois travaillé.\n'
      + 'La demande se dépose 15 jours avant le départ.' },
  { id: 'frais', title: 'Notes de frais', updated: '2026-01-15', readers: ['tous'],
    text: 'Les notes de frais se déposent avant le 5 du mois suivant.\nUn repas est remboursé jusqu’à 20 €.' },
  { id: 'salaires', title: 'Grille des salaires', updated: '2026-02-01', readers: ['rh'],
    text: 'La prime de télétravail des cadres est fixée par la direction.' },
];

const INDEX = buildIndex(BASE);
const ids = (question, groups = ['tous'], index = INDEX, limit = 3) =>
  find(question, index, groups, limit).passages.map((p) => p.id);

test('point de rupture : la page partage les mots sans répondre', () => {
  const found = find('Quel est le montant de la prime de télétravail ?', INDEX, ['tous']).passages;
  assert.deepEqual(found.map((p) => p.id), ['teletravail']);
  assert.ok(!found[0].text.includes('prime') && !found[0].text.includes('montant'));
  // Témoin : une question à laquelle la base répond rend la phrase qui répond.
  assert.ok(find('Combien de jours de congés par mois ?', INDEX, ['tous']).passages[0].text.includes('2,5 jours'));
});

test('point de rupture : « vacances » ne trouve pas « congés payés »', () => {
  assert.deepEqual(find('Combien de vacances par an ?', INDEX, ['tous']), { searched: 3, passages: [] });
  assert.deepEqual(ids('Combien de congés par an ?'), ['conges']);
});

test('le verbe ne trouve pas le nom', () => {
  // Docstring : « peut-on télétravailler ? » ne trouve pas la page qui dit « télétravail ».
  assert.deepEqual(find('Peut-on télétravailler ?', INDEX, ['tous']), { searched: 3, passages: [] });
  const page = buildIndex([{ id: 'a', title: 'Teleworking', text: 'Teleworking is open to all.', readers: ['tous'] }]);
  assert.deepEqual(find('Can I telework?', page, ['tous']).passages, []);
  assert.equal(find('teleworking', page, ['tous']).passages.length, 1);
});

test('le passage revient mot pour mot avec sa source', () => {
  assert.deepEqual(find('stagiaires', INDEX, ['tous']).passages, [
    { id: 'teletravail', title: 'Télétravail', updated: '2026-03-02', readers: ['tous'], text: BASE[0].text }]);
});

test('droits : un passage interdit n’est ni classé, ni compté, ni mentionné', () => {
  const question = 'prime de télétravail des cadres';
  assert.equal(ids(question, ['tous', 'rh'])[0], 'salaires');
  const without = buildIndex(BASE.filter((d) => d.id !== 'salaires'));
  // Le même résultat que si le document n'existait pas.
  assert.deepEqual(find(question, INDEX, ['tous']), find(question, without, ['tous']));
  assert.deepEqual(find('grille des salaires', INDEX, ['tous']).passages, []);
});

test('droits : sans groupe, rien n’est regardé', () => {
  assert.deepEqual(find('congés', INDEX, []), { searched: 0, passages: [] });
  assert.deepEqual(find('congés', INDEX, ['inconnu']), { searched: 0, passages: [] });
});

test('droits : un groupe donné en chaîne est refusé', () => {
  assert.throws(() => find('congés', INDEX, 'tous'), { name: 'TypeError', message: 'groups must be a list of group names' });
});

test('un document sans groupe ou sans texte est signalé, et les autres passent', () => {
  const index = buildIndex([
    { id: 'a', title: 'A', text: 'secret' },
    { id: 'b', title: 'B', text: 'secret', readers: [] },
    { id: 'c', title: 'C', text: 'secret', readers: 'rh' },
    { id: 'scan', title: 'Scan', text: ' \r\n ', readers: ['tous'] },
    { id: 'vide', title: 'Vide', text: null, readers: ['tous'] },
    BASE[1],
  ]);
  const reason = 'no list of groups allowed to read it';
  assert.deepEqual(index.notIndexed, [
    { id: 'a', reason }, { id: 'b', reason }, { id: 'c', reason },
    { id: 'scan', reason: 'no text in it' }, { id: 'vide', reason: 'no text in it' }]);
  assert.deepEqual(ids('secret congés', ['tous', 'rh', 'r', 'h'], index), ['conges']);
});

test('rien trouvé ne se confond pas avec pas regardé', () => {
  assert.deepEqual(find('piscine', INDEX, ['tous']), { searched: 3, passages: [] });
  for (const question of ['', '   ', '?', 'Qu’est-ce que c’est ?']) {
    assert.deepEqual(find(question, INDEX, ['tous']), { searched: 0, passages: [] });
  }
  assert.deepEqual(find('congés', buildIndex([]), ['tous']), { searched: 0, passages: [] });
});

test('deux versions d’une règle sortent toutes les deux, avec leur date', () => {
  const old = { ...BASE[2], id: 'frais-2019', updated: '2019-05-01' };
  const found = find('remboursement des repas : notes de frais', buildIndex([old, BASE[2]]), ['tous']).passages;
  assert.deepEqual(found.map((p) => [p.id, p.updated]), [['frais-2019', '2019-05-01'], ['frais', '2026-01-15']]);
  const { updated, ...undated } = BASE[2];
  assert.equal(find('frais', buildIndex([undated]), ['tous']).passages[0].updated, null);
});

test('« IT » en capitales est un service, « it » en minuscules un pronom', () => {
  const index = buildIndex([{ id: 'it', title: 'Support', text: 'Appelez l’IT au 4512.', readers: ['tous'] },
    { id: 'autre', title: 'Printer', text: 'Restart it twice.', readers: ['tous'] }]);
  assert.deepEqual(ids('Comment joindre l’IT ?', ['tous'], index), ['it']);
  assert.deepEqual(ids('is it?', ['tous'], index), []);
});

test('mots, accents, pluriels et caractères invisibles', () => {
  assert.deepEqual(terms('Les CONGÉS de l’équipe, 5 jours'), ['conge', 'equipe', '5', 'jour']);
  assert.deepEqual(terms('con\u00adgés \ufeffpayés'), ['conge', 'paye']);
  assert.deepEqual(ids('congé payé'.normalize('NFD')), ['conges']);
  assert.deepEqual(ids('notes\u00a0de\u202ffrais 😀'), ['frais']);
});

test('le découpage respecte lignes et phrases', () => {
  const sentence = `${'a'.repeat(98)}. `;
  assert.deepEqual(split(sentence.repeat(13)).map((p) => p.length), [MAX_PASSAGE - 1, 99]);
  const long = 'a'.repeat(MAX_PASSAGE + 1);
  assert.deepEqual(split(long), [long]); // une phrase plus longue reste entière
  assert.deepEqual(split('\ufeffUn.\r\nDeux.\rTrois.'), ['Un.\nDeux.\nTrois.']);
  const emoji = `${'😀'.repeat(700)}\n${'b'.repeat(499)}`;
  assert.deepEqual(split(emoji), [emoji]);
});

test('l’exception peut tomber dans le passage suivant', () => {
  const text = `Le parking est ouvert à tous. ${'Il se trouve rue Basse. '.repeat(60)}Sauf le dimanche.`;
  const index = buildIndex([{ id: 'p', title: 'Parking', text, readers: ['tous'] }]);
  const [first] = find('Le parking est ouvert à qui ?', index, ['tous']).passages;
  assert.ok(first.text.includes('ouvert à tous') && !first.text.includes('dimanche'));
});

test('limites', () => {
  assert.equal(ids('frais congés télétravail', ['tous'], INDEX, 1).length, 1);
  assert.deepEqual(ids('frais', ['tous'], INDEX, 0), []);
  assert.deepEqual(ids('frais', ['tous'], INDEX, -1), []);
  // À score égal, l'ordre de l'index.
  const twins = [0, 1, 2].map((id) => ({ id, title: '', text: 'même texte', readers: ['tous'] }));
  assert.deepEqual(ids('texte', ['tous'], buildIndex(twins)), [0, 1, 2]);
});

test('production : question énorme, seuls cent mots différents comptent', () => {
  const index = buildIndex([{ id: 'x', title: '', text: 'dernier', readers: ['tous'] }]);
  const padding = Array.from({ length: MAX_TERMS }, (_, i) => `mot${i}`).join(' ');
  assert.deepEqual(ids(`${padding} dernier`, ['tous'], index), []);
  assert.deepEqual(ids(`${padding.slice(0, -6)} dernier`, ['tous'], index), ['x']);
  const started = Date.now();
  find('congés '.repeat(200_000), INDEX, ['tous']);
  assert.ok(Date.now() - started < 30_000);
});

test('production : une base de plusieurs milliers de passages', () => {
  const index = buildIndex(Array.from({ length: 3000 }, (_, i) => ({
    id: i, title: `Page ${i}`, text: `Procédure numéro ${i} du service ${i % 7}. `.repeat(40), readers: ['tous'],
  })));
  const started = Date.now();
  assert.equal(ids('procédure numéro 1234', ['tous'], index)[0], 1234);
  assert.ok(Date.now() - started < 10_000);
});
