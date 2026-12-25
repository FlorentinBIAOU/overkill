/**
 * Decide whether an agent that keeps calling tools should be stopped.
 *
 * Rung N0. Call check() after each tool call with the steps so far, each one a
 * tool name, its arguments and what came back. Two rules stop the run. The same
 * block of steps, one to MAX_PERIOD long, ends the history REPEATS times in a
 * row, with the same arguments and the same results: a loop. Or the run reaches
 * max_steps, whatever it was doing: the cap your framework already offers, kept
 * here as the net under the first rule. Check that one first: the sources of this
 * entry show it at ten turns, at thousands of steps, or absent by default.
 *
 * A retry passes because the result is part of the comparison: two identical
 * failures followed by a success are not three identical steps. Waiting on a job
 * is different, the answer stays "pending" for a while, so name those tools in
 * "patience" with the number of identical answers you accept. Same for a tool
 * that answers "ok" to a repeated action, such as scrolling.
 *
 * Before comparing, results lose what VOLATILE lists: the run times that the
 * tools named there print in their usual summary, a time such as 22:04:03 opening a
 * log line that carries a level or a failure, the address of a Python object. So
 * "3 failed in 0.42s" matches "3 failed in 0.39s". Terminal colours, and Windows or
 * Unix line ends, do not count either. This errs both ways. Any other
 * value that changes on each call, such as a request number or a date inside the
 * text, hides the loop: only the cap stops it, until you add its pattern to
 * "volatile". And when one of the listed values is the only sign of progress, as in
 * "10:00:00 INFO row imported", the run is stopped by mistake: remove the pattern,
 * or name the tool in "patience".
 *
 * A result can be a text, an object, or JSON written out as a text, as some frameworks
 * return it: each string in it is read with its real line ends. JSON in the middle of
 * a text, or a Python dict turned into a text by str(), is not decoded: its run times
 * can stay, and hide the loop. Decode it before the call.
 *
 * An agent that rewords its arguments at each try, or inserts a different step
 * between repeats, is not seen either. "No loop found" never means "making progress".
 *
 * Results are cleaned only when the same call comes back with another answer, and the
 * time that takes follows their length. The latency given here is for results of a few
 * hundred lines that differ at each call; shorter ones take less, and JSON takes longer
 * than the same text.
 *
 * Pass JSON-like values: what comes from a model or a tool call over JSON.
 */

export const MAX_STEPS = 50;
export const REPEATS = 3;
export const MAX_PERIOD = 5;

const STAMP = String.raw`(?:[0-9]{4}[-/][0-9]{2}[-/][0-9]{2}[T ])?[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[.,][0-9]+)?(?:Z|[+-][0-9]{2}:?[0-9]{2})?`;
const RUN_TIME = String.raw`(?:[0-9]+[.][0-9]+ ?(?:seconds?|m?s)|[0-9]+ ?ms)`;
// What changes from one run to the next without meaning anything changed. Text
// in a capturing group is kept, the rest of the match is blanked. Lines are matched
// one by one: "^" and "$" are the ends of a line.
export const VOLATILE = [
  // log line
  String.raw`^(\[?)${STAMP}(?=.*\b(?:DEBUG|INFO|WARN|WARNING|ERROR|FATAL|[Ee]rror|[Ff]ailed|[Rr]efused|[Dd]enied|timed out)\b)`,
  // wget
  String.raw`^(--)${STAMP}(?=--)`,
  // Python object
  String.raw`( at )0x[0-9a-fA-F]+(?=>)`,
  // node --test
  String.raw`(duration_ms"?:? ?)[0-9.]+`,
  // unittest
  String.raw`^(Ran [0-9]+ tests? in )${RUN_TIME}`,
  // pytest
  String.raw`((?:[0-9] (?:subtests )?(?:passed|failed|skipped|deselected|xfailed|xpassed|rerun|warnings?|errors?)|no tests ran) in )[0-9.]+s(?: \([0-9:]+\))?`,
  // go test, Jest, Vitest
  String.raw`^( *(?:[✓✔✕×✖❯]|ok|PASS|FAIL|--- [A-Z]+:)(?:[ \t].*)?)[ \t]\(?${RUN_TIME}\)?$`,
  // Mocha
  String.raw`^( *[0-9]+ passing )\([0-9]+(?:ms|s|m)\)`,
  // Jest, Vitest, PHPUnit
  String.raw`^( *(?:Time:|Duration) +)(?:${RUN_TIME}|[0-9:]+[.][0-9]+)(?:, estimated [0-9]+ s| \((?:transform|import|setup|collect|tests|environment|prepare|worker) .*\))?`,
  // Vitest
  String.raw`^( *Start at +)[0-9:]+$`,
  // Maven
  String.raw`(Time elapsed: |Total time: +)[0-9.:]+ (?:s|min)|(Finished at: )${STAMP}`,
  // RSpec, Cargo, Vite
  String.raw`(^[^\w\n"]{0,4}(?:Finished|Done|built)(?: .*)? in |; finished in )(?:[0-9]+ minutes? )?${RUN_TIME}(?: \(files took .*\))?`,
  // Gradle, npm
  String.raw`^((?:BUILD [A-Z]+|up to date(?:, audited .*)?|(?:added|removed|changed) [0-9]+ packages?.*) in )(?:[0-9]+m )?[0-9]+m?s`,
  // curl
  String.raw`((?:timed out|port [0-9]+) after )[0-9]+ (?:ms|milliseconds)`,
  // shell
  String.raw`^((?:real|user|sys)[ \t])[0-9]+m[0-9.]+s`,
];
// Colours and end-of-line codes of a terminal, then every way to end a line.
const COLOUR = /\x1b\[[0-9;]*[mK]/g;
const LINE_END = /\r\n|[\r\u2028\u2029]/g;
// A text that holds JSON, and each string in it, with the colon that follows a key.
const JSON_TEXT = /^[ \t\r\n]*[{["].*[}\]"][ \t\r\n]*$/s;
const JSON_STRING = /("[^"\\]*(?:\\.[^"\\]*)*"?)([ \t\r\n]*:)?/gs;

/**
 * Return { decision: 'continue' | 'stop', reason, cycle, repeats }.
 *
 * "steps" is the run so far, oldest first: { tool, args, result }.
 * "patience" maps a tool name to the identical repeats it is allowed to reach.
 * "volatile" lists the regular expressions of what to blank in results.
 * "cycle" is the length of the block that repeats, null without a loop.
 */
export function check(steps, { maxSteps = MAX_STEPS, repeats = REPEATS, patience = {}, volatile = VOLATILE } = {}) {
  if (!steps?.length) return answer('continue', 'there is no step yet');
  const [same, last] = [comparer(steps, new RegExp(volatile.join('|'), 'gmu')), steps.length - 1];
  for (let period = 1; period <= Math.min(MAX_PERIOD, steps.length); period++) {
    let [wanted, looping] = [repeats, true];
    try {
      const allowed = ({ tool }) => (Object.hasOwn(patience, tool) ? patience[tool] : repeats);
      wanted = Math.max(...steps.slice(-period).map(allowed));
      if (steps.length < period * wanted) continue;
      // Each step against the one a block earlier, from the end: most runs stop at the first pair.
      for (let i = last; looping && i > last - period * (wanted - 1); i--) looping = same(i, i - period);
    } catch {
      return answer('stop', 'a step cannot be read');
    }
    if (looping) {
      return answer('stop', period === 1
        ? 'the same call keeps giving the same result, apart from colours, line ends and the values listed as volatile'
        : 'the same calls and results keep coming back, apart from colours, line ends and the values listed as volatile', period, wanted);
    }
  }
  if (steps.length >= maxSteps) return answer('stop', 'the step cap is reached');
  return answer('continue', 'no repeat long enough at the end of the run');
}

/** same(i, j) for two steps. Results are blanked last, once each, only if the calls match. */
function comparer(steps, pattern) {
  const call = once((i) => {
    if (typeof steps[i].tool !== 'string') throw new TypeError('a step needs a tool name');
    return JSON.stringify([steps[i].tool, stable(steps[i].args)]);
  });
  const raw = once((i) => stable(steps[i].result));
  const blanked = once((i) => blank(typeof steps[i].result === 'string' ? steps[i].result : raw(i), pattern));
  return (i, j) => call(i) === call(j) && (raw(i) === raw(j) || blanked(i) === blanked(j));
}

/** The text without its volatile values. In JSON, each string is read first, with its real line ends. */
function blank(text, pattern) {
  const inside = (whole, string, colon) => {
    try {
      return colon ? whole : JSON.stringify(blank(JSON.parse(string), pattern));
    } catch {
      return whole;
    }
  };
  // The groups come first, then the position of the match, which is a number.
  return (JSON_TEXT.test(text) ? text.replace(JSON_STRING, inside) : text).replace(COLOUR, '').replace(LINE_END, '\n')
    .replace(pattern, (_, ...found) => found.slice(0, found.findIndex(Number.isInteger)).join(''));
}

const once = (compute, known = new Map()) => (i) => {
  if (!known.has(i)) known.set(i, compute(i));
  return known.get(i);
};

// JSON with object keys in order, so that {a, b} and {b, a} are the same call.
const stable = (value) => JSON.stringify(value ?? null, (_, v) => (v && typeof v === 'object' && !Array.isArray(v)
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v));

const answer = (decision, reason, cycle = null, repeats = null) => ({ decision, reason, cycle, repeats });
