/**
 * Find the names nobody gave you with a small self-hosted model, then swap them
 * like the rest.
 *
 * Rung N2. `swapOut` of rung N0 does the replacing and the return; this level
 * only adds names to what it knows. The model is a multilingual BERT trained to
 * label people, places and organisations in ten languages, French and English
 * among them. It runs in your process: no text leaves it, only the weights are
 * downloaded, once.
 *
 * Four things the plain call gets wrong are handled here.
 *
 * The pipeline cuts its input at 512 tokens without a word: the end of a long
 * email would go out unread. The text is therefore read in overlapping windows
 * of 500 characters. Each is read twice: the delay announced is that of a short
 * message, and it grows with the length of the text.
 *
 * It returns pieces: "E" and "##vica" for a rare first name, or "Nor" for "Noris".
 * Tokens that follow each other are joined, then widened to the whole word of the
 * text. A piece found nowhere raises: a name was seen and cannot be hidden.
 *
 * It reads capitals, not names: "karim benali" or "DUPONT" typed in one case go
 * unseen. Each window is therefore read twice, the second time with a capital on
 * every word, and only people are kept from that second reading.
 *
 * It confuses the labels: a rare first name often comes back as an organisation
 * or a place. All three labels are replaced; the return trip makes that free for
 * your reader, and costs the model the name of a city.
 *
 * It still misses names, common ones too: "mehdi" in lower case, or the surname in
 * "Zoé Blanc". What you know for certain goes in `known`, always. In Python,
 * Presidio packages the same idea; its default configuration holds recognisers and
 * models for English, and other languages are yours to set up.
 */

import { swapOut } from './n0.js';

export { putBack } from './n0.js'; // the same at this level

export const MODEL = 'Xenova/bert-base-multilingual-cased-ner-hrl'; // the same weights, converted for JavaScript
const KINDS = { PER: 'PERSON', LOC: 'PLACE', ORG: 'ORG' };
const [WINDOW, STEP] = [500, 400];
export const MAX_CHARACTERS = 20_000; // fifty windows: above, split the text yourself and pass the vault along

/** The model labelled something that is not in the text: do not send the text. */
export class NameNotLocated extends Error {}

export async function loadModel() {
  const { pipeline } = await import('@huggingface/transformers');
  return pipeline('token-classification', MODEL, { dtype: 'q8' });
}

/** Join the tokens of one name: [['Oumar Traoré', 'PER'], …]. A leading ## means mid-word. */
function piecesOf(tokens) {
  const pieces = [];
  let last = null;
  for (const { entity, word, index } of tokens) {
    const [prefix, label] = entity.split('-');
    if (!KINDS[label]) continue;
    const follows = last !== null && index === last + 1;
    if (follows && word.startsWith('##')) pieces.at(-1)[0] += word.slice(2);
    else if (follows && prefix === 'I' && pieces.at(-1)[1] === label) pieces.at(-1)[0] += ` ${word}`;
    else pieces.push([word, label]);
    last = index;
  }
  return pieces;
}

function capital(word) {
  const changed = word[0].toUpperCase() + word.slice(1).toLowerCase();
  return changed.length === word.length ? changed : word;
}

/** The names the model sees, as the text spells them: { 'Léa': 'PERSON' }. */
export async function findNames(text, model) {
  const chars = [...text.normalize('NFC')];
  const names = new Map();
  for (let start = 0; start < chars.length; start += STEP) {
    const window = chars.slice(start, start + WINDOW).join('');
    if (!window.trim()) continue;
    const capitals = window.replace(/[\p{L}\p{N}_]+/gu, capital);
    const people = piecesOf(await model(capitals)).filter(([, label]) => label === 'PER').map((piece) => [capitals, piece]);
    for (const [view, [piece, label]] of [...piecesOf(await model(window)).map((p) => [window, p]), ...people]) {
      const phrase = (piece.match(/[\p{L}\p{N}_]+/gu) ?? []).join('[^\\p{L}\\p{N}_]{0,3}');
      if (!phrase) continue;
      const before = piece.startsWith('##') ? '[\\p{L}\\p{N}_]+' : '(?<![\\p{L}\\p{N}_])';
      const find = (pattern) => [...view.matchAll(new RegExp(pattern, 'gu'))];
      const exact = find(`(?<![\\p{L}\\p{N}_])${phrase}(?![\\p{L}\\p{N}_])`);
      const whole = exact.length ? exact : find(`${before}${phrase}[\\p{L}\\p{N}_]*`);
      if (!whole.length) throw new NameNotLocated(`a ${KINDS[label]} was labelled and cannot be found in the text`);
      for (const { index, 0: { length } } of whole) {
        const name = window.slice(index, index + length);
        if (!names.has(name)) names.set(name, KINDS[label]);
      }
    }
  }
  return Object.fromEntries(names);
}

/** `model` is injected so this can be tested without the weights. Returns [safe text, vault]. */
export async function swapOutWithModel(text, { known = {}, vault = {}, model } = {}) {
  if ([...text].length > MAX_CHARACTERS) throw new RangeError(`text longer than ${MAX_CHARACTERS} characters`);
  const names = await findNames(text, model ?? await loadModel());
  return swapOut(text, { ...names, ...known }, vault);
}
