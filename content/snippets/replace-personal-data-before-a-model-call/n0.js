/**
 * Swap personal data for numbered tokens before a model call, then put it back.
 *
 * Rung N0. Deterministic, no dependency. `swapOut` returns the text to
 * send and a vault; `putBack` takes the answer and the vault. The call in
 * between is yours: nothing here opens a connection. A message takes a fraction of
 * a millisecond, an email of several pages a few milliseconds in Python.
 *
 * It replaces what has a shape (email address, phone number, IBAN, any run of
 * nine digits or more, spaced or not, which covers cards and the social security
 * numbers of France and the United States) and what you already know: pass the
 * names and addresses of the customer record in `known`.
 *
 * Two values that touch, or have only a "/" or a "-" between them, are both
 * replaced, sometimes under one token. What reads as a date or a dated reference
 * ("2026-0417") is left alone, even inside a phone number ("030 12 10 1985").
 * Part of the data also stays in clear in "06 12 34 56 78 or 79", in
 * "claire/paul@example.org", in a number written with commas or cut by a line
 * break, in an IBAN whose letters are in lower case, and when a known value is
 * stuck to another word ("Claire FontainePaul") or a known address to a figure.
 *
 * Each word of a person's name is also looked for on its own, with two limits: a
 * single letter never is, and a word such as "Van" or "Le", which is an ordinary
 * one too, only with a capital. It does not see a name you did not pass or that is
 * misspelled, a postal address, a date of birth, a user name
 * ("cfontaine84"), or what the text tells about somebody.
 *
 * Every spelling gets its own token, which is what makes the return exact:
 * "Claire" and "CLAIRE" are two tokens. Since a value replaced by mistake comes
 * back too, the patterns are loose on purpose: an amount of nine digits or a range
 * such as "10 000-20 000" becomes a token. That costs the model one word; a miss
 * sends somebody's data out.
 *
 * Keep one vault per conversation, on your side, and pass it again at each turn
 * so that tokens stay stable. A vault shared between two people would let one
 * type "[PERSON_1]" and read the other's name. If the answer is JSON or HTML,
 * parse or escape it before putting values back.
 */

// A known value ends where letters give way to something else, or figures do: "Claire06 12…" is a name, then a number.
const EDGE = '(?:(?<!\\p{L})|(?!\\p{L}))(?:(?<!\\p{Nd})|(?!\\p{Nd}))';
// Two values often touch, or stand with only a "/" or a "-" between them. A run of digits
// therefore has no maximum length: a limit would cut the second number in half.
// TIGHT is a space, a dot, a hyphen or one of the longer dashes from ‐ to ―; WIDE adds the slash and the brackets.
const [TIGHT, WIDE] = ['[ .‐-―-]', '[ ./()‐-―-]{0,3}'];
// 01/02/2026, 2026-02-01, 01/02/26, 02/2026 or invoice 2026-0417: two in a row have as many digits as a number.
const DATE = '(?<!\\d)(?:[0-3]?\\d[ ./-][0-3]?\\d[ ./-](?:19|20)\\d\\d|(?:19|20)\\d\\d[./-][01]\\d[./-]\\d\\d|(?<!\\d/)(?:[0-3]?\\d/[0-3]?\\d/\\d\\d|[01]?\\d/(?:19|20)\\d\\d)(?![ ./]\\d)'
  + '|(?<![\\d)][ ./-])(?<!\\d\\))(?:19|20)\\d\\d-\\d{4}(?![ .-]?\\d))(?!\\d)';
// The two shapes whose end is known, French 2-2-2-2-2 and North American 3-3-4: the next number starts after them.
const SHAPE = `(?<!\\d)(?:0[1-9](?:${TIGHT}?\\d\\d){4}|(?:1${TIGHT})?\\(?\\d{3}\\)?${TIGHT}\\d{3}${TIGHT}\\d{4})(?!\\d)`;
const NEW = `${DATE}|${SHAPE}`;
// A digit, or the A or B of a French social security number from Corsica, as in 1 85 05 2A 006 084.
const DIGIT = `(?:\\d|(?<=2)[ABab](?=${TIGHT}?\\d))`;
const MORE = `(?:${WIDE}(?!${NEW})${DIGIT})`;
const [IBAN, IBAN_END] = ['(?<![A-Za-z0-9])[A-Za-z]{2}\\d\\d(?:[ .-]?[A-Z0-9]){11}', '[A-Z0-9]*(?:(?![A-Za-z0-9])|(?<=\\d)(?=[A-Za-z]))'];
// \d and \w for every alphabet, as Python reads them; \w is always written inside brackets.
const pattern = (source) => new RegExp(source.replaceAll('\\d', '\\p{Nd}').replaceAll('\\w', '\\p{L}\\p{N}_'), 'gu');
const PATTERNS = [
  // The lookbehind starts a match only at the beginning of a word: without it, a long run
  // of letters with no @ takes quadratic time. The outer + takes addresses joined by a sign.
  ['EMAIL', pattern("(?<![\\w.+'&-])[\\w.+'&-]+(?:@[\\w-]+(?:\\.[\\w-]+)+(?:[.+'&-][\\w.+'&-]*(?=@))?)+")],
  ['IBAN', pattern(`(?<![A-Za-z0-9])[A-Za-z]{2}\\d\\d(?:(?:[ .-]?(?!${IBAN})[A-Z0-9]){11,30}|(?:[ .-]?[A-Z0-9]){11,30})${IBAN_END}`)],
  ['IBAN', pattern(`(?<=[A-Za-z0-9])[A-Z]{2}\\d\\d(?:[ .-]?[A-Z0-9]){11,30}${IBAN_END}`)], // stuck to what comes before
  // Read from left to right: a date is stepped over, then a phone starts with 0, 00, + or a "(415)", or has a known shape.
  // A run stops where a new number or a date starts, then, if that left it too short, goes on. Digits left behind join it.
  ['NUMBER', pattern(`(?<DATE>${DATE})|(?<PHONE>(?:${SHAPE}|(?:\\+|(?<!\\d)0|\\((?=\\d{3}\\)[ .-]?\\d{3}))${MORE}{8}|(?:\\+|(?<!\\d)00)(?:${WIDE}${DIGIT}){8,}|(?<!\\d)0(?:${WIDE}(?!${DATE})${DIGIT}){8,})${MORE}*)`
      + `|(?<!\\d)\\d(?:(?:${TIGHT}?(?!${NEW})${DIGIT}){8,}|(?:${TIGHT}?(?!${DATE})${DIGIT}){8,})${MORE}*`)],
];
// Models escape brackets in Markdown, or change the case: both are read back.
const TOKEN = /\\?\[([A-Za-z]+)\\?_(\d+)\\?\]/g;
const TITLES = ['mme', 'mlle', 'mr', 'mrs', 'ms', 'dr'];
// Words found in names and everywhere else: on their own, they need a capital.
const SMALL_WORDS = 'al an as au da de del den der des di do du el en et go he in it la le les lo ma me my no of on or sa se si so su te the to tu un van von we'.split(' ');

/** The text without accents or invisible characters, and where each character came from. */
function fold(text) {
  let [plain, index, origin] = ['', 0, []];
  for (const char of text) {
    const kept = char.normalize('NFKD').replace(/[\p{Mn}\p{Cf}]/gu, '');
    plain += kept;
    for (let i = 0; i < kept.length; i += 1) origin.push(index);
    index += char.length;
  }
  return [plain, [...origin, text.length]];
}

/** The whole value, whatever separates its words; for a person, each word on its own too. */
function needles(value, kind) {
  if (!/^[A-Za-z]+$/.test(kind)) throw new TypeError(`kind '${kind}': letters A to Z only`); // putBack would not read the token back
  const [label, words] = [kind.toUpperCase(), fold(value)[0].match(/[\p{L}\p{N}_]+/gu) ?? []];
  const found = words.length ? [[words.join('[^\\p{L}\\p{N}_]{0,4}'), 'giu']] : [];
  for (const word of label === 'PERSON' ? words : []) {
    const low = word.toLowerCase();
    if (SMALL_WORDS.includes(low)) found.push([`(?:${low[0].toUpperCase()}${low.slice(1)}|${word.toUpperCase()})`, 'gu']);
    else if ([...word].length > 1 && !TITLES.includes(low)) found.push([word, 'giu']);
  }
  return found.map(([needle, flags]) => [label, new RegExp(EDGE + needle + EDGE, flags)]);
}

const nameOf = (match) => `[${match[1].toUpperCase()}_${match[2]}]`;

/** `known` maps a value to its kind, letters A to Z: { 'Claire Fontaine': 'PERSON' }. Returns [safe text, vault]. */
export function swapOut(text, known = {}, vault = {}) {
  const [issued, [plain, origin]] = [new Map(Object.entries(vault)), fold(text)];
  const finders = [...PATTERNS, ...Object.entries(known).flatMap((entry) => needles(...entry))];
  const spans = finders.flatMap(([kind, finder]) => [...plain.matchAll(finder)].flatMap((m) => ( // a date is recognised only to be left alone
    m.groups?.DATE ? [] : [[m.index, m.index + m[0].length, m.groups?.PHONE ? 'PHONE' : kind]])));

  // Two matches that overlap become one, over both and named after the longer: dropping one would leave its end in clear.
  const kept = [];
  for (const [start, end, kind] of spans.sort((a, b) => a[0] - b[0] || b[1] - a[1])) {
    const [first, last, name] = kept.at(-1) ?? [0, 0];
    if (start < last) kept[kept.length - 1] = [first, Math.max(end, last), end - start > last - first ? kind : name];
    else kept.push([start, end, kind]);
  }

  const tokens = new Map([...issued].map(([token, value]) => [value, token]));
  const taken = new Set([...[...text.matchAll(TOKEN)].map(nameOf), ...issued.keys()]); // a token typed by the author is not ours
  let [out, last, counts] = ['', 0, {}];
  for (const [start, end, kind] of kept.map(([first, end, name]) => [origin[first], origin[end], name])) {
    const value = text.slice(start, end);
    if (!tokens.has(value)) {
      do counts[kind] = (counts[kind] ?? 0) + 1; while (taken.has(`[${kind}_${counts[kind]}]`));
      tokens.set(value, `[${kind}_${counts[kind]}]`);
      issued.set(tokens.get(value), value);
    }
    out += text.slice(last, start) + tokens.get(value);
    last = end;
  }
  return [out + text.slice(last), Object.fromEntries(issued)];
}

/** Returns the text, the tokens the answer dropped, and those the vault never issued. */
export function putBack(answer, vault) {
  const issued = new Map(Object.entries(vault));
  const seen = new Set([...answer.matchAll(TOKEN)].map(nameOf));
  const text = answer.replace(TOKEN, (...match) => issued.get(nameOf(match)) ?? match[0]);
  const missing = [...issued.keys()].filter((token) => !seen.has(token));
  return { text, missing, unknown: [...seen].filter((token) => !issued.has(token)).sort() };
}
