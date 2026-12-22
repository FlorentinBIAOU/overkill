/**
 * Turn a question into a database query, with a catalogue of known phrases.
 *
 * Level N0, no dependency. You list the phrases your colleagues use: measures,
 * groupings, filter values, periods, and words that change nothing. The code reads
 * the question against that list, longest phrase first, and writes the SQL
 * itself. The question never becomes SQL: values go in as parameters.
 *
 * The rule that keeps it honest: every word must be in the catalogue. "Orders
 * outside Paris" is refused because "outside" is unknown, instead of being answered
 * as "orders in Paris". The refusal lists the words, so you know what to add next.
 *
 * Call `prepare` once with the catalogue, and again when its values change; then call
 * `translate` for each question. On a long list of values, `prepare` is the slow part.
 *
 * The caller's part:
 * - point `source` at a view with one row per thing measured, or sums will count
 *   the same row several times;
 * - never put a word in `ignore` that changes the answer: "not", "except",
 *   "average", "since", "month", "city";
 * - build filters from the values in your database, and periods from a calendar:
 *   "march 2026" is a first day, and the first day after it. A phrase with two
 *   meanings is refused, so one dirty value does not block the others;
 * - show `reading` next to the result. No period named means every date;
 * - run the query with a read-only account.
 *
 * Not handled: rankings ("the best customer"), comparisons, "since", several
 * values for one filter. They are refused as long as their words stay out of the
 * catalogue.
 */

export const MAX_LENGTH = 300; // characters in a question
const SEPARATORS = /[?!.,:;'’‘()"«»“”„…–—\u{2011}-]/gu;
const KINDS = ['measures', 'groups', 'filters', 'periods', 'ignore'];

/** Lower case, no accents, no punctuation. Signs such as < or % stay. */
export function words(text) {
  const plain = text.toLowerCase().replace(SEPARATORS, ' ').normalize('NFKD');
  return plain.replace(/\p{Mn}/gu, '').split(/\s+/).filter(Boolean);
}

/** Index every phrase of the catalogue, as words, with its kind and its meaning. */
export function prepare(catalogue) {
  const index = new Map();
  for (const kind of KINDS) {
    const entries = catalogue[kind] ?? {};
    for (const phrase of Array.isArray(entries) ? entries : Object.keys(entries)) {
      const key = words(phrase).join(' ');
      let entry = { kind, meaning: kind === 'ignore' ? null : entries[phrase] };
      if (index.has(key) && JSON.stringify(index.get(key)) !== JSON.stringify(entry)) {
        entry = { kind: 'ambiguous', meaning: null };
      }
      if (key) index.set(key, entry);
    }
  }
  const longest = [...index.keys()].reduce((most, key) => Math.max(most, key.split(' ').length), 0);
  return { index, longest, source: catalogue.source, date: catalogue.date };
}

const refuse = (reason, listed = []) => ({ sql: null, reason, words: listed });

/** Return the SQL, its parameters and its reading, or a refusal. `prepared` comes from `prepare`. */
export function translate(question, { index, longest, source, date }) {
  if ([...question].length > MAX_LENGTH) return refuse('question too long');
  const asked = words(question);
  const found = Object.fromEntries([...KINDS, 'ambiguous'].map((kind) => [kind, new Map()]));
  const unknown = [];
  for (let position = 0; position < asked.length; ) {
    let size = Math.min(longest, asked.length - position);
    while (size > 0 && !index.has(asked.slice(position, position + size).join(' '))) size -= 1;
    if (size > 0) {
      const phrase = asked.slice(position, position + size).join(' ');
      const { kind, meaning } = index.get(phrase);
      const key = JSON.stringify(meaning ?? phrase);
      if (!found[kind].has(key)) found[kind].set(key, { phrase, meaning });
    } else unknown.push(asked[position]);
    position += size || 1;
  }

  const phrases = (kind) => [...found[kind].values()].map((entry) => entry.phrase);
  const meanings = (kind) => [...found[kind].values()].map((entry) => entry.meaning);
  const filters = meanings('filters');
  if (unknown.length) return refuse('words outside the catalogue', unknown);
  if (found.ambiguous.size) return refuse('phrases with two meanings', phrases('ambiguous'));
  if (found.measures.size === 0) return refuse('no measure named');
  if (found.measures.size > 1) return refuse('several measures named', phrases('measures'));
  if (found.periods.size > 1) return refuse('several periods named', phrases('periods'));
  if (new Set(filters.map(([column]) => column)).size < filters.length) {
    return refuse('two values for the same filter', phrases('filters'));
  }

  const tests = filters.map(([column]) => `${column} = ?`);
  const params = filters.map(([, value]) => value);
  for (const [start, end] of meanings('periods')) {
    tests.push(`${date} >= ? AND ${date} < ?`);
    params.push(start, end);
  }
  const numbers = phrases('groups').map((_, i) => i + 1).join(', ');
  let sql = `SELECT ${[...meanings('groups'), ...meanings('measures')].join(', ')} FROM ${source}`;
  if (tests.length) sql += ` WHERE ${tests.join(' AND ')}`;
  if (numbers) sql += ` GROUP BY ${numbers} ORDER BY ${numbers}`;
  const reading = Object.fromEntries(KINDS.slice(0, 4).map((kind) => [kind, phrases(kind)]));
  return { sql, params, reading };
}
