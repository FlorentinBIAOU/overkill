/**
 * Pick the smallest model per task, from a table measured on your own examples.
 *
 * Rung N0. The code that sends a request usually knows which task it is: the
 * "summarise" button, the "translate" screen, the nightly extraction. So the
 * choice is made per task, ahead of time, and nothing guesses the difficulty of
 * a request from its words.
 *
 * buildTable() takes trials: the same requests given to each model, and for each
 * answer whether you accepted it. A smaller model gets the task when it costs
 * less than the largest one with its failures paid for. `errorCost` is what one
 * bad answer costs you, in the unit of `prices`. The estimate is pessimistic for
 * the smaller model and optimistic for the largest (95% Wilson interval), so a
 * handful of examples is not enough, and the dearer a mistake, the more examples
 * it takes.
 *
 * route() then reads the table. Before it, `rules` catches the phrases that need
 * no model at all, and only when the phrase is the whole request. Keep there only
 * what means the same thing outside its conversation: "yes" does not. An
 * unmeasured task, or a request longer than anything the chosen model succeeded
 * on, goes to the largest model.
 *
 * Pass as `request` all the text the model will read, conversation and
 * attachments included. The table is as good as the people who accepted the
 * answers, and it expires when a model, a prompt or the kind of request changes.
 */

/** Case, accents, punctuation and spacing removed, so that "Horaires ?" is "horaires". */
export function fold(text) {
  return text.toLowerCase().normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '') // accents and zero-width characters vanish
    .replace(/[\p{P}\p{Z}\p{C}]+/gu, ' ')
    .trim();
}

/** The range the true pass rate plausibly lies in, given this many examples. */
export function wilson(passed, total) {
  const z = 1.96;
  const centre = passed + (z * z) / 2;
  const spread = z * Math.sqrt((passed * (total - passed)) / total + (z * z) / 4);
  return [(centre - spread) / (total + z * z), (centre + spread) / (total + z * z)];
}

const length = (text) => [...text].length; // code points, as in Python

/** trials: { task, model, request, passed }. Returns the largest model, and one row per task. */
export function buildTable(trials, prices, errorCost) {
  const amounts = [...Object.values(prices), errorCost];
  if (amounts.length < 3 || !amounts.every((p) => Number.isFinite(p) && p > 0)) {
    throw new RangeError('prices needs two models, and every amount must be positive');
  }
  const seen = new Map();
  for (const { task, model, request, passed } of trials) {
    if (!Object.hasOwn(prices, model) || typeof passed !== 'boolean') {
      throw new TypeError('each trial needs a priced model, and true or false in passed');
    }
    if (!seen.has(task)) seen.set(task, new Map());
    const models = seen.get(task);
    if (!models.has(model)) models.set(model, new Map());
    // One request tried ten times is one example, passed if it always passed.
    const answers = models.get(model);
    const before = answers.get(fold(request)) ?? { size: 0, ok: true };
    answers.set(fold(request), { size: Math.max(before.size, length(request)), ok: before.ok && passed });
  }
  const largest = Object.keys(prices).reduce((a, b) => (prices[b] > prices[a] ? b : a));
  const tasks = new Map([...seen].map(([task, models]) => [task, decide(models, prices, errorCost, largest)]));
  return { largest, tasks };
}

function decide(models, prices, errorCost, largest) {
  const answersOf = (model) => [...(models.get(model)?.values() ?? [])];
  const passedOf = (model) => answersOf(model).filter((a) => a.ok);
  const cost = (model, side) => {
    const total = answersOf(model).length;
    const rate = total ? wilson(passedOf(model).length, total)[side] : 1;
    return prices[model] + (1 - rate) * errorCost;
  };
  let best = largest;
  let bestCost = cost(largest, 1);
  for (const model of models.keys()) {
    if (model !== largest && cost(model, 0) < bestCost) {
      best = model;
      bestCost = cost(model, 0);
    }
  }
  return {
    to: best,
    examples: answersOf(best).length,
    passed: passedOf(best).length,
    longest: passedOf(best).reduce((top, a) => Math.max(top, a.size), 0),
    reason: best === largest
      ? 'no smaller model is proven cheaper once its failures are paid for'
      : 'cheaper than the largest model, its failures paid for',
  };
}

/** { to: 'rule' | a model | null, reason }, and `rule` when one matched. */
export function route(request, task, { largest, tasks }, rules = {}) {
  const asked = fold(request);
  if (!asked) return { to: null, reason: 'the request holds no text' };
  for (const [phrase, name] of Object.entries(rules)) {
    if (fold(phrase) === asked) return { to: 'rule', rule: name, reason: 'the whole request is a known phrase' };
  }
  const row = tasks.get(task);
  if (!row) return { to: largest, reason: 'this task was never measured' };
  if (row.to !== largest && length(request) > row.longest) {
    return { to: largest, reason: 'longer than any request this model succeeded on' };
  }
  return { to: row.to, reason: row.reason };
}
