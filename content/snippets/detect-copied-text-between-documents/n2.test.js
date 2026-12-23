// Le modèle est remplacé par un double : ces tests prouvent la plomberie.
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { FakeEncoder } from '../_harness/fake-model.mjs';
import { sharedPassages } from './n0.js';
import { EncodingFailed, MAX_SENTENCES, MODEL_NAME, candidatePairs } from './n2.js';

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

const FILTRE = "Rincez le filtre à l’eau claire une fois par semaine, puis laissez-le sécher à l’air libre avant de le remettre en place. Ne branchez jamais l’appareil tant que le filtre est humide.";
const REFORMULE = "Chaque semaine, passez le filtre sous le robinet et attendez qu’il soit sec pour le remonter. Un appareil dont le filtre est mouillé doit rester débranché.";
const COMPOST_A = "Le compost se retourne une fois par mois pour laisser entrer l’air. On y met les épluchures, le marc de café et les feuilles mortes. La viande attire les rats et n’y a pas sa place.";
const COMPOST_B = "Pour réussir son compost, il faut remuer le tas régulièrement afin de l’aérer. Le marc de café et les épluchures vont dedans. Évitez la viande, qui fait venir les rongeurs.";
const encoder = () => new FakeEncoder(1024);

test('point de rupture : deux conseils écrits à part donnent des paires', async () => {
  const apart = await candidatePairs(COMPOST_A, COMPOST_B, { encoder: encoder() });
  const reworded = await candidatePairs(FILTRE, REFORMULE, { encoder: encoder() });
  assert.deepEqual([apart.length, reworded.length], [3, 2]);
  assert.ok([...apart, ...reworded].every((p) => p.status === 'candidate'));
  assert.ok(apart[0].similarity > reworded.at(-1).similarity);
  assert.equal((await candidatePairs(FILTRE, `${COMPOST_A} ${FILTRE}`, { encoder: encoder() }))[0].similarity, 1);
});

test('la reformulation que N0 manque donne des paires ici', async () => {
  assert.deepEqual(sharedPassages(FILTRE, [{ id: 'd', text: REFORMULE }]).passages, []);
  assert.ok((await candidatePairs(FILTRE, REFORMULE, { encoder: encoder() }))[0].there.startsWith('Chaque semaine, passez le filtre'));
});

test('une paire exige que chaque phrase soit la plus proche de l’autre', async () => {
  const pairs = await candidatePairs('Rincez le filtre à grande eau. Rincez le filtre à grande eau tiède.', 'Rincez le filtre à grande eau.', { encoder: encoder() });
  assert.deepEqual(pairs.map((p) => [p.here, p.similarity]), [['Rincez le filtre à grande eau.', 1]]);
});

test('un seul appel, les phrases courtes sautées, les longues coupées', async () => {
  const fake = encoder();
  await candidatePairs(`Merci à vous. ${'mot '.repeat(130)}`, 'Une phrase de cinq mots.\r\n\r\nTitre', { encoder: fake });
  assert.deepEqual(fake.calls.map((call) => call.map((t) => t.split(' ').length)), [[60, 60, 10, 5]]);
  assert.deepEqual(await candidatePairs('quatre mots font peu', FILTRE, { encoder: fake }), []);
});

test('le chargement par défaut, et des lots de trente-deux phrases dans l’ordre', async () => {
  for (let n = 0; n < 2; n += 1) assert.equal((await candidatePairs(FILTRE, REFORMULE)).length, 2);
  assert.deepEqual(globalThis.__loads, [['feature-extraction', MODEL_NAME]]);
  globalThis.__batches.length = 0;
  const text = Array.from({ length: 68 }, (_, i) => `Voici la phrase numéro ${i}.`).join(' ');
  const [top] = await candidatePairs(text, 'Voici la phrase numéro 67.');
  assert.deepEqual([top.here, top.similarity], ['Voici la phrase numéro 67.', 1]);
  assert.deepEqual(globalThis.__batches, [32, 32, 5]);
});

test('un encodeur inutilisable lève', async () => {
  for (const value of [[[1]], [[1], [1], [1], [1, 2]], [[NaN], [NaN], [NaN], [NaN]], null]) {
    await assert.rejects(candidatePairs(FILTRE, REFORMULE, { encoder: { encode: async () => value } }), EncodingFailed);
  }
  const broken = { encode: async () => { throw new Error('boom'); } };
  await assert.rejects(candidatePairs(FILTRE, REFORMULE, { encoder: broken }), EncodingFailed);
});

test('production : vide, limite et volume', async () => {
  assert.deepEqual(await candidatePairs('', FILTRE, { encoder: encoder() }), []);
  assert.deepEqual(await candidatePairs(FILTRE, ' \n ', { encoder: encoder() }), []);
  assert.deepEqual(await candidatePairs(FILTRE, REFORMULE, { encoder: encoder(), limit: 0 }), []);
  assert.equal((await candidatePairs(FILTRE, REFORMULE, { encoder: { encode: async (texts) => texts.map(() => [0, 0]) } })).length, 1);
  const line = 'Une phrase de cinq mots. ';
  await assert.rejects(candidatePairs(line.repeat(MAX_SENTENCES + 1), FILTRE, { encoder: encoder() }), /more than 2,000 sentences: compare the documents in parts/);
  const started = Date.now();
  await candidatePairs(line.repeat(MAX_SENTENCES), 'É\xa0🚚 a b c d. '.repeat(MAX_SENTENCES), { encoder: new FakeEncoder(32) });
  assert.ok(Date.now() - started < 60_000);
});
