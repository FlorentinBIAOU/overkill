// Le modèle est remplacé par un double : ces tests prouvent la plomberie.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { FakeEncoder } from '../_harness/fake-model.mjs';
import { EncodingFailed, MAX_SENTENCES, MODEL_NAME, closestSentences } from './n2.js';

const FAKE = `
  import { FakeEncoder } from ${JSON.stringify(new URL('../_harness/fake-model.mjs', import.meta.url).href)};
  export async function pipeline(task, model) {
    (globalThis.__loads ??= []).push([task, model]);
    globalThis.__batches = [];
    const fake = new FakeEncoder(1024);
    return async (batch) => { globalThis.__batches.push(batch.length); const v = await fake.encode(batch); return { tolist: () => v }; };
  }`;
register(`data:text/javascript,${encodeURIComponent(`export async function resolve(s, c, next) {
  if (s === '@huggingface/transformers') return { url: 'data:text/javascript,' + encodeURIComponent(${JSON.stringify(FAKE)}), shortCircuit: true };
  return next(s, c);
}`)}`);

const DOCS = [
  { id: 'cgv', text: 'Le client dispose de 14 jours. Le contrat n\'est pas renouvelable.' },
  { id: 'rapport', text: 'Rien ne montre que le produit est sans danger.' },
];
const encoder = () => new FakeEncoder(1024);

test('point de rupture : une citation venue de nulle part reçoit des candidats', async () => {
  const found = await closestSentences('les girafes dorment debout', DOCS, { encoder: encoder() });
  assert.equal(found.length, 3);
  assert.ok(found.every((c) => c.status === 'candidate'));
  const [top] = await closestSentences('Le client dispose de 14 jours.', DOCS, { encoder: encoder() });
  assert.equal(top.similarity, 1);
});

test('une phrase qui dit le contraire est proposée comme les autres', async () => {
  const [top] = await closestSentences('le produit est sans danger', DOCS, { encoder: encoder() });
  assert.deepEqual([top.id, top.status], ['rapport', 'candidate']);
});

test('un seul appel, et des phrases coupées à soixante mots', async () => {
  const fake = encoder();
  await closestSentences('x', [{ id: 'd', text: 'mot '.repeat(130) }], { encoder: fake });
  assert.equal(fake.calls.length, 1);
  assert.deepEqual(fake.calls[0].slice(1).map((p) => p.split(' ').length), [60, 60, 10]);
});

test('le chargement par défaut', async () => {
  assert.equal((await closestSentences('le délai', DOCS)).length, 3);
  await closestSentences('le délai', DOCS);
  assert.deepEqual(globalThis.__loads, [['feature-extraction', MODEL_NAME]]);
});

test('l’encodeur par défaut lit les phrases par lots de trente-deux, dans l’ordre', async () => {
  globalThis.__batches.length = 0;
  const text = Array.from({ length: 69 }, (_, i) => `Phrase numéro ${i}.`).join(' ');
  const [top] = await closestSentences('Phrase numéro 68.', [{ id: 'd', text }]);
  assert.deepEqual([top.sentence, top.similarity], ['Phrase numéro 68.', 1]);
  assert.deepEqual(globalThis.__batches, [32, 32, 6]);
});

test('un encodeur inutilisable lève', async () => {
  for (const value of [[[1]], [[1], [1], [1], [1, 2]], [[NaN], [NaN], [NaN], [NaN]], null]) {
    await assert.rejects(closestSentences('le délai', DOCS, { encoder: { encode: async () => value } }), EncodingFailed);
  }
  const broken = { encode: async () => { throw new Error('boom'); } };
  await assert.rejects(closestSentences('le délai', DOCS, { encoder: broken }), EncodingFailed);
});

test('production : vide, limite et volume', async () => {
  const options = { encoder: encoder() };
  assert.deepEqual(await closestSentences('  ', DOCS, options), []);
  assert.deepEqual(await closestSentences('x', [], options), []);
  assert.deepEqual(await closestSentences('le délai', DOCS, { ...options, limit: 0 }), []);
  await assert.rejects(closestSentences('x', [{ id: 'd', text: 'a. '.repeat(MAX_SENTENCES + 1) }], options), /too many sentences/);
  const started = Date.now();
  await closestSentences('é 🚚', [{ id: 'd', text: 'Une phrase. '.repeat(MAX_SENTENCES) }], { encoder: new FakeEncoder(32) });
  assert.ok(Date.now() - started < 30_000);
});
