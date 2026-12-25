/**
 * Score an order with a small model trained on your own past frauds, then weigh
 * the score against what each mistake costs.
 *
 * Rung N1. Six numbers per order: the four counts of N0, the amount divided by
 * the shop's usual amount, and whether the account is new. A logistic regression
 * gives each a weight, and returns the probability that the order is a fraud.
 *
 * Frauds are rare, and that sets two traps. A model that flags nothing is right
 * nearly every time, so accuracy says nothing. And the usual remedy, giving
 * frauds and honest orders the same total weight, inflates the scores: they are
 * no longer probabilities, and comparing them with your costs stops making sense.
 * So no reweighting here. The threshold moves instead, order by order.
 *
 * An order goes to "verify" when what you expect to lose by letting it through
 * exceeds what you expect to lose by bothering an honest buyer. Both amounts are
 * yours, in the smallest unit of your currency. Count the dispute fee in the
 * loss: with a free order and no fee, there would be nothing to lose.
 *
 * "not-scored" is not "honest": the order, or one of the two amounts, held a
 * missing or unusable number. Decide beforehand what happens then.
 *
 * Training wants at least fifty confirmed frauds, a rule of thumb rather than a
 * guarantee. A dispute can come months after the order: leave out orders too
 * recent to have been disputed, or the model learns that they were honest.
 * Test it on orders later than the ones it learnt from.
 *
 * Written out rather than pulled from a library: Newton's method on seven
 * coefficients fits in this file, and lands where scikit-learn does.
 */

const FEATURES = [
  'cards_on_account',
  'accounts_on_card',
  'declines_on_card',
  'declined_cards_on_ip',
  'amount_ratio',
  'new_account',
];
const MIN_FRAUDS = 50;

/** Logarithms, so that forty cards do not weigh ten times as much as four. */
function vector(order) {
  const values = FEATURES.map((name) => (typeof order?.[name] === 'boolean' ? Number(order[name]) : order?.[name]));
  return values.every((v) => typeof v === 'number' && v >= 0 && v < 1e12) ? values.map(Math.log1p) : null;
}

/** Solves a·x = b by elimination, largest pivot first. */
function solve(a, b) {
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < m.length; c += 1) {
    const pivot = m.reduce((best, row, r) => (r >= c && Math.abs(row[c]) > Math.abs(m[best][c]) ? r : best), c);
    [m[c], m[pivot]] = [m[pivot], m[c]];
    for (let r = 0; r < m.length; r += 1) {
      const factor = m[r][c] / m[c][c];
      if (r !== c) m[r] = m[r].map((v, k) => v - factor * m[c][k]);
    }
  }
  return m.map((row, i) => row[m.length] / row[i]);
}

const probability = (weights, x) => 1 / (1 + Math.exp(-x.reduce((sum, v, i) => sum + v * weights[i], 0)));

/** Centres each column and divides by its spread; a constant column is left alone. */
function scaler(rows) {
  const mean = FEATURES.map((_, i) => rows.reduce((s, r) => s + r[i], 0) / rows.length);
  const spread = mean.map((m, i) => Math.sqrt(rows.reduce((s, r) => s + (r[i] - m) ** 2, 0) / rows.length));
  return (row) => [1, ...row.map((v, i) => (v - mean[i]) / (spread[i] > 1e-9 ? spread[i] : 1))];
}

/** `frauds` holds one true or false per order, in the same order. */
export function train(orders, frauds) {
  const rows = orders.map(vector);
  if (rows.length !== frauds.length || rows.includes(null)) {
    throw new RangeError('every order needs a label and six non-negative numbers');
  }
  const count = frauds.filter(Boolean).length;
  if (Math.min(count, rows.length - count) < MIN_FRAUDS) {
    throw new RangeError('too few frauds, or too few honest orders, to train on');
  }
  const scale = scaler(rows);
  const xs = rows.map(scale);
  let weights = Array(FEATURES.length + 1).fill(0);
  for (let step = 0; step < 30; step += 1) {
    // Small penalty on every weight but the first, which carries the fraud rate.
    const gradient = weights.map((w, i) => (i ? w : 0));
    const curve = weights.map((_, i) => weights.map((__, j) => (i && i === j ? 1 : 0)));
    xs.forEach((x, n) => {
      const p = probability(weights, x);
      x.forEach((v, i) => {
        gradient[i] += (p - (frauds[n] ? 1 : 0)) * v;
        x.forEach((u, j) => { curve[i][j] += p * (1 - p) * v * u; });
      });
    });
    const move = solve(curve, gradient);
    weights = weights.map((w, i) => w - move[i]);
  }
  return { scale, weights };
}

/** A positive number: not text, not a missing value, not a boolean. */
const amount = (value) => typeof value === 'number' && value > 0 && value < 1e15;

/** Never throws on an order or an amount: what cannot be scored says so. */
export function decide(model, order, lossIfFraud, costOfVerifying) {
  const row = vector(order);
  if (row === null || !amount(lossIfFraud) || !amount(costOfVerifying)) return { status: 'not-scored', probability: null };
  const p = probability(model.weights, model.scale(row));
  const risky = p * lossIfFraud > (1 - p) * costOfVerifying;
  return { status: risky ? 'verify' : 'no-signal', probability: p };
}
