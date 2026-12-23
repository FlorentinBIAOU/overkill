/**
 * Guess from the words of a request which model is worth calling.
 *
 * Rung N1. For the open box, where the task says nothing: one question in it is
 * trivial, the next is hard. For each model, a linear classifier on TF-IDF learns
 * from your trials which requests it answered acceptably, then estimates its
 * chance on the new one. The request goes where the price plus the expected cost
 * of a bad answer is lowest, `errorCost` being in the unit of `prices`.
 *
 * It needs graded trials, as the table of N0 does: train() refuses fewer than
 * `minTrials` distinct requests per model, because below a few hundred the words
 * teach little that the length of the request did not already say. A request made
 * mostly of words absent from the trials goes to the largest model: there the
 * estimate would be the average success rate, not an opinion on the request.
 *
 * Pass as `request` all the text the model will read. A smaller model is set
 * aside when that text is longer than anything it succeeded on. Reading takes
 * longer as the request grows.
 *
 * What it reads is words, not difficulty. Two requests with the same words get
 * the same model, whatever their order says. And whoever writes the request can
 * steer it, by adding words that the trials tie to one model.
 */

/** Words of two characters or more, without case or accents, as scikit-learn cuts them. */
function wordsOf(text) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').match(/[\p{L}\p{N}_]{2,}/gu) ?? [];
}

const length = (text) => [...text].length; // code points, as in Python
const sigmoid = (z) => 1 / (1 + Math.exp(-z));

/** One TF-IDF row of length one, as [column, value] pairs. Unknown words are dropped. */
function rowOf({ columns, idf }, text) {
  const counts = new Map();
  for (const j of wordsOf(text).map((word) => columns.get(word))) {
    if (j !== undefined) counts.set(j, (counts.get(j) ?? 0) + 1);
  }
  const row = [...counts].map(([j, n]) => [j, (1 + Math.log(n)) * idf[j]]);
  const norm = Math.hypot(...row.map(([, v]) => v));
  return row.map(([j, v]) => [j, v / norm]);
}

/** Penalised logistic regression, scikit-learn's objective, one weight at a time. */
function fit(rows, labels, width) {
  const cells = Array.from({ length: width + 1 }, () => []); // the last one is the bias
  rows.forEach((row, i) => [...row, [width, 1]].forEach(([j, v]) => cells[j].push([i, v])));
  const weights = new Array(width + 1).fill(0);
  const scores = new Array(rows.length).fill(0);
  for (let sweep = 0, moved = 1; sweep < 20000 && moved > 1e-8; sweep += 1) {
    moved = 0;
    cells.forEach((column, j) => {
      const penalty = j === width ? 0 : 1;
      const slope = column.reduce((sum, [i, v]) => sum + (sigmoid(scores[i]) - labels[i]) * v, penalty * weights[j]);
      const step = slope / column.reduce((sum, [, v]) => sum + (v * v) / 4, penalty); // never overshoots
      weights[j] -= step;
      for (const [i, v] of column) scores[i] -= step * v;
      moved = Math.max(moved, Math.abs(step));
    });
  }
  return weights;
}

/** trials: { model, request, passed }; every priced model needs its own. */
export function train(trials, prices, minTrials = 300) {
  return new Map(Object.keys(prices).map((model) => {
    // One request tried ten times is one example, passed if it always passed.
    const answers = new Map();
    for (const { request, passed } of trials.filter((trial) => trial.model === model)) {
      if (typeof passed !== 'boolean') throw new TypeError('passed must be true or false');
      answers.set(request, (answers.get(request) ?? true) && passed);
    }
    const [total, requests, labels] = [answers.size, [...answers.keys()], [...answers.values()].map(Number)];
    if (total < Math.max(minTrials, 1)) throw new RangeError(`${model}: ${total} distinct requests, ${minTrials} needed`);
    const seen = new Map();
    for (const word of requests.flatMap((r) => [...new Set(wordsOf(r))])) seen.set(word, (seen.get(word) ?? 0) + 1);
    const part = {
      columns: new Map([...seen.keys()].map((word, j) => [word, j])),
      idf: [...seen.values()].map((n) => Math.log((1 + total) / (1 + n)) + 1),
      longest: requests.reduce((top, r) => (answers.get(r) ? Math.max(top, length(r)) : top), 0),
    };
    const passes = labels.filter(Boolean).length;
    // A model that never failed, or never passed, is not certain to go on.
    part.average = (passes + 1) / (total + 2);
    // No class weights: they would shift the probabilities the costs rely on.
    if (passes > 0 && passes < total) part.weights = fit(requests.map((r) => rowOf(part, r)), labels, seen.size);
    return [model, part];
  }));
}

/** The estimated chance that this model's answer would be accepted. */
export function chance(part, request) {
  if (!part.weights) return part.average;
  return sigmoid(rowOf(part, request).reduce((z, [j, v]) => z + part.weights[j] * v, part.weights.at(-1)));
}

/** The share of the request's words that no trial contained; 1 without any word. */
export function unknownShare(part, request) {
  const words = [...new Set(wordsOf(request))];
  return words.length ? words.filter((w) => !part.columns.has(w)).length / words.length : 1;
}

/** { to, reason, chances }: the model, and what each one's chance was. */
export function route(trained, request, prices, errorCost) {
  if (![...Object.values(prices), errorCost].every((p) => p > 0 && p < Infinity)) throw new RangeError('every amount must be positive');
  const models = Object.keys(prices);
  const largest = models.reduce((a, b) => (prices[b] > prices[a] ? b : a));
  const instead = (reason) => ({ to: largest, chances: {}, reason });
  const able = models.filter((m) => m === largest || length(request) <= trained.get(m).longest);
  if (able.length === 1) return instead('longer than any request a smaller model succeeded on');
  if (unknownShare(trained.get(largest), request) > 0.5) return instead('more than half of its words appear in no trial');
  const chances = Object.fromEntries(able.map((model) => [model, chance(trained.get(model), request)]));
  const cost = (model) => prices[model] + (1 - chances[model]) * errorCost;
  const best = able.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  return { to: best, chances, reason: 'lowest price once the expected failures are paid for' };
}
