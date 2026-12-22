/**
 * Serve a stored answer when a question resembles one already answered.
 *
 * Level N2, similarity match. A sentence encoder you host turns the question
 * into a vector; the closest stored question above `threshold` lends its
 * answer. It catches rewordings that an exact key misses. It also serves the
 * answer to a DIFFERENT question whenever the encoder finds the two close
 * enough, and no threshold separates the two cases for certain.
 *
 * What the code guarantees:
 * - comparison stays inside one `scope` and one `context` (model, instructions,
 *   documents), both matched exactly: only the wording of the question is loose.
 *   A context value that JSON could lose (Blob, Map, class instance, NaN) throws;
 * - the result carries `matched`, the question whose answer is served, and its
 *   `score`: show it to the reader. In a scope shared by several people, that
 *   shows one person's words to another.
 *
 * The caller's part: `scope` comes from your server session, never from the
 * request body; `threshold` is measured on your own question pairs, opposite
 * ones included; `call` throws on a refusal or an answer cut short.
 *
 * This encoder reads 128 tokens and ignores the rest: two long questions with
 * the same opening would look identical. Above `MAX_CHARS` nothing is compared.
 * Entries live in memory, compared one by one: enough to measure, not to operate.
 */
export const MODEL_NAME = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';
export const MAX_CHARS = 120; // a token covers at least one character, so nothing is cut below this

export class EncodingFailed extends Error {}

let loading;

/** Loaded once per process, then kept warm. */
function defaultEncoder() {
  loading ??= (async () => {
    const { pipeline } = await import('@huggingface/transformers');
    const extract = await pipeline('feature-extraction', MODEL_NAME);
    return { encode: async (batch) => (await extract(batch, { pooling: 'mean' })).tolist() };
  })().catch((error) => {
    loading = undefined; // a failed load is tried again on the next question
    throw error;
  });
  return loading;
}

export class SimilarAnswerCache {
  constructor(ttlSeconds, threshold, { encoder, clock = () => Date.now() / 1000 } = {}) {
    if (!(ttlSeconds > 0) || !(threshold > 0 && threshold <= 1)) {
      throw new RangeError('ttlSeconds must be above zero, threshold between 0 and 1');
    }
    Object.assign(this, { ttl: ttlSeconds, threshold, encoder, clock, buckets: new Map() });
  }

  async ask(scope, context, question, call) {
    if (typeof scope !== 'string' || !scope.trim()) {
      throw new TypeError('scope is required: say who may read this answer');
    }
    if ([...question].length > MAX_CHARS) {
      return result(await call(context, question), true, 'question longer than MAX_CHARS, neither compared nor stored');
    }
    const bucket = JSON.stringify([scope, context], faithful);
    const vector = await this.#unit(question);
    const now = this.clock();
    const fresh = (this.buckets.get(bucket) ?? []).filter((e) => now - e.at >= 0 && now - e.at < this.ttl);
    this.buckets.set(bucket, fresh);
    let [best, score] = [null, 0];
    for (const entry of fresh) {
      const cosine = vector.reduce((sum, value, i) => sum + value * entry.vector[i], 0);
      if (best === null || cosine > score) [best, score] = [entry, cosine];
    }
    if (best && score >= this.threshold) {
      return result(best.answer, false, 'a stored question scored at or above the threshold', best.question, score);
    }
    const answer = await call(context, question);
    if (typeof answer === 'string' && answer.trim()) {
      this.buckets.get(bucket).push({ question, vector, answer, at: now });
    }
    return result(answer, true, 'no stored question reached the threshold', null, score);
  }

  async #unit(question) {
    let values;
    try {
      values = Array.from((await (this.encoder ?? await defaultEncoder()).encode([question]))[0], Number);
    } catch (error) {
      throw new EncodingFailed(String(error));
    }
    const norm = Math.hypot(...values);
    if (!(norm > 0 && norm < Infinity)) {
      throw new EncodingFailed('the encoder returned an empty, null or non-finite vector');
    }
    return values.map((value) => value / norm);
  }
}

function result(answer, paid, source, matched = null, score = 0) {
  return { answer, paid, source, matched, score: Math.round(score * 1000) / 1000 };
}

/** Sorts the keys, and refuses a value that JSON would drop or empty without a word. */
function faithful(name, value) {
  const isObject = value !== null && typeof value === 'object' && !Array.isArray(value);
  const parent = isObject ? Object.getPrototypeOf(value) : null;
  const lost = value === undefined ? Array.isArray(this) || this[name] !== undefined : value === null && this[name] !== null;
  const unwritable = ['function', 'symbol'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value));
  if (lost || unwritable || (parent && Object.getPrototypeOf(parent))) {
    throw new TypeError(`"${name}" cannot be written as JSON: pass text, finite numbers, lists or plain objects`);
  }
  return isObject ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value;
}
