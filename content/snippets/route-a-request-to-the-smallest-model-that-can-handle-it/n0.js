/**
 * Pick the smallest model per task, from a table measured on your own examples.
 *
 * Rung N0. The code that sends a request usually knows which task it is: the
 * "summarise" button, the "translate" screen, the nightly extraction. So the
 * choice is made per task, ahead of time, and nothing guesses the difficulty of a
 * request from its words.
 *
 * buildTable() takes trials: the same requests given to each model, and for each
 * answer whether you accepted it. Each task gets the model that costs least with its
 * failures paid for. `errorCost` is what one bad answer costs you, in the unit of
 * `prices`. When it is low, every task may go to the smallest model: then you need
 * no routing at all.
 *
 * A task tried only a few times proves little, so each one borrows twenty examples
 * at the model's success rate over all tasks. Next to an easy task, the smallest model
 * can therefore get a task it failed on every one of a few tries: the reason then says
 * that a model has fewer than twenty examples. A model with fewer than a hundred
 * examples in total is refused. With few examples and a high `errorCost`, the table
 * can still cost more than sending everything to the largest model: keep some trials
 * aside and compare.
 *
 * route() then reads the table. Before it, `rules` catches the phrases that need no
 * model at all, and only when the phrase is the whole request, up to a thousand
 * characters. Keep there only what means the same thing outside its conversation:
 * "yes" does not. An unmeasured task, or a request longer than anything the chosen
 * model succeeded on in any task, goes to the largest model.
 *
 * Pass as `request` all the text the model will read, conversation and attachments
 * included. The table is as good as the people who accepted the answers, and it
 * expires when a model, a prompt or the kind of request changes.
 */

/** Case, accents, punctuation and spacing removed, so that "Horaires ?" is "horaires". */
export function fold(text) {
  return text.toLowerCase().normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '') // accents and zero-width characters vanish
    .replace(/[\p{P}\p{Z}\p{C}]+/gu, ' ')
    .trim();
}

const NEEDED = 100; // examples per model, all tasks together
const BORROWED = 20; // examples each task borrows, at the model's rate over all tasks
const PHRASE = 1000; // characters; a longer request is never a known phrase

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
  const overall = {};
  for (const model of Object.keys(prices)) {
    const answers = [...seen.values()].flatMap((models) => [...(models.get(model)?.values() ?? [])]);
    if (answers.length < NEEDED) throw new RangeError(`${model}: ${answers.length} examples, ${NEEDED} needed`);
    overall[model] = {
      rate: (answers.filter((a) => a.ok).length + 1) / (answers.length + 2),
      longest: answers.reduce((top, a) => (a.ok ? Math.max(top, a.size) : top), 0),
    };
  }
  const largest = Object.keys(prices).reduce((a, b) => (prices[b] > prices[a] ? b : a));
  const tasks = new Map([...seen].map(([task, models]) => [task, decide(models, prices, errorCost, largest, overall)]));
  return { largest, tasks };
}

function decide(models, prices, errorCost, largest, overall) {
  const count = (model) => {
    const answers = [...(models.get(model)?.values() ?? [])];
    return [answers.length, answers.filter((a) => a.ok).length];
  };
  const cost = (model) => {
    const [total, passed] = count(model);
    const rate = (passed + BORROWED * overall[model].rate) / (total + BORROWED);
    return prices[model] + (1 - rate) * errorCost;
  };
  // Only a model tried on this task can be chosen instead of the largest.
  const tried = [largest, ...[...models.keys()].filter((model) => model !== largest)];
  const best = tried.reduce((a, b) => (cost(b) < cost(a) ? b : a));
  let reason = 'cheaper than the largest model, its failures paid for';
  if (tried.some((model) => count(model)[0] < BORROWED)) {
    reason = 'a model has fewer than 20 examples here: judged mostly on its other tasks';
  } else if (best === largest) {
    reason = 'no smaller model is cheaper once its failures are paid for';
  }
  const [examples, passed] = count(best);
  return { to: best, examples, passed, longest: overall[best].longest, reason };
}

/** { to: 'rule' | a model | null, reason }, and `rule` when one matched. */
export function route(request, task, { largest, tasks }, rules = {}) {
  const size = length(request);
  const asked = fold(request.slice(0, 2 * PHRASE)) || fold(request);
  if (!asked) return { to: null, reason: 'the request holds no text' };
  for (const [phrase, name] of size <= PHRASE ? Object.entries(rules) : []) {
    if (fold(phrase) === asked) return { to: 'rule', rule: name, reason: 'the whole request is a known phrase' };
  }
  const row = tasks.get(task);
  if (!row) return { to: largest, reason: 'this task was never measured' };
  if (row.to !== largest && size > row.longest) {
    return { to: largest, reason: 'longer than any request this model succeeded on' };
  }
  return { to: row.to, reason: row.reason };
}
