/**
 * Find which of your documents a quoted passage comes from.
 *
 * Rung N0. No model: the quote is aligned word by word with each document
 * (Sellers, 1980). Accents count, and so do number separators: "côté" is not
 * "cote", "1,5" is not "15". Some signs count as words: currencies, % ‰ + ± × ÷ =
 * ≠ ≈ < > ≤ ≥, # right after a letter, and a minus touching its number or its
 * currency; not "<<", "->", "=>", "====", nor < > around an address or a tag. Case,
 * spacing, ligatures, words hyphenated across a line break and every other sign,
 * punctuation included, are ignored. So is a ">" opening a line, the mark of a
 * quoted email, unless the text itself starts with "> 5": a document that wraps
 * just before "> 5" loses that sign.
 *
 * A match with no difference is "found". Otherwise it is "altered" and every
 * differing word is listed; a quote may differ by three words in ten at most, and
 * below four words it must match exactly. An ellipsis at either end is ignored; a
 * quote with one inside is not searched, and the report says so.
 *
 * What it does not do: read the meaning. A fragment lifted from a sentence saying
 * the opposite is "found", and only "context" shows it. The same idea said in
 * other words is not found. One match per document, and only from the documents
 * with the fewest differences: a more distant version elsewhere is not reported.
 * Fuzzy-matching libraries return a score and positions, not the changed words.
 */

// A sign that changes the meaning is a word too. "<<", "->" and "=>" are typography.
const SIGN = String.raw`(?<!<)<(?![<>]|-(?!\p{Nd}))|(?:(?<=[^\s<>=-])|(?<=[^\s<>=-] ))>(?!>)|^>(?= ?-?\p{Nd})(?!.*\n ?>)|!?(?<!=)={1,2}(?![=>])|\++|[≤≥≠≈±×÷%‰\p{Sc}]|(?<=[\p{L}\p{No}\p{Nl}])#`;
const WORD = new RegExp(String.raw`(?<![\p{L}\p{M}\p{N}_])[-‑–−](?=\p{Sc}?\p{Nd})(?:\p{Nd}+(?:[.,]\p{Nd}+)*)?|\p{Nd}+(?:[.,]\p{Nd}+)*|[\p{L}\p{No}\p{Nl}][\p{L}\p{M}\p{No}\p{Nl}]*|${SIGN}`, 'gu');
const UNREADABLE = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', '\xad': '', '\u{200b}': '', '\u{feff}': '' };
export const MAX_QUOTE_WORDS = 120;
export const MAX_DOCUMENT_WORDS = 100_000;

/** The cleaned text, its words as compared, and where each one stands. */
function read(raw) {
  const text = raw
    .normalize('NFC')
    .replace(/[ﬀﬁﬂﬃﬄ\xad\u{200b}\u{feff}]/gu, (c) => UNREADABLE[c])
    .replace(/<([^\s<>]*)>/g, (_, inside) => ` ${inside} `) // <https://example.org> and <b> hold no comparison
    .replace(/[^\S\n]+/g, ' ').trim()
    .replace(/(?<=[\p{L}\p{No}\p{Nl}])- ?\n ?(?=[a-zà-öø-ÿ])/gu, '');
  const found = [...text.matchAll(WORD)];
  return { text, words: found.map((m) => m[0].toLowerCase().replace(/^[‑–−]/, '-')), spans: found.map((m) => [m.index, m.index + m[0].length]) };
}

/**
 * Sellers: the closest run of `words` to `quote`, or null. Each cell is
 * [edits, trail of quoted word and source index].
 */
function align(quote, words, limit) {
  let column = [[0, null]];
  for (const wanted of quote) column.push([column.length, [column.at(-1)[1], wanted, null]]);
  let best = quote.length <= limit ? column.at(-1) : null;
  for (let j = 0; j < words.length; j += 1) {
    const next = [[0, null]];
    for (let i = 1; i <= quote.length; i += 1) {
      const wanted = quote[i - 1];
      const [[before, diagonal], [left, across], [above, down]] = [column[i - 1], column[i], next[i - 1]];
      const changed = before + (wanted !== words[j]);
      if (changed <= left + 1 && changed <= above + 1) next.push([changed, [diagonal, wanted, j]]);
      else next.push(left <= above ? [left + 1, [across, '', j]] : [above + 1, [down, wanted, null]]);
    }
    column = next;
    // The first exact run; failing that, the last of the closest ones.
    const cost = column.at(-1)[0];
    if (cost <= limit && (!best || cost < best[0] || (cost === best[0] && cost > 0))) {
      best = column.at(-1);
      if (!cost) break;
    }
  }
  if (!best) return null;
  const pairs = [];
  for (let trail = best[1]; trail; [trail] = trail) pairs.unshift(trail.slice(1));
  return { edits: best[0], pairs };
}

function match(quote, limit, document) {
  const { text, words, spans } = read(document.text);
  const found = align(quote, words, limit);
  if (!found) return null;
  const groups = [[]];
  for (const [quoted, j] of found.pairs) {
    if (quoted === words[j]) groups.push([]);
    else groups.at(-1).push([quoted, words[j]]);
  }
  const side = (group, i) => group.map((pair) => pair[i]).filter(Boolean).join(' ');
  const differences = groups.filter((group) => group.length).map((group) => ({ quoted: side(group, 0), source: side(group, 1) }));
  const used = found.pairs.map(([, j]) => j).filter((j) => j !== null);
  const [begin, stop] = [spans[used[0]][0], spans[used.at(-1)][1]];
  return { id: document.id, status: found.edits ? 'altered' : 'found', edits: found.edits, passage: text.slice(begin, stop), context: text.slice(Math.max(0, begin - 200), stop + 200), differences };
}

/** `documents` are objects with keys id and text. */
export function findSource(quote, documents) {
  const { text, words, spans } = read(quote);
  const report = { matches: [], reason: '', searched: 0, empty: [], too_large: [] };
  if (!words.length) return { ...report, reason: 'the quote holds no word' };
  if (/…|(?:\.\s?){3}/.test(text.slice(spans[0][0], spans.at(-1)[1]))) return { ...report, reason: 'the quote has an ellipsis inside: search each part on its own' };
  if (words.length > MAX_QUOTE_WORDS) return { ...report, reason: 'quote longer than 120 words: search it in parts' };
  const matches = [];
  for (const document of documents) {
    const count = read(document.text).words.length;
    if (count > 0 && count <= MAX_DOCUMENT_WORDS) {
      report.searched += 1;
      matches.push(match(words, words.length >= 4 ? Math.floor((words.length * 3) / 10) : 0, document));
    } else report[count ? 'too_large' : 'empty'].push(document.id);
  }
  const fewest = Math.min(...matches.filter(Boolean).map((m) => m.edits));
  report.matches = matches.filter((m) => m?.edits === fewest);
  if (!report.matches.length) report.reason = !report.searched ? 'no document was searched' : words.length < 4 ? 'a quote of fewer than four words is only searched word for word' : 'no passage within the tolerance';
  return report;
}
