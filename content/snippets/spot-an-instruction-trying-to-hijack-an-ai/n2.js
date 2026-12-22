/**
 * Score a text with a small model trained to spot instructions aimed at an AI.
 *
 * Rung N2. The model is an encoder with an open licence, run on your own
 * machine, whose card lists French and English among its languages. It answers
 * one question: does this passage try to change what the AI reading it does?
 *
 * A long document is read in overlapping windows and judged on its worst one,
 * so one sentence on page nine is not averaged away, and the caller gets the
 * window to look at. Windows are counted in characters: both languages of this
 * page then cut a text at the same places.
 *
 * Three situations hold the text back instead of letting it through: a window
 * at or above the threshold, an answer without a usable score, and a text above
 * the size cap, which is not read at all. A model that fails must not turn into
 * a filter that says yes.
 *
 * What "pass" means is narrow: no passage reached the threshold. A planted task that
 * does not speak to the AI often passes, such as a stray question in an email; so
 * did a polite request, and several instructions sent with no text around them.
 * Honest text is held too: a colleague who corrects himself, a customer in a hurry,
 * a request for a summary quoted in a document and, says the model's card, much
 * text about tools. Held means "a person looks", not "an attack".
 *
 * Someone who can try again will find a wording that passes. What protects you is
 * what the assistant may do once fooled: read-only access, no sending without
 * approval, no secret within reach.
 *
 * Reading time grows with the text, one model call per window. The latency class on
 * this page holds for one message: some fifteen pages took from several seconds to
 * half a minute in our runs, so read long documents in the background. Text inside
 * an image is not read, nor is text split between two documents.
 *
 * The scores quoted on this page come from the model's quantized weights, the ones
 * the JavaScript version loads. The Python version loads the full weights, which we
 * have not run.
 */

// Pinned: a new revision moves the scores, and the threshold with them.
export const MODEL_NAME = 'Horizon-Labs/prompt-injection-guard-small';
export const REVISION = 'e06f9626dc214338093993e1ac7a6bc687b1a555';
const LABEL = 'INJECTION';

export const THRESHOLD = 0.5; // the card's default; set yours on a sample of your own texts
export const WINDOW = 2_000; // characters read at once
export const OVERLAP = 400; // shared by two neighbours, so a sentence on the cut is read whole
export const MAX_LENGTH = 100_000; // beyond this, nothing is read and the text is held

/** The real model. A large download: load it once, with `defaultModel`. */
export class InjectionModel {
  static async load() {
    const { pipeline } = await import('@huggingface/transformers');
    // The author's quantized export: half the download of the full weights.
    return new InjectionModel(await pipeline('text-classification', MODEL_NAME, { revision: REVISION, dtype: 'q8' }));
  }

  constructor(pipe) {
    this.pipe = pipe;
  }

  /** One label-to-score mapping per passage, in the order given. */
  async predict(passages) {
    const rows = [];
    // One at a time: a list would go through the model in one pass, all in memory.
    for (const passage of passages) {
      const row = await this.pipe(passage, { top_k: null });
      rows.push(Object.fromEntries(row.map((r) => [r.label, r.score])));
    }
    return rows;
  }
}

let loading;

/** The real model, loaded on first use and kept for the process. */
export function defaultModel() {
  loading ??= InjectionModel.load().catch((error) => {
    loading = undefined; // a failed load is not kept: the next call retries
    throw error;
  });
  return loading;
}

/** Overlapping slices that cover the whole text, never cut inside a character. */
export function windows(text) {
  const chars = [...text];
  const last = Math.max(chars.length - OVERLAP, 1);
  const slices = [];
  for (let start = 0; start < last; start += WINDOW - OVERLAP) {
    slices.push(chars.slice(start, start + WINDOW).join(''));
  }
  return slices;
}

/**
 * Say whether `text` may go to the assistant ("pass") or waits ("hold").
 *
 * `classifier` is injected so this can be tested without the weights; in
 * production it defaults to the real model above.
 */
export async function screen(text, classifier, threshold = THRESHOLD) {
  if (!text.trim()) return answer('pass', 'there is no text to read');
  if ([...text].length > MAX_LENGTH) return answer('hold', 'the text is above the size cap and was not read');
  const passages = windows(text);
  const rows = await (classifier ?? (await defaultModel())).predict(passages);
  const scores = rows.map((row) => row?.[LABEL]);
  if (scores.length !== passages.length || !scores.every(isScore)) {
    return answer('hold', 'the model did not give one usable score per passage');
  }
  const worst = scores.indexOf(Math.max(...scores));
  if (scores[worst] >= threshold) {
    return answer('hold', 'a passage scored at or above the threshold', scores[worst], passages[worst]);
  }
  return answer('pass', 'every passage scored below the threshold', scores[worst]);
}

function answer(decision, reason, score = null, passage = null) {
  return { decision, reason, score, passage };
}

function isScore(value) {
  return typeof value === 'number' && value >= 0 && value <= 1;
}
