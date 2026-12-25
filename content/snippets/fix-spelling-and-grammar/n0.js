/**
 * Find the mistakes of a text with LanguageTool, on a server of your own.
 *
 * Rung N0. LanguageTool is the open source checker: a dictionary, plus rules
 * written by hand for each language. It says where, why, and offers
 * replacements. It runs on your machine, and the text stays there:
 *
 *     java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081
 *
 * Nothing is corrected on its own, for two reasons the tests show. The
 * dictionary does not know most African names, and offers a common word
 * instead: "Vidéo" for "Kidjo". And a rule can offer the wrong way out: "Le
 * client a rembourser", for "a remboursé" (has paid back), only gets "à
 * rembourser" (to be refunded). Somebody picks, then `apply` writes.
 *
 * Give `names` the names your texts use: people, towns, brands, and the words
 * of your country. They are no longer reported as unknown, whatever their case.
 * A rule of grammar can still fire on them. The spelling of a name is not
 * checked either way.
 *
 * An empty list means that no rule fired, not that the text is right: "La place
 * sera attribuer demain" gets no remark. When the server did not read the whole
 * text, the call throws instead of returning a short list.
 *
 * The free public server of LanguageTool refuses automated requests: run yours.
 */

const SERVER = 'http://localhost:8081/v2/check';
export const MAX_CHARACTERS = 20_000; // near this size a check takes seconds; send a longer text section by section
const TIMEOUT = 30_000; // milliseconds: the first call loads the dictionaries

/** The server could not be reached, refused, or read only a part of the text. */
export class CheckUnavailable extends Error {}

/** The one request this snippet makes. */
export async function post(fields) {
  const response = await fetch(SERVER, {
    method: 'POST', body: new URLSearchParams(fields), signal: AbortSignal.timeout(TIMEOUT) });
  // An unknown language, for example.
  if (!response.ok) throw new Error((await response.text()).slice(0, 200));
  return response.json();
}

/** The mistakes found, in order. Places are counted in the `text` returned. */
export async function check(text, language = 'fr', { names = [], post: send = post } = {}) {
  if ([...text].length > MAX_CHARACTERS) throw new RangeError(`text longer than ${MAX_CHARACTERS} characters`);
  // é can be one character or two (e + accent), and the dictionary only knows the first form.
  const clean = text.normalize('NFC');
  if (!clean.trim()) return { text: clean, found: [] };
  let reply;
  try {
    reply = await send({ text: clean, language });
  } catch (error) {
    throw new CheckUnavailable(`no usable reply: ${error}`);
  }
  if (reply?.warnings?.incompleteResults) throw new CheckUnavailable('the server only read a part of the text');
  if (!Array.isArray(reply?.matches)) throw new CheckUnavailable('no usable reply: no matches');

  const known = new Set(names.flatMap(words).map((word) => word.toLowerCase()));
  const found = [];
  for (const { offset, length, rule, replacements, message } of reply.matches) {
    // The server counts in UTF-16 units, as JavaScript does.
    const before = clean.slice(offset, offset + length);
    const unknown = rule.issueType === 'misspelling';
    if (unknown && words(before).length && words(before).every((word) => known.has(word.toLowerCase()))) continue;
    found.push({
      start: offset, end: offset + length, before, unknown_word: unknown,
      choices: replacements.slice(0, 5).map((item) => item.value), message, rule: rule.id,
    });
  }
  return { text: clean, found };
}

/** The text of `check`, with the replacement somebody picked for each mistake kept: [[mistake, choice], ...]. */
export function apply(text, picks) {
  return [...picks].sort(([a], [b]) => b.start - a.start)
    .reduce((out, [mistake, choice]) => out.slice(0, mistake.start) + choice + out.slice(mistake.end), text);
}

/** "N'Guessan" is read by the server as two words, and so is "Abomey-Calavi". */
function words(name) {
  return name.normalize('NFC').match(/[\p{L}\p{N}_]+/gu) ?? [];
}
