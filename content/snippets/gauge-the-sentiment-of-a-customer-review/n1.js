/**
 * Read the tone of an unrated review with a naive Bayes classifier trained on
 * your own rated reviews.
 *
 * Rung N1. The star ratings you already hold are the labels: nobody has to
 * annotate anything. The model counts words and pairs of words in the positive,
 * mixed and negative reviews, so it learns the vocabulary of your trade, and
 * "pas terrible" is a pair of its own.
 *
 * It only knows what it was trained on. A review with no known word comes back
 * "unknown". A label you have no example of is never predicted.
 */

export const MAX_CHARS = 20_000;

const tooLong = (text) => text.length > MAX_CHARS && [...text].length > MAX_CHARS;

/** Words and pairs of neighbouring words. A pair never crosses punctuation. */
export function features(text) {
  const plain = text.toLowerCase().normalize('NFD').replace(/[\p{Mn}\p{Cf}]/gu, '');
  const found = [];
  for (const clause of plain.split(/[.!?;,:\n]+/)) {
    const words = clause.match(/[a-z]+/g) ?? [];
    for (const word of words) found.push(word);
    for (let i = 1; i < words.length; i += 1) found.push(`${words[i - 1]} ${words[i]}`);
  }
  return found;
}

/** Fit on [text, stars] pairs. Rows without text or with a rating off the scale are skipped. */
export function train(rated, scale = 5) {
  const counts = { positive: new Map(), mixed: new Map(), negative: new Map() };
  const documents = new Map();
  const vocabulary = new Set();
  const totals = { positive: 0, mixed: 0, negative: 0 };
  for (const [text, stars] of rated) {
    const words = features([...(text ?? '')].slice(0, MAX_CHARS).join(''));
    if (!words.length || typeof stars !== 'number' || !(stars >= 1 && stars <= scale)) continue;
    const position = (stars - 1) / (scale - 1);
    const label = position >= 0.75 ? 'positive' : position <= 0.25 ? 'negative' : 'mixed';
    for (const word of words) {
      counts[label].set(word, (counts[label].get(word) ?? 0) + 1);
      vocabulary.add(word);
    }
    totals[label] += words.length;
    documents.set(label, (documents.get(label) ?? 0) + 1);
  }
  if (!documents.has('positive') || !documents.has('negative')) {
    throw new RangeError('training needs at least one positive and one negative review');
  }
  return { counts, documents, vocabulary, totals };
}

/**
 * Return label, reason and margin (gap in log-probability to the runner-up).
 * minMargin is yours to set on reviews kept aside: below it, the answer is "unknown".
 */
export function predict(model, text, minMargin = 0) {
  if (tooLong(text ?? '')) return { label: 'unknown', margin: null, reason: 'text too long to read' };
  const words = features(text ?? '').filter((w) => model.vocabulary.has(w));
  if (!words.length) return { label: 'unknown', margin: null, reason: 'no word seen in training' };
  const all = [...model.documents.values()].reduce((a, b) => a + b, 0);
  const scores = [...model.documents].map(([label, seen]) => {
    const total = model.totals[label] + model.vocabulary.size;
    let score = Math.log(seen / all);
    for (const word of words) score += Math.log(((model.counts[label].get(word) ?? 0) + 1) / total);
    return [label, score];
  });
  scores.sort((a, b) => b[1] - a[1]);
  const margin = scores[0][1] - scores[1][1];
  if (margin < minMargin) return { label: 'unknown', margin, reason: 'two labels too close' };
  return { label: scores[0][0], margin, reason: 'most probable label' };
}
