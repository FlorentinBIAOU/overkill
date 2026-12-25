/**
 * Pair the sentences of two documents that are closest in meaning, for a human to read.
 *
 * Rung N2, for what N0 does not find: a passage reworded throughout, or translated.
 * A self-hosted multilingual sentence encoder turns every sentence into a vector.
 * A pair is kept when each sentence is the other's closest one, and the pairs are
 * returned from the most similar down.
 *
 * They are candidates, never evidence of copying. Cosine similarity is defined for
 * any two sentences: two texts written separately on the same subject get pairs
 * too, and nothing here tells them from a rewording. That is why there is no
 * threshold and every pair is marked "candidate".
 *
 * Sentences under five words are skipped. The model reads a limited number of tokens
 * per text, so long sentences are cut into pieces of sixty words. Every call encodes
 * everything again: store the vectors if you compare the same documents often.
 *
 * The JavaScript file loads a conversion of the model: languages and licence are on
 * the card of the original model, and the card of the conversion gives neither.
 */

// Converted from sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2, whose card
// lists French and gives licence Apache-2.0. The card of this conversion gives neither.
export const MODEL_NAME = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const MAX_SENTENCES = 2_000; // per document: every sentence is compared with every other
const BATCH = 32; // memory grows with the number of sentences encoded together

export class EncodingFailed extends Error {}

let loaded;

function defaultEncoder() {
  loaded ??= (async () => {
    const { pipeline } = await import('@huggingface/transformers');
    const extract = await pipeline('feature-extraction', MODEL_NAME);
    return {
      async encode(texts) {
        const vectors = [];
        for (let i = 0; i < texts.length; i += BATCH) {
          vectors.push(...(await extract(texts.slice(i, i + BATCH), { pooling: 'mean' })).tolist());
        }
        return vectors;
      },
    };
  })().catch((error) => {
    loaded = undefined;
    throw error;
  });
  return loaded;
}

function sentences(text) {
  const pieces = [];
  for (const sentence of text.split(/(?<=[.!?…])\s+|\n[^\S\n]*\n/)) {
    const words = sentence.split(/\s+/).filter(Boolean);
    for (let i = 0; words.length >= 5 && i < words.length; i += 60) pieces.push(words.slice(i, i + 60).join(' '));
  }
  return pieces;
}

async function encode(encoder, texts) {
  let vectors;
  try {
    vectors = (await encoder.encode(texts)).map((vector) => Array.from(vector, Number));
  } catch (error) {
    throw new EncodingFailed(String(error));
  }
  if (vectors.length !== texts.length || vectors.some((v) => v.length !== vectors[0].length || !v.every(Number.isFinite))) {
    throw new EncodingFailed('one finite vector per sentence was expected');
  }
  return vectors.map((v) => {
    const norm = Math.hypot(...v) || 1;
    return v.map((x) => x / norm);
  });
}

const closest = (row) => row.reduce((best, value, i) => (value > row[best] ? i : best), 0);

/** Pairs of sentences to read, the most similar first. */
export async function candidatePairs(text, other, { encoder, limit = 10 } = {}) {
  const [here, there] = [sentences(text), sentences(other)];
  if (!here.length || !there.length) return [];
  if (Math.max(here.length, there.length) > MAX_SENTENCES) throw new RangeError('more than 2,000 sentences: compare the documents in parts');
  const vectors = await encode(encoder ?? (await defaultEncoder()), [...here, ...there]);
  const [mine, theirs] = [vectors.slice(0, here.length), vectors.slice(here.length)];
  const similarity = mine.map((a) => theirs.map((b) => a.reduce((sum, x, d) => sum + x * b[d], 0)));
  const back = theirs.map((_, j) => closest(similarity.map((row) => row[j])));
  const pairs = similarity.map(closest).flatMap((j, i) => (back[j] === i
    ? [{ here: here[i], there: there[j], similarity: Math.round(similarity[i][j] * 1e4) / 1e4, status: 'candidate' }]
    : []));
  return pairs.sort((p, q) => q.similarity - p.similarity).slice(0, limit);
}
