/**
 * Find the passages of an in-house knowledge base that a question is about,
 * among the documents the person asking is allowed to read.
 *
 * Rung N0, and the first half of rung N3: the model only knows the passages it
 * is given. The ranking is BM25, which your database may already have (FTS5 in
 * SQLite; ts_rank in PostgreSQL ignores how rare a word is). In production keep the index there:
 * what this file shows is what goes around it.
 *
 * - Rights come before ranking. A document says which groups may read it, and a
 *   passage the reader may not open is neither ranked, counted nor mentioned.
 *   `groups` must come from the session your server holds, never from the
 *   request. A document that names no group is not indexed, and is listed.
 * - Rights are those of the day the index was built: rebuild it when
 *   somebody's access changes.
 * - The passage comes back word for word, with its document and its date. It is
 *   the closest one, not an answer. No score comes with it: on real questions,
 *   none we tried reliably told a right page from a wrong one.
 * - `searched` is the number of passages looked at. No passage with `searched`
 *   above zero means nothing matched; zero means nothing was looked at.
 *
 * What it does not do: tell which of two versions of a rule is in force (the
 * date is all you get), join two passages, or know that "holiday" and "annual
 * leave" are one thing. Only a final s or x is dropped, for plurals: "can I
 * telework?" does not find the page that says "teleworking". A document is
 * cut every 1200 characters or so, at the end of a line or of a sentence: the
 * exception to a rule may land in the next passage.
 *
 * Every passage is read at each question. On about fifteen thousand of them, a
 * short question keeps to the latency shown on this page; one of a thousand
 * characters takes several times longer.
 */

export const MAX_PASSAGE = 1200; // characters; a single longer sentence is kept whole
export const MAX_TERMS = 100; // a longer question is searched on its first hundred different words
const [K1, B] = [1.2, 0.75]; // the usual BM25 constants
const INVISIBLE = /[\u00ad\u200b-\u200d\ufeff]/g; // soft hyphen, zero-width characters

// French and English words that say nothing of the subject.
const STOP_WORDS = new Set(`
about afin ai ainsi all alors am an and any apres are as at au aucun aux avec avez avoir avons be been but
by ca can car ce ceci cela ces cet cette combien comment could dans de depuis des did do does dois doit don
donc du elle elles en entre es est et etait etre faire fait faut for from get had has have how if il ils in
into is it its je just la le les leur leurs lui ma mais may me mes moi mon my ne need no nos not notre nous
of on ont or ou our par pas peut peux please pour pourquoi puis qu quand que quel quelle quelles quels qui
quoi sa sans se ses should si so some son sont sous sur ta te tes that the their them then there these they
this to toi ton tous tout toute tu un une us vers vos votre vous want was we were what when where which who
whose why will with would you your
`.split(/\s+/));

/** The words that carry the subject, without accent or plural. */
export function terms(text) {
  const kept = [];
  for (const word of text.replace(INVISIBLE, '').normalize('NFC').match(/[\p{L}\p{N}]+/gu) ?? []) {
    const plain = word.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
    // "IT" in capitals is a department, "it" is a pronoun.
    const noise = STOP_WORDS.has(plain) && word !== word.toUpperCase();
    const long = [...plain].length > 1 || /[0-9]/.test(plain);
    if (long && !noise) kept.push(plain.replace(/(?<=...)[sx]$/u, ''));
  }
  return kept;
}

/** Pack whole lines and sentences into passages of at most MAX_PASSAGE characters. */
export function split(text) {
  const passages = [];
  for (const unit of text.replace(/\ufeff/g, '').replace(/\r\n?/g, '\n').split(/(?<=[.!?]\s)|(?<=\n)/)) {
    const last = passages.length - 1;
    // Counted in characters as Python does: an emoji is one.
    if (last >= 0 && [...passages[last], ...unit].length <= MAX_PASSAGE) passages[last] += unit;
    else passages.push(unit);
  }
  return passages.map((passage) => passage.trim()).filter(Boolean);
}

/** Documents have keys id, title, text, readers (an array of groups) and, if known, updated. */
export function buildIndex(documents) {
  const [rows, notIndexed] = [[], []];
  for (const document of documents) {
    const { id, title, readers } = document;
    if (!Array.isArray(readers) || readers.length === 0) {
      notIndexed.push({ id, reason: 'no list of groups allowed to read it' });
      continue;
    }
    const passages = split(document.text ?? '');
    if (passages.length === 0) notIndexed.push({ id, reason: 'no text in it' });
    for (const text of passages) {
      const counts = new Map();
      const found = terms(`${title}\n${text}`);
      for (const term of found) counts.set(term, (counts.get(term) ?? 0) + 1);
      rows.push({ ...document, text, counts, length: found.length });
    }
  }
  return { rows, notIndexed };
}

/** The best passages first, among those one of `groups` may read. */
export function find(question, index, groups, limit = 3) {
  // A bare string would be read letter by letter.
  if (!Array.isArray(groups)) throw new TypeError('groups must be a list of group names');
  const asked = [...new Set(terms(question))].slice(0, MAX_TERMS);
  const rows = asked.length ? index.rows.filter((row) => row.readers.some((group) => groups.includes(group))) : [];
  // Counted on readable passages only: the order must not betray a hidden document.
  const holding = new Map(asked.map((term) => [term, rows.filter((row) => row.counts.has(term)).length]));
  const average = rows.reduce((sum, row) => sum + row.length, 0) / (rows.length || 1);
  const scored = [];
  for (const row of rows) {
    let score = 0;
    for (const term of asked) {
      const count = row.counts.get(term);
      if (!count) continue;
      const rarity = Math.log(1 + (rows.length - holding.get(term) + 0.5) / (holding.get(term) + 0.5));
      score += (rarity * count * (K1 + 1)) / (count + K1 * (1 - B + (B * row.length) / average));
    }
    if (score) scored.push([Number(score.toFixed(9)), row]);
  }
  scored.sort((a, b) => b[0] - a[0]); // stable: equal scores keep the order of the index
  const passages = scored.slice(0, Math.max(limit, 0)).map(([, row]) => ({
    id: row.id, title: row.title, updated: row.updated ?? null, readers: row.readers, text: row.text,
  }));
  return { searched: rows.length, passages };
}
