/**
 * Show the passages a document shares with others, and where they are.
 *
 * Rung N0. No model. Every run of four words of the other documents goes into an
 * index; the document is then read from start to end, and each run found in the
 * index is followed as far as it goes on both sides. Up to three words in a row may
 * be changed, added or removed, if three identical words come next. A passage is
 * reported from ten identical words up ("min_words"); "longest_left_out" gives the
 * length of the longest shared run below that, so that a near miss shows.
 *
 * "changes" lists the words that differ inside a passage. A change within the first
 * four words is outside it, and so is one with fewer than three identical words
 * after it: "may cancel the order" against "may not cancel the order" gives a passage
 * that starts at "cancel", with no change listed. Read what stands around a passage.
 *
 * Words are compared without case, punctuation, signs, line breaks or hyphens:
 * straight and curly apostrophes, non-breaking spaces, ligatures (ﬁ, œ, æ) and words
 * hyphenated by a PDF make no difference. A hyphen is removed, not replaced with a
 * space: "Saint-Denis" does not match "Saint Denis". A changed accent is a changed word.
 *
 * What a passage says: the same words are in both texts. Not who wrote them first,
 * and not whether it was allowed, so there is no rate and no verdict. Two counts
 * help you read it. "quoted" is how many of its words stand between quotation marks
 * on each side, « », ‹ ›, “ ”, „ “, ‘ ’ or straight double ones, also when a quotation
 * holds another or opens its mark again at each paragraph. It is too low for an
 * indented quote with no marks, straight single quotes, spaces inside straight
 * quotes, a plural apostrophe that closes a single quote (‘the dogs’ bowl’) or a
 * quotation that opens only some of its paragraphs again. It is too high when a mark
 * left open by mistake comes before a line that starts with the same mark.
 * "documents" is how many of the other documents hold most of the passage: a legal
 * notice found everywhere has a high count. With only two documents, pass your
 * template as a third one. Two filled-in copies of one form match through their labels.
 *
 * What it does not find: text reworded throughout, translated, or whose letters were
 * swapped for lookalikes; languages written without spaces; a two-column PDF whose
 * lines were extracted across the page, which breaks the passages into pieces, some
 * too short to show. Only the first fifty places of a run of four words are tried in
 * each document. "partly_searched" lists the documents where that limit was met: a
 * passage can be missing or cut short there, and "reason" says so when none is found.
 *
 * A passage that comes several times in another document is shown at one place there;
 * one that comes several times in your text is shown each time. Positions are offsets
 * into the text you gave, in the string units of the programming language.
 *
 * Existing tools: WCopyfind does this on Windows from a window. Python's difflib
 * only aligns blocks that come in the same order, so it misses a moved paragraph.
 */

const [SEED, GAP, MIN_WORDS, RESUME] = [4, 3, 10, [0, 1, 2]]; // RESUME: the three words after a change
const MAX_PLACES = 50; // per run of four words and per document: keeps repetitive texts fast, see "partly_searched"
export const MAX_DOCUMENT_WORDS = 100_000;
const JUMPS = Array.from({ length: (GAP + 1) ** 2 }, (_, n) => [Math.floor(n / (GAP + 1)), n % (GAP + 1)]).slice(1).sort((p, q) => p[0] + p[1] - q[0] - q[1]);

// HIDDEN: soft hyphen, zero-width characters.
const HIDDEN = String.raw`\xad\u{200b}-\u{200d}\u{2060}\u{feff}`;
const LETTER = String.raw`[\p{L}\p{M}\p{No}\p{Nl}]`;
const CHARS = String.raw`[\p{L}\p{N}\p{M}${HIDDEN}]*`;
const SPACES = String.raw`[ \t\r\xa0]*`;
const WORD = new RegExp(String.raw`[\p{L}\p{N}]${CHARS}(?:(?:(?<=\p{Nd})[.,](?=\p{Nd})|(?:(?<=${LETTER})[\-‐‑](?:${SPACES}\n${SPACES})?|(?<=\xad)${SPACES}\n${SPACES})(?=${LETTER}))${CHARS})*`, 'gu');
const JOINS = new RegExp(String.raw`[\-‐‑\s${HIDDEN}]`, 'gu');
// A quotation may hold others of its own kind (99 at most), or open its mark again at each new paragraph.
const QUOTES = [['«', '»', '[^«»]*'], ['‹', '›', '[^‹›]*'], ['“', '”', '[^“”]*'], ['„', '[“”]', '[^„“”]*'], ['‘', '’', String.raw`[^‘’]*(?:’(?=[\p{L}\p{N}])[^‘’]*)*`],
  [String.raw`(?<![\p{L}\p{N}])"(?![ \t\r\n\xa0])`, String.raw`(?<![ \t\r\n\xa0])"(?![\p{L}\p{N}])`, '[^"]*']];
const QUOTED = new RegExp(QUOTES.map(([start, end, inside]) => String.raw`${start}(?:${inside}${start}${inside}${end}|(?!${inside}\n${SPACES}\n${SPACES}(?!${start}|[ \t\r\n\xa0]))${inside}\n${SPACES}${start}){0,99}${inside}${end}`).join('|'), 'gu');

/** The words as compared, where each one stands, and whether it is quoted. */
function read(text) {
  const masked = text.replace(QUOTED, (quote) => '\0'.repeat(quote.length));
  const found = [...text.matchAll(WORD)];
  const words = found.map((m) => m[0].normalize('NFKC').replace(JOINS, '').toLowerCase().replaceAll('œ', 'oe').replaceAll('æ', 'ae'));
  return { text, words, spans: found.map((m) => [m.index, m.index + m[0].length]), quoted: found.map((m) => masked[m.index] === '\0') };
}

const runs = (words) => words.slice(SEED - 1).map((_, i) => words.slice(i, i + SEED).join(' '));

/** Pairs of identical words around a[i] and b[j]: back to a[first] at most, then on over small changes. */
function follow(a, b, i, j, first) {
  const pairs = [];
  for (; i > first && j > 0 && a[i - 1] === b[j - 1]; i -= 1) j -= 1;
  for (;;) {
    for (; i < a.length && j < b.length && a[i] === b[j]; i += 1, j += 1) pairs.push([i, j]);
    const jump = JUMPS.find(([x, y]) => RESUME.every((n) => i + x + n < a.length && a[i + x + n] === b[j + y + n]));
    if (!jump) return pairs;
    [i, j] = [i + jump[0], j + jump[1]];
  }
}

function side(doc, used) {
  const [start, end] = [doc.spans[used[0]][0], doc.spans[used.at(-1)][1]];
  return { start, end, text: doc.text.slice(start, end), quoted: used.filter((i) => doc.quoted[i]).length };
}

function passage(here, there, id, pairs) {
  const jumps = pairs.slice(1).map((next, n) => [pairs[n], next]).filter(([[i, j], [i2, j2]]) => i2 !== i + 1 || j2 !== j + 1);
  const changes = jumps.map(([[i, j], [i2, j2]]) => ({ here: here.words.slice(i + 1, i2).join(' '), there: there.words.slice(j + 1, j2).join(' ') }));
  return { id, words: pairs.length, changes, here: side(here, pairs.map((p) => p[0])), there: side(there, pairs.map((p) => p[1])) };
}

/** The others are objects with keys id and text. Passages come in the order of the text. */
export function sharedPassages(text, others, { min_words: least = MIN_WORDS } = {}) {
  if (!(least >= SEED)) throw new RangeError('min_words must be at least 4');
  const here = read(text);
  const { words } = here;
  const report = { passages: [], reason: '', compared: [], partly_searched: [], too_short: [], too_large: [], longest_left_out: 0 };
  if (words.length < least) return { ...report, reason: 'the document has fewer words than min_words' };
  if (words.length > MAX_DOCUMENT_WORDS) return { ...report, reason: 'the document has more than 100,000 words' };
  const [holders, found] = [words.map(() => 0), []];
  for (const other of others) {
    const there = read(other.text);
    const status = there.words.length < least ? 'too_short' : there.words.length > MAX_DOCUMENT_WORDS ? 'too_large' : 'compared';
    report[status].push(other.id);
    if (status !== 'compared') continue;
    const index = new Map();
    runs(there.words).forEach((run, j) => index.get(run)?.push(j) ?? index.set(run, [j]));
    let [done, capped] = [0, false];
    runs(words).forEach((run, i) => {
      if (i < done || !index.has(run)) return;
      capped ||= index.get(run).length > MAX_PLACES;
      const tried = index.get(run).slice(0, MAX_PLACES).map((j) => follow(words, there.words, i, j, done));
      const pairs = tried.reduce((best, next) => (next.length > best.length ? next : best));
      if (pairs.length < least) {
        report.longest_left_out = Math.max(report.longest_left_out, pairs.length);
        return;
      }
      done = pairs.at(-1)[0] + 1;
      found.push({ start: pairs[0][0], stop: done, item: passage(here, there, other.id, pairs) });
      for (let n = pairs[0][0]; n < done; n += 1) holders[n] += 1;
    });
    if (capped) report.partly_searched.push(other.id);
  }
  report.passages = found.sort((p, q) => p.start - q.start).map(({ start, stop, item }) => ({ ...item, documents: holders.slice(start, stop).sort((p, q) => p - q)[Math.floor((stop - start) / 2)] }));
  const nothing = report.partly_searched.length ? 'no shared passage of min_words words, but not every place was tried' : 'no shared passage of min_words words';
  report.reason = found.length ? '' : report.compared.length ? nothing : 'no other document was compared';
  return report;
}
