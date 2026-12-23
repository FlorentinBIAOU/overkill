/**
 * Find the sentences closest in meaning to a quote that was reworded.
 *
 * Rung N2, for what N0 does not find: the idea said again in other words. A
 * self-hosted multilingual sentence encoder turns the quote and every sentence of
 * your documents into vectors, and the closest sentences are returned.
 *
 * They are candidates, never proof. Cosine similarity is defined for any two
 * texts, so a quote that comes from nowhere also gets candidates, and nothing
 * here says that a sentence and the quote state the same thing. Read them.
 *
 * The model reads a limited number of tokens per text, so long sentences are cut
 * into pieces of sixty words. Every call encodes every sentence again: store the
 * vectors if the documents do not change.
 */

// Its card lists French among its languages; licence Apache-2.0.
export const MODEL_NAME = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const MAX_SENTENCES = 20_000;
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
  for (const sentence of text.split(/(?<=[.!?…])\s+|\n\s*\n/)) {
    const words = sentence.split(/\s+/).filter(Boolean);
    for (let i = 0; i < words.length; i += 60) pieces.push(words.slice(i, i + 60).join(' '));
  }
  return pieces;
}

function unit(vector) {
  const values = Array.from(vector, Number);
  const norm = Math.hypot(...values);
  return norm ? values.map((v) => v / norm) : values;
}

/** `documents` are objects with keys id and text. Best candidates first. */
export async function closestSentences(quote, documents, { encoder, limit = 3 } = {}) {
  const found = documents.flatMap((d) => sentences(d.text).map((s) => [d.id, s]));
  if (!quote.trim() || !found.length) return [];
  if (found.length > MAX_SENTENCES) throw new RangeError('too many sentences: search fewer documents at a time');
  const model = encoder ?? (await defaultEncoder());
  let vectors;
  try {
    vectors = (await model.encode([quote, ...found.map(([, s]) => s)])).map(unit);
  } catch (error) {
    throw new EncodingFailed(String(error));
  }
  if (vectors.length !== found.length + 1) throw new EncodingFailed('one vector per text was expected');
  if (vectors.some((v) => v.length !== vectors[0].length || !v.every(Number.isFinite))) {
    throw new EncodingFailed('vectors of different sizes, or not finite');
  }
  const scored = found.map(([id, sentence], i) => {
    const dot = vectors[i + 1].reduce((sum, v, d) => sum + v * vectors[0][d], 0);
    return { id, sentence, similarity: Math.round(dot * 1e4) / 1e4, status: 'candidate' };
  });
  return scored.sort((a, b) => b.similarity - a.similarity).slice(0, limit);
}
