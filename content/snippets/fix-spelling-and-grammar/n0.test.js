/**
 * Le serveur LanguageTool est remplacé par ses propres réponses, enregistrées le
 * 23 décembre 2026 sur la version 6.6 (règles françaises d'origine) : elles sont
 * recopiées ici, réduites aux champs que l'extrait lit.
 *
 * Ce que ces tests prouvent : ce que l'extrait fait de ces réponses. Ce qu'ils ne
 * prouvent pas : ce que répondra une autre version de LanguageTool.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FakeLLM } from '../_harness/fake-llm.mjs';
import { CheckUnavailable, MAX_CHARACTERS, apply, check } from './n0.js';
import { correct } from './n3.js';

// [texte, [[place, longueur, règle, type, propositions, message]]]
const RECORDED = [
  ["J'ai envoyer le colis.",[[5,7,"R_VAVOIR_VINF","uncategorized",["envoyé"],"Un participe passé est attendu après l’auxiliaire avoir."]]],
  ["La place sera attribuer demain.",[]],
  ["Angélique Kidjo est née à Ouidah.",[[26,6,"FR_SPELLING_RULE","misspelling",["Guida","Quidam","Oudan","Ouides","Oujda"],"Faute de frappe possible trouvée."]]],
  ["Le client a rembourser 150 000 FCFA.",[[10,12,"A_INFINITIF","uncategorized",["à rembourser"],"La préposition « à » est généralement placée avant un verbe à l’infinitif."]]],
  ["Les enfant joue 😀.\r\nIl à mangé.",[[0,10,"D_N","uncategorized",["L'enfant","Les enfants"],"Le déterminant s’accorde avec le nom « enfant »."],[24,7,"A_INFINITIF","uncategorized",["a mangé","à manger"],"Un verbe conjugué ou un infinitif semble plus approprié."]]],
  ["Les clients sont satisfaits.",[]],
  ["Les clientes est satisfait.",[[13,3,"ACCORD_SUJET_VERBE","uncategorized",["sont"],"Le verbe devrait être à la 3ᵉ personne du pluriel."],[17,9,"ETRE_VPPA_OU_ADJ","uncategorized",["satisfaite"],"Vérifiez l’accord en genre et en nombre de « satisfait », le féminin semble plus probable."]]],
  ["L'école est fermé.",[[12,5,"ETRE_VPPA_OU_ADJ","uncategorized",["fermée"],"Le mot masculin « fermé » n’est pas accordé en genre avec le mot féminin « école »."]]],
  ["Koffi N'Guessan habite à Abomey-Calavi.",[[0,5,"FR_SPELLING_RULE","misspelling",["Bouffi","Coffin","Kiffis","Sofi","Kiffa"],"Faute de frappe possible trouvée."],[8,7,"FR_SPELLING_RULE","misspelling",["Gaussan"],"Faute de frappe possible trouvée."],[25,6,"FR_SPELLING_RULE","misspelling",["Abîme-y","Atomes","Arômes","Atome","Abdomen"],"Faute de frappe possible trouvée."],[32,6,"FR_SPELLING_RULE","misspelling",["Calvi","Calai"],"Faute de frappe possible trouvée."]]],
  ["Aïssatou Diallo et son frère habite à Thiès.",[[0,8,"FR_SPELLING_RULE","misspelling",["Aussitôt","Pistou","Ascou","Issou"],"Faute de frappe possible trouvée."],[9,6,"FR_SPELLING_RULE","misspelling",["Dirlo"],"Faute de frappe possible trouvée."]]],
  ["Je viendrais demain à 10 h.",[[3,9,"COND_VS_FUTUR","uncategorized",["viendrai"],"Vérifiez si le verbe « viendrais » ne devrait pas être au futur plutôt qu’au conditionnel."]]],
  ["Kidjo chante.",[[0,5,"FR_SPELLING_RULE","misspelling",["Vidéo","Rideau","Fidji","Hindou","Kilo"],"Faute de frappe possible trouvée."]]],
];

/** Rejoue la réponse enregistrée. Un texte inconnu est une erreur du test. */
const server = async ({ text }) => ({
  warnings: { incompleteResults: false },
  matches: RECORDED.find(([known]) => known === text)[1].map(([offset, length, id, issueType, values, message]) => ({
    offset, length, message, rule: { id, issueType }, replacements: values.map((value) => ({ value })) })),
});

const found = async (text, names = []) => (await check(text, 'fr', { names, post: server })).found;
const seen = async (text, names) => (await found(text, names)).map((m) => [m.before, m.choices.slice(0, 1)]);

test('point de rupture : une faute sans remarque', async () => {
  assert.deepEqual(await seen('La place sera attribuer demain.'), []);
  assert.deepEqual(await seen("J'ai envoyer le colis."), [['envoyer', ['envoyé']]]);
});

test('point de rupture : un nom africain est pris pour une faute', async () => {
  assert.deepEqual(await seen('Kidjo chante.'), [['Kidjo', ['Vidéo']]]);
  assert.deepEqual(await seen('Kidjo chante.', ['Angélique Kidjo']), []);
});

test('verdict : N0 et N3 sur le point de rupture', async () => {
  // R4. La réponse de N3 est écrite ici : cela montre ce qu'un modèle apporterait, pas qu'il le fait.
  let text = 'La place sera attribuer demain.';
  assert.deepEqual(await seen(text), []);
  const client = new FakeLLM({ response: { text: 'La place sera attribuée demain.' } });
  assert.equal((await correct(text, 'French', client)).text, 'La place sera attribuée demain.');
  // Et l'inverse : ce que le modèle laisse, N3 n'en dit rien, quand N0 le relève.
  text = 'Je viendrais demain à 10 h.';
  assert.deepEqual(await correct(text, 'French', new FakeLLM({ response: { text } })), { text, changes: [] });
  assert.deepEqual(await seen(text), [['viendrais', ['viendrai']]]);
});

test('une règle peut proposer la mauvaise sortie', async () => {
  assert.deepEqual((await found('Le client a rembourser 150 000 FCFA.')).map((m) => m.choices), [['à rembourser']]);
});

test('entrées banales', async () => {
  assert.deepEqual(await seen('Les clientes est satisfait.'), [['est', ['sont']], ['satisfait', ['satisfaite']]]);
  assert.deepEqual(await seen('Les clients sont satisfaits.'), []);
  assert.deepEqual(await seen("Koffi N'Guessan habite à Abomey-Calavi."), [
    ['Koffi', ['Bouffi']], ['Guessan', ['Gaussan']], ['Abomey', ['Abîme-y']], ['Calavi', ['Calvi']]]);
  assert.deepEqual(await seen("Koffi N'Guessan habite à Abomey-Calavi.", ["Koffi N'Guessan", 'ABOMEY-CALAVI']), []);
});

test('une règle de grammaire porte encore sur un nom donné', async () => {
  assert.deepEqual(await seen("L'école est fermé.", ['fermé']), [['fermé', ['fermée']]]);
});

test('ce qui est rendu pour une faute', async () => {
  const [{ message, ...mistake }, ...rest] = await found("L'école est fermé.");
  assert.ok(message.startsWith('Le mot masculin') && rest.length === 0);
  assert.deepEqual(mistake, {
    start: 12, end: 17, before: 'fermé', unknown_word: false, choices: ['fermée'], rule: 'ETRE_VPPA_OU_ADJ' });
});

test('apply écrit les choix, et eux seuls', async () => {
  const text = 'Les clientes est satisfait.';
  const [est, satisfait] = await found(text);
  assert.equal(apply(text, [[est, 'sont'], [satisfait, 'satisfaites']]), 'Les clientes sont satisfaites.');
  assert.equal(apply(text, [[est, 'sont']]), 'Les clientes sont satisfait.');
  assert.equal(apply(text, []), text);
});

test('production : emoji et fins de ligne Windows', async () => {
  const text = 'Les enfant joue 😀.\r\nIl à mangé.';
  const list = await found(text);
  assert.deepEqual(list.map((m) => text.slice(m.start, m.end)), ['Les enfant', 'à mangé']);
  assert.equal(apply(text, [[list[0], 'Les enfants'], [list[1], 'a mangé']]), 'Les enfants joue 😀.\r\nIl a mangé.');
});

test('production : accents décomposés', async () => {
  const result = await check("L'école est fermé.".normalize('NFD'), 'fr', { post: server });
  assert.equal(result.text, "L'école est fermé.");
  assert.deepEqual(result.found.map((m) => m.before), ['fermé']);
});

test('production : un signe inconnu n’est pas avalé', async () => {
  const post = async () => ({ matches: [{ offset: 0, length: 1, message: '?', replacements: [],
    rule: { id: 'X', issueType: 'misspelling' } }] });
  assert.equal((await check('∆ oui', 'fr', { names: ['Awa'], post })).found.length, 1);
});

test('production : vide et plafond', async () => {
  const never = async () => assert.fail('aucun appel attendu');
  assert.deepEqual(await check('', 'fr', { post: never }), { text: '', found: [] });
  assert.deepEqual((await check(' \r\n', 'fr', { post: never })).found, []);
  await assert.rejects(check('a'.repeat(MAX_CHARACTERS + 1), 'fr', { post: never }),
    { name: 'RangeError', message: 'text longer than 20000 characters' });
  assert.deepEqual((await check('😀'.repeat(MAX_CHARACTERS), 'fr', { post: async () => ({ matches: [] }) })).found, []);
});

test('production : grand texte', async () => {
  const text = 'Les enfant. '.repeat(1600);
  const matches = Array.from({ length: 1600 }, (_, n) => ({ offset: 12 * n, length: 10, message: '',
    replacements: [{ value: 'Les enfants' }], rule: { id: 'D_N', issueType: 'uncategorized' } }));
  const start = performance.now();
  const result = await check(text, 'fr', { post: async () => ({ matches }) });
  assert.equal(apply(text, result.found.map((m) => [m, 'Les enfants'])), 'Les enfants. '.repeat(1600));
  assert.ok(performance.now() - start < 10_000);
});

test('production : pas lu ne se confond pas avec rien trouvé', async () => {
  const partial = async () => ({ warnings: { incompleteResults: true }, matches: [] });
  await assert.rejects(check('Oui.', 'fr', { post: partial }), (error) => error instanceof CheckUnavailable
    && error.message === 'the server only read a part of the text');
  for (const reply of [{}, { matches: null }, null]) {
    await assert.rejects(check('Oui.', 'fr', { post: async () => reply }), CheckUnavailable);
  }
  const down = async () => { throw new TypeError('connexion refusée'); };
  await assert.rejects(check('Oui.', 'fr', { post: down }), (error) => error instanceof CheckUnavailable
    && error.message.startsWith('no usable reply'));
});

test('la requête part vers votre serveur', async () => {
  const before = globalThis.fetch;
  try {
    let sent;
    globalThis.fetch = async (url, { method, body }) => {
      sent = [url, method, String(body)];
      return { ok: true, json: async () => ({ matches: [] }) };
    };
    assert.deepEqual((await check('Il à soif.')).found, []);
    assert.deepEqual(sent, ['http://localhost:8081/v2/check', 'POST', 'text=Il+%C3%A0+soif.&language=fr']);
    globalThis.fetch = async () => ({ ok: false, text: async () => "Error: 'zz' is not a language code" });
    await assert.rejects(check('Oui.', 'zz'), (error) => error instanceof CheckUnavailable && /not a language code/.test(error.message));
  } finally {
    globalThis.fetch = before;
  }
});
