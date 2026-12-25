/**
 * Read the tone of a review with a small model that predicts a star rating,
 * hosted by you.
 *
 * Rung N2. nlptown/bert-base-multilingual-uncased-sentiment was fine-tuned on
 * product reviews in six languages, French and English among them, and answers
 * "1 star" to "5 stars". It needs no training data of yours. The weights are
 * downloaded once; the reviews stay on your machine. This is the ONNX copy of
 * those weights, for @huggingface/transformers.
 *
 * It answers on every text, including one that expresses no opinion. A text over
 * the character limit is not read. The model takes 512 tokens (pieces of words),
 * and this pipeline cuts a longer text without saying so. The limit counts
 * characters, and some alphabets use more tokens for as many: a silent cut can
 * still happen below it.
 */

export const MODEL = 'Xenova/bert-base-multilingual-uncased-sentiment';
export const MAX_CHARS = 1_500;

export class UnusableAnswer extends Error {}

/** Build it once and keep it: loading the weights is the slow part. */
export async function loadClassifier() {
  const { pipeline } = await import('@huggingface/transformers');
  return pipeline('text-classification', MODEL);
}

const unread = (reason) => ({ label: 'unknown', stars: null, score: null, reason });

/** Return label, stars predicted (or null), the model score and a reason. */
export async function classify(text, classifier) {
  if (!(text ?? '').trim()) return unread('no text');
  if ([...text].length > MAX_CHARS) return unread('text too long for this model, not read');
  classifier ??= await loadClassifier();
  const answer = await classifier(text);
  const best = Array.isArray(answer) ? answer[0] : undefined;
  const match = /^([1-5]) stars?$/.exec(best?.label ?? '');
  if (!match || typeof best.score !== 'number') {
    throw new UnusableAnswer('expected a label from 1 star to 5 stars');
  }
  const stars = Number(match[1]);
  const label = stars >= 4 ? 'positive' : stars <= 2 ? 'negative' : 'mixed';
  return { label, stars, score: best.score, reason: 'stars predicted by the model' };
}
