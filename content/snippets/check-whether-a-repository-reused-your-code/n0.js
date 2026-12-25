/**
 * Find the passages of a suspected repository that follow your code, names aside.
 *
 * Rung N0. Searching for your lines word for word stops at the first renamed
 * variable. This file compares the shape of the code instead. It reads each file
 * as a list of tokens (words, numbers, strings, signs), drops comments, commas
 * and semicolons, and replaces every name with its order of first use, so
 * "total = total + price" and "sum = sum + cost" read the same, while
 * "a = b + c" does not. Forty tokens in a row that agree make a passage, and a
 * passage is extended as far as both sides go on agreeing.
 *
 * It is the idea behind Moss, the code comparison service from Stanford. Moss
 * keeps only some of the fingerprints, a selection called winnowing, to hold
 * large collections in little memory. Two repositories do not need it: every
 * fingerprint is kept here.
 *
 * A passage says that two pieces of code follow each other, not who copied whom,
 * nor that anyone did. Both may come from the same library, the same generator or
 * the same tutorial: hand that code over as "known" and it stops counting. Then
 * read the passages, and compare the dates and the licences.
 *
 * What it misses: a function shorter than forty tokens, code that was rewritten
 * rather than renamed, and code translated into another language. Files are read
 * with a regular expression, not a parser, and only for the extensions listed
 * below; the others come back in "skipped". For more languages or a large
 * repository, jscpd with --ignore-identifiers and --ignore-literals does the same
 * job from the command line.
 */

export const K = 40; // tokens in a row that must agree
export const MIN_SIGNS = 6; // different signs and keywords among them: a table of data has fewer
export const MAX_CHARS = 5_000_000;

const KEYWORDS = new Set((
  'and as assert async await break case catch class const continue def default del delete do elif ' +
  'else enum except export extends False false finally final for from func function global if ' +
  'implements import in instanceof interface is lambda let new nil None nonlocal not null of or ' +
  'package pass private protected public raise return static struct super switch this throw ' +
  'throws True true try type typeof var void while with yield'
).split(' '));
// In order: a string, a number, a word, a sign. What matches outside a group is dropped.
const TOKEN =
  String.raw`|("(?:\\[^]|[^"\\\n])*"?|'(?:\\[^]|[^'\\\n])*'?|\x60(?:\\[^]|[^\x60\\])*\x60?)` +
  String.raw`|([0-9][\p{L}\p{N}_.]*)|((?:(?!\p{Nd})[\p{L}\p{N}_]|\$)[\p{L}\p{N}_$]*)` +
  String.raw`|(=>|[=!<>]==?|&&|\|\||[\-!#%&\(\)*+.\/:<=>?@\[\\\]^\{\|\}~])`;
const HASH = new RegExp(String.raw`#[^\n]*|"{3}[^]*?(?:"{3}|$)|'{3}[^]*?(?:'{3}|$)` + TOKEN, 'gu');
const SLASH = new RegExp(String.raw`\/\/[^\n]*|\/\*[^]*?(?:\*\/|$)` + TOKEN, 'gu');
const READERS = new Map([['py', HASH], ...'js mjs cjs jsx ts tsx java go'.split(' ').map((e) => [e, SLASH])]);

/** Return { text, line, isName } for each token; a name is what a copier can change. */
export function tokenize(path, text) {
  const tokens = [];
  let [line, last] = [1, 0];
  for (const m of text.matchAll(READERS.get(extension(path)))) {
    for (; last < m.index; last++) if (text[last] === '\n') line++;
    const [, string, number, word, sign] = m;
    const token = string ? '""' : number ? '0' : word ?? sign;
    if (token) tokens.push({ text: token, line, isName: Boolean(word) && !KEYWORDS.has(word) });
  }
  return tokens;
}

/** One fingerprint per run of K tokens, or null when the run has too little structure. */
export function fingerprints(tokens) {
  const prints = [];
  for (let start = 0; start + K <= tokens.length; start++) {
    const run = tokens.slice(start, start + K);
    const signs = new Set(run.filter((t) => !t.isName && t.text !== '""' && t.text !== '0').map((t) => t.text));
    if (signs.size < MIN_SIGNS) { prints.push(null); continue; }
    const names = [...new Set(run.filter(({ isName }) => isName).map(({ text }) => text))];
    const shape = run.map(({ text, isName }) => (isName ? names.indexOf(text) + 'n' : text));
    prints.push(shape.join(' '));
  }
  return prints;
}

/**
 * Each argument maps a path to the text of that file.
 *
 * Return { passages: [{ mine, suspect, tokens }], skipped: [paths] },
 * longest passage first, each place written "path:first line-last line".
 */
export function findReuse(mine, suspect, known = {}) {
  const groups = [mine, suspect, known];
  if (groups.some((files) => Object.values(files).reduce((sum, text) => sum + text.length, 0) > MAX_CHARS)) {
    throw new RangeError(`more than ${MAX_CHARS} characters on one side: compare one folder at a time`);
  }
  const skipped = groups.flatMap((files) => Object.keys(files).filter((p) => !READERS.has(extension(p))));
  const tokens = groups.map((files) => new Map(
    Object.keys(files).filter((p) => READERS.has(extension(p))).map((p) => [p, tokenize(p, files[p])])));
  const [ours, theirs, shared] = tokens.map((files) => new Map(
    [...files].map(([path, list]) => [path, fingerprints(list)])));

  const places = new Map();
  for (const [path, prints] of ours) {
    prints.forEach((value, start) => places.has(value) || places.set(value, { path, start }));
  }
  for (const value of [null, ...[...shared.values()].flat()]) places.delete(value);

  const runs = []; // a place on your side, a place on the other, fingerprints in a row
  for (const [other, prints] of theirs) {
    let run = null;
    prints.forEach((value, at) => {
      const follows = run && ours.get(run.path)[run.start + run.length] === value;
      if (follows && places.has(value)) return run.length++;
      run = places.has(value) ? { ...places.get(value), other, at, length: 1 } : null;
      if (run) runs.push(run);
    });
  }

  const passages = runs.sort((a, b) => b.length - a.length).map(({ path, start, other, at, length }) => ({
    mine: place(tokens[0], path, start, length),
    suspect: place(tokens[1], other, at, length),
    tokens: length + K - 1,
  }));
  return { passages, skipped };
}

const extension = (path) => path.slice(path.lastIndexOf('.') + 1).toLowerCase();
const place = (files, path, start, length) =>
  `${path}:${files.get(path)[start].line}-${files.get(path)[start + length + K - 2].line}`;
