/**
 * Prepare one message per recipient from a template and a table. Nothing is sent.
 *
 * Level N0. Deterministic, no dependency. A template tool fills the holes; the
 * work is in deciding which rows must not go out. Every row ends up either in
 * `ready` or in `held` with one reason, the first one met. Reasons name the
 * column, never the value, so the report can be logged.
 *
 * A fallback applies to an empty cell, never to a missing column: a misspelled
 * column would otherwise send the fallback to everybody. A cell with no letter
 * or digit ("-", "?"), or holding only an export marker ("NULL", "NaN") or a
 * spreadsheet error in French or English ("#N/A", "#VALUE!", "#NOM?",
 * "Err:502"), counts as empty. Every row sharing an address is held. Names are
 * not recased: the ones listed in `names` are flagged when written all in
 * capitals or all in lower case, and held when they contain a "?". Every value
 * must be text: format amounts and dates yourself.
 *
 * A value is held as wrongly decoded when it carries the usual traces of UTF-8
 * read as Windows-1252 or as an old Mac or DOS encoding. Other damage goes out as
 * it is: a letter simply lost, or "René" turned into "RenÈ".
 *
 * In the HTML part values are escaped, and a field that starts a quoted or bare
 * href or src must be an http(s) link. Further inside a link, in an href, a src
 * or after "https://" in any part, the value is percent-encoded, except "/" and
 * "@": hand it over raw. A piece of address with its own "?" or "&" has to be a
 * whole link in its own column. That does not cover a field placed inside a
 * script, a style, an event handler or another unquoted attribute: keep fields
 * out of those places. Read the table with your own reader, then hand each ready
 * message to your mail library.
 */

const FIELD = /\{\{([^{}]*)\}\}/g;
// Read on the template text just before a field: does the field open a link, or sit further inside one?
const OPENS_LINK = /(?:href|src)\s*=\s*["']?\s*$/i;
const IN_LINK = /(?:(?:href|src)\s*=\s*(?:"[^"]*|'[^']*|[^\s"'>]+)|https?:\/\/[^\s"'<>]*)$/i;
const ADDRESS = /^[^\s@,;<>()[\]:\\".]+(?:\.[^\s@,;<>()[\]:\\".]+)*@(?:[^\s@,;<>()[\]:\\".]+\.)+[^\s@,;<>()[\]:\\".]{2,}$/u;
const MARKER = /^(?:#[^\s0-9]\S*\s?[!?]|#?n\/[ad]|#\S+_\S+|err\s?:\s?[0-9]{3}|null|undefined|\((null|vide|blank)\))$/iu;
const TAIL = '[\x80-\xbf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]'; // what the last bytes of a UTF-8 letter look like in Windows-1252
const MOJIBAKE = new RegExp(`[\\u{fffd}\\p{Cs}]|[ÂÃÄÅ]${TAIL}|([Æ-ß]${TAIL}){2}`
  + `|á[º»]${TAIL}|È[˜™š›]|Ì[€‚ƒˆŠŒ§\x81]|([à-ï]${TAIL}{2}){2}|â€|ðŸ|(?<=[a-z])[ÂÃ](?![A-Za-z])|[√├≈┼¬┬][^\\s0-9]`, 'u');
const CONTROL = /[\x00-\x1f\x7f-\x9f\u{2028}\u{2029}]/u;
const BLANK = ' \t\r\n\f\v\xa0\u{2009}\u{202f}\u{3000}\u{feff}\u{200b}';
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };

function clean(value) {
  const chars = [...value.normalize('NFC').replaceAll('\r\n', '\n')];
  const solid = (char) => !BLANK.includes(char);
  return chars.slice(chars.findIndex(solid), chars.findLastIndex(solid) + 1).join('');
}

const isAddress = (value) => !/\p{C}/u.test(value) && ADDRESS.test(value);
const firstOf = (checks) => checks.find(([wrong]) => wrong)?.[1] ?? null;
const escapeHtml = (value) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);
const encode = (value) => encodeURIComponent(value).replace(/%2F|%40/g, (code) => (code === '%40' ? '@' : '/'))
  .replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

/** The template as pieces: the text before each field, its name, and its place in a link. */
function parse(template) {
  const rest = template.replace(FIELD, (_, name) => (/^[\p{L}\p{M}\p{N}_ '\-]+$/u.test(name.trim()) ? '' : '{{'));
  if (template.includes('{{{') || rest.includes('{{') || /\{[\p{L}\p{N}_]+\}/u.test(rest))
    throw new Error('unreadable placeholder in template');
  const parts = [...template.split(FIELD), ''];
  const texts = parts.filter((_, i) => i % 2 === 0);
  return texts.map((text, i) => (
    { text, name: parts[2 * i + 1].trim(), place: placeOf(texts.slice(0, i + 1).join('x')) }));
}

/** Is a field placed after this text the start of a link, further inside one, or elsewhere? */
const placeOf = (before) => (OPENS_LINK.test(before) ? 'opens' : IN_LINK.test(before) ? 'inside' : '');

const fill = (pieces, values, escape = (v) => v) => pieces.map(({ text, name, place }) =>
  text + (place === 'inside' ? encode : escape)(values.get(name))).join('');

export function prepare(rows, { subject, text, names, html = null, fallbacks = {}, address = 'email' }) {
  const [title, body, page] = [subject, text, html ?? ''].map((template) => parse(clean(template)));
  const fields = new Set([...title, ...body, ...page].map(({ name }) => name).filter(Boolean));
  const links = new Set(page.filter(({ place }) => place === 'opens').map(({ name }) => name));
  const table = rows.map((r) => new Map(Object.entries(r).map(([k, v]) => [clean(k), v])));
  const addresses = table.map((r) => (typeof r.get(address) === 'string' ? clean(r.get(address)) : ''));
  const seen = new Map();
  for (const a of addresses.filter(isAddress)) seen.set(a.toLowerCase(), (seen.get(a.toLowerCase()) ?? 0) + 1);
  const [ready, held] = [[], []];

  table.forEach((row, index) => {
    const [to, values, warnings] = [addresses[index], new Map([['', '']]), []]; // the last piece of a template has no field
    let reason = firstOf([
      [row.has('__parsed_extra'), 'more cells than columns'],
      [[...row.values()].every((v) => v == null || (typeof v === 'string' && !clean(v))), 'empty row'],
      [!row.has(address), `no column: ${address}`],
      [!isAddress(to), 'not a single email address'],
      [seen.get(to.toLowerCase()) > 1, 'address on several rows']]);
    for (const field of reason ? [] : fields) {
      const raw = row.get(field) ?? '';
      const value = typeof raw === 'string' ? clean(raw) : '';
      const empty = MARKER.test(value) || ['NaN', 'nan'].includes(value) || !/[\p{L}\p{N}]/u.test(value);
      reason = firstOf([
        [!row.has(field), `no column: ${field}`],
        [typeof raw !== 'string', `value is not text: ${field}`],
        [empty && !Object.hasOwn(fallbacks, field), `no usable value: ${field}`],
        [!empty && MOJIBAKE.test(raw), `wrongly decoded value: ${field}`],
        [!empty && names.includes(field) && value.includes('?'), `question mark in a name: ${field}`],
        [!empty && links.has(field) && !/^https?:\/\//i.test(value), `link is not http(s): ${field}`]]);
      if (reason) break;
      const cases = [value.toUpperCase(), value.toLowerCase()];
      if (empty) warnings.push(`fallback used: ${field}`);
      else if (names.includes(field) && /\p{L}.*\p{L}/su.test(value) && cases[0] !== cases[1] && cases.includes(value))
        warnings.push(`all capitals or all lower case: ${field}`);
      values.set(field, empty ? fallbacks[field] : value);
    }
    if (!reason && CONTROL.test(fill(title, values))) reason = 'line break or control character in subject';
    if (reason) return void held.push({ row: index + 1, reason });
    const message = { row: index + 1, to, subject: fill(title, values), text: fill(body, values), warnings };
    ready.push(html === null ? message : { ...message, html: fill(page, values, escapeHtml) });
  });
  return { ready, held };
}
