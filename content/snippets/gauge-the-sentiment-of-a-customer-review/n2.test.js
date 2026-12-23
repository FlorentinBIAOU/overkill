// A local double stands for the model: these tests prove the plumbing, not the answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAX_CHARS, MODEL, UnusableAnswer, classify } from './n2.js';

function double(label = '4 stars', score = 0.5) {
  const calls = [];
  const run = async (text) => {
    calls.push(text);
    return [{ label, score }];
  };
  run.calls = calls;
  return run;
}

test('point de rupture : une phrase sans opinion reçoit des étoiles', async () => {
  const got = await classify("J'ai commandé le 3 mars.", double('3 stars'));
  assert.deepEqual([got.label, got.reason], ['mixed', 'stars predicted by the model']);
});

test('point de rupture : un texte trop long n’est pas lu', async () => {
  const run = double();
  const got = await classify('a'.repeat(MAX_CHARS + 1), run);
  assert.deepEqual([got.label, got.reason], ['unknown', 'text too long for this model, not read']);
  assert.equal(run.calls.length, 0);
  assert.equal(MAX_CHARS, 1500);
  assert.equal((await classify('a'.repeat(MAX_CHARS), run)).label, 'positive');
});

test('les cinq étoiles', async () => {
  const labels = [];
  for (let n = 1; n <= 5; n += 1) {
    labels.push((await classify('x', double(n === 1 ? '1 star' : `${n} stars`))).label);
  }
  assert.deepEqual(labels, ['negative', 'negative', 'mixed', 'positive', 'positive']);
  assert.ok(MODEL.includes('multilingual'));
});

test('vide', async () => {
  for (const empty of ['', null, ' \r\n']) assert.equal((await classify(empty, double())).reason, 'no text');
});

test('réponse inutilisable', async () => {
  const answers = [[], null, [{}], [{ label: 'POSITIVE', score: 1 }], [{ label: '9 stars', score: 1 }],
    [{ label: '4 stars' }]];
  for (const answer of answers) {
    await assert.rejects(classify('Bien', async () => answer), UnusableAnswer);
  }
});
