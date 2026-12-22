/**
 * Swap personal data for numbered tokens before a model call, then put it back.
 *
 * Rung N0. Deterministic, no dependency. `swapOut` returns the text to
 * send and a vault; `putBack` takes the answer and the vault. The call in
 * between is yours: nothing here opens a connection.
 *
 * It replaces what has a shape (email address, phone number, IBAN, long digit
 * run such as a card or social security number) and what you already know: pass
 * the names and addresses of the customer record in `known`. It does not see a
 * name you did not pass, a postal address, a date of birth, a user name, or what
 * the text tells about somebody.
 *
 * Every spelling gets its own token, which is what makes the return exact:
 * "Claire" and "CLAIRE" are two tokens. Since a value replaced by mistake comes
 * back too, the patterns are loose on purpose: a false positive costs the model
 * one word, a miss sends somebody's data out.
 *
 * Keep one vault per conversation, on your side, and pass it again at each turn
 * so that tokens stay stable. A vault shared between two people would let one
 * type "[PERSON_1]" and read the other's name. If the answer is JSON or HTML,
 * parse or escape it before putting values back.
 */

const PATTERNS = {
  // The lookbehind starts a match only at the beginning of a word: without it,
  // a long run of letters with no @ takes quadratic time.
  EMAIL: /(?<![\p{L}\p{N}_.+-])[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+/gu,
  IBAN: /(?<![\p{L}\p{N}_])[A-Za-z]{2}\p{Nd}{2}(?: ?[A-Z0-9]){11,30}(?![\p{L}\p{N}_])/gu,
  // 0, 00 or + then eight to fourteen digits, or the North American 3-3-4.
  // A date followed by a time has as many digits: it is left alone.
  PHONE: new RegExp(
    '(?<![\\p{L}\\p{N}_+])(?!\\p{Nd}{2}([ ./-])\\p{Nd}{2}\\1(?:19|20)\\p{Nd}{2}(?!\\p{Nd}))(?:\\+|00|0)(?:[ ./()-]{0,3}\\p{Nd}){8,14}(?!\\p{Nd})' +
      '|(?<![\\p{L}\\p{N}_])\\(?\\p{Nd}{3}\\)?[ .-]\\p{Nd}{3}[ .-]\\p{Nd}{4}(?![\\p{L}\\p{N}_])',
    'gu',
  ),
  NUMBER: /(?<![\p{L}\p{N}_])\p{Nd}(?:[ .-]?\p{Nd}){11,23}(?![\p{L}\p{N}_])/gu,
};
// Models escape brackets in Markdown, or change the case: both are read back.
const TOKEN = /\\?\[([A-Za-z]+)\\?_(\d+)\\?\]/g;
// Words of three letters found in names and everywhere else.
const SMALL_WORDS = new Set(['des', 'les', 'del', 'der', 'den', 'van', 'von', 'the', 'mme', 'mrs']);

/** The text without accents or invisible characters, and where each character came from. */
function fold(text) {
  let [plain, index] = ['', 0];
  const origin = [];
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
  const words = fold(value)[0].match(/[\p{L}\p{N}_]+/gu) ?? [];
  const alone = kind === 'PERSON' ? words.filter((w) => w.length > 2 && !SMALL_WORDS.has(w.toLowerCase())) : [];
  return [words, ...alone.map((word) => [word])].filter((needle) => needle.length).map((needle) => (
    new RegExp(`(?<![\\p{L}\\p{N}_])${needle.join('[^\\p{L}\\p{N}_]{0,3}')}(?![\\p{L}\\p{N}_])`, 'giu')));
}

const nameOf = (match) => `[${match[1].toUpperCase()}_${match[2]}]`;

/** `known` maps a value to its kind: { 'Claire Fontaine': 'PERSON' }. Returns [safe text, vault]. */
export function swapOut(text, known = {}, vault = {}) {
  const issued = new Map(Object.entries(vault));
  const [plain, origin] = fold(text);
  const finders = [
    ...Object.entries(PATTERNS),
    ...Object.entries(known).flatMap(([value, kind]) => needles(value, kind).map((needle) => [kind, needle])),
  ];
  const spans = finders.flatMap(([kind, finder]) => (
    [...plain.matchAll(finder)].map((m) => [m.index, m.index + m[0].length, kind])));

  // Longest first, so that a name never breaks the email address it sits in.
  const covered = new Uint8Array(plain.length);
  const kept = [];
  for (const [start, end, kind] of spans.sort((a, b) => (b[1] - b[0]) - (a[1] - a[0]))) {
    if (covered.subarray(start, end).includes(1)) continue;
    covered.fill(1, start, end);
    kept.push([origin[start], origin[end], kind]);
  }

  const tokens = new Map([...issued].map(([token, value]) => [value, token]));
  const taken = new Set([...[...text.matchAll(TOKEN)].map(nameOf), ...issued.keys()]); // a token typed by the author is not ours
  let [out, last] = ['', 0];
  const counts = {};
  for (const [start, end, kind] of kept.sort((a, b) => a[0] - b[0])) {
    const value = text.slice(start, end);
    while (!tokens.has(value)) {
      counts[kind] = (counts[kind] ?? 0) + 1;
      const token = `[${kind}_${counts[kind]}]`;
      if (!taken.has(token)) {
        tokens.set(value, token);
        issued.set(token, value);
      }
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
  return {
    text: answer.replace(TOKEN, (...match) => issued.get(nameOf(match)) ?? match[0]),
    missing: [...issued.keys()].filter((token) => !seen.has(token)),
    unknown: [...seen].filter((token) => !issued.has(token)).sort(),
  };
}
