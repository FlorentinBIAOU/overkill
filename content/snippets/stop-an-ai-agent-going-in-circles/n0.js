/**
 * Decide whether an agent that keeps calling tools should be stopped.
 *
 * Rung N0. Call check() after each tool call with the steps so far, each one a
 * tool name, its arguments and what came back. Two rules stop the run. The same
 * block of steps, one to MAX_PERIOD long, ends the history REPEATS times in a
 * row, with the same arguments and the same results: a loop. Or the run reaches
 * max_steps, whatever it was doing: the cap your framework already offers, kept
 * here as the net under the first rule.
 *
 * A retry passes because the result is part of the comparison: two identical
 * failures followed by a success are not three identical steps. Waiting on a job
 * is different, the answer stays "pending" for a while, so name those tools in
 * "patience" with the number of identical answers you accept. Same for a tool
 * that answers "ok" to a repeated action, such as scrolling.
 *
 * Timestamps, clock times, UUIDs, memory addresses and run durations are blanked
 * in results before comparing, so "3 failed in 0.42s" matches "3 failed in
 * 0.39s". Any other value that changes on each call, such as a request number in
 * a format of your own, hides the loop from the first rule: only the cap stops it.
 * So does an agent that rewords its arguments at each try, or one that inserts a
 * different step between repeats. "No loop found" never means "making progress".
 *
 * Pass JSON-like values: what comes from a model or a tool call over JSON.
 */

export const MAX_STEPS = 50;
export const REPEATS = 3;
export const MAX_PERIOD = 5;

// What changes from one run to the next without meaning anything changed.
const VOLATILE = new RegExp(
  [
    '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}',
    String.raw`[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(?::[0-9]{2}(?:[.,][0-9]+)?)?(?:Z|[+-][0-9]{2}:?[0-9]{2})?`,
    String.raw`(?<![0-9:])[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.,][0-9]+)?(?![0-9:])`,
    '(?<= at )0x[0-9a-fA-F]+',
    String.raw`(?<=duration_ms:? )[0-9]+(?:\.[0-9]+)?`,
    String.raw`(?<= in )[0-9]+(?:\.[0-9]+)? ?m?s(?![a-zA-Z])`,
    String.raw`\([0-9]+(?:\.[0-9]+)?ms\)`,
  ].join('|'),
  'g',
);

/**
 * Return { decision: 'continue' | 'stop', reason, cycle, repeats }.
 *
 * "steps" is the run so far, oldest first: { tool, args, result }.
 * "patience" maps a tool name to the identical repeats it is allowed to reach.
 * "cycle" is the length of the block that repeats, null without a loop.
 */
export function check(steps, { maxSteps = MAX_STEPS, repeats = REPEATS, patience = {} } = {}) {
  if (!steps?.length) return answer('continue', 'there is no step yet');
  for (let period = 1; period <= Math.min(MAX_PERIOD, steps.length); period++) {
    let wanted;
    let keys;
    try {
      wanted = Math.max(
        ...steps.slice(-period).map(({ tool }) => (Object.hasOwn(patience, tool) ? patience[tool] : repeats)),
      );
      if (steps.length < period * wanted) continue;
      keys = steps.slice(-period * wanted).map(key);
    } catch {
      return answer('stop', 'a step cannot be read');
    }
    if (keys.every((k, i) => k === keys[i % period])) {
      const reason =
        period === 1
          ? 'the same call gave the same result again and again'
          : 'the same sequence of calls and results keeps coming back';
      return answer('stop', reason, period, wanted);
    }
  }
  if (steps.length >= maxSteps) return answer('stop', 'the step cap is reached');
  return answer('continue', 'no repeat long enough at the end of the run');
}

function key({ tool, args, result }) {
  if (typeof tool !== 'string') throw new TypeError('a step needs a tool name');
  const text = typeof result === 'string' ? result : stable(result);
  return JSON.stringify([tool, stable(args), text.replace(VOLATILE, '~')]);
}

// JSON with object keys in order, so that {a, b} and {b, a} are the same call.
const stable = (value) =>
  JSON.stringify(value ?? null, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]))
      : v,
  );

const answer = (decision, reason, cycle = null, repeats = null) => ({ decision, reason, cycle, repeats });
