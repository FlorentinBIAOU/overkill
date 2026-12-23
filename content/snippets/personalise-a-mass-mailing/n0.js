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
 * or digit ("-", "?"), or holding only a spreadsheet or export marker ("#N/A",
 * "NULL"), counts as empty. Every row sharing an address is held.
 * Names are not recased: the ones listed in `names` are only flagged when
 * written all in capitals or all in lower case. Every value must be text:
 * format amounts and dates yourself.
 *
 * In the HTML part values are escaped, and a field that starts a quoted or bare
 * href or src must be an http(s) link. That does not cover a field placed inside
 * a script, a style, an event handler or an unquoted attribute: keep fields out
 * of those places. Read the table with your own reader, then hand each ready
 * message to your mail library.
 */

const FIELD = /\{\{([^{}]*)\}\}/g;
const NAME = /^[\p{L}\p{M}\p{N}_ '\-]+$/u;
const LINK = /(?:href|src)\s*=\s*["']?\s*\{\{([^{}]*)\}\}/gi;
const ADDRESS = /^[^\s@,;<>()[\]:\\"]+@(?:[^\s@,;<>()[\]:\\".]+\.)+[^\s@,;<>()[\]:\\".]{2,}$/u;
const MOJIBAKE = /\u{fffd}|[ÃÂ][\x80-\xbf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]|â€/u;
const CONTROL = /[\x00-\x1f\x7f-\x9f\u{2028}\u{2029}]/u;
const BLANK = ' \t\r\n\f\v\xa0\u{2009}\u{202f}\u{3000}\u{feff}\u{200b}';
const MARKERS = ['n/a', '#n/a', 'null', 'undefined', '#ref!', '#value!', '#name?', '#div/0!'];
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' };

function clean(value) {
  const s = value.normalize('NFC').replaceAll('\r\n', '\n');
  let [start, end] = [0, s.length];
  while (start < end && BLANK.includes(s[start])) start += 1;
  while (end > start && BLANK.includes(s[end - 1])) end -= 1;
  return s.slice(start, end);
}

const isAddress = (value) => !/\p{C}/u.test(value) && ADDRESS.test(value);
const fill = (template, values, escape = (v) => v) =>
  template.replace(FIELD, (_, name) => escape(values.get(name.trim())));
const escapeHtml = (value) => value.replace(/[&<>"']/g, (c) => ESCAPES[c]);

export function prepare(rows, { subject, text, names, html = null, fallbacks = {}, address = 'email' }) {
  const templates = [subject, text, html ?? ''].map(clean);
  for (const template of templates) {
    const rest = template.replace(FIELD, (_, name) => (NAME.test(name.trim()) ? '' : '{{'));
    if (rest.includes('{{') || /\{[\p{L}\p{N}_]+\}/u.test(rest)) {
      throw new Error('unreadable placeholder in template');
    }
  }
  const fields = new Set(templates.flatMap((t) => [...t.matchAll(FIELD)].map((m) => m[1].trim())));
  const links = new Set([...templates[2].matchAll(LINK)].map((m) => m[1].trim()));
  const table = rows.map((r) => new Map(Object.entries(r).map(([k, v]) => [clean(k), v])));
  const addresses = table.map((r) => (typeof r.get(address) === 'string' ? clean(r.get(address)) : ''));
  const seen = new Map();
  for (const a of addresses.filter(isAddress)) seen.set(a.toLowerCase(), (seen.get(a.toLowerCase()) ?? 0) + 1);
  const [ready, held] = [[], []];

  table.forEach((row, index) => {
    const to = addresses[index];
    const [values, warnings] = [new Map(), []];
    let reason = null;
    if (row.has('__parsed_extra')) reason = 'more cells than columns';
    else if ([...row.values()].every((v) => v == null || (typeof v === 'string' && !clean(v)))) reason = 'empty row';
    else if (!row.has(address)) reason = `no column: ${address}`;
    else if (!isAddress(to)) reason = 'not a single email address';
    else if (seen.get(to.toLowerCase()) > 1) reason = 'address on several rows';

    for (const field of reason ? [] : fields) {
      const raw = row.get(field) ?? '';
      let value = typeof raw === 'string' ? clean(raw) : '';
      if (!row.has(field)) reason = `no column: ${field}`;
      else if (typeof raw !== 'string') reason = `value is not text: ${field}`;
      else if (MARKERS.includes(value.toLowerCase()) || !/[\p{L}\p{N}]/u.test(value)) {
        if (Object.hasOwn(fallbacks, field)) {
          value = fallbacks[field];
          warnings.push(`fallback used: ${field}`);
        } else reason = `no usable value: ${field}`;
      } else if (MOJIBAKE.test(value)) reason = `wrongly decoded value: ${field}`;
      else if (links.has(field) && !/^https?:\/\//i.test(value)) reason = `link is not http(s): ${field}`;
      else if (names.includes(field) && /\p{L}.*\p{L}/su.test(value) && value.toUpperCase() !== value.toLowerCase()) {
        if ([value.toUpperCase(), value.toLowerCase()].includes(value)) warnings.push(`all capitals or all lower case: ${field}`);
      }
      if (reason) break;
      values.set(field, value);
    }
    const title = reason ? '' : fill(templates[0], values);
    if (!reason && CONTROL.test(title)) reason = 'line break or control character in subject';
    if (reason) {
      held.push({ row: index + 1, reason });
      return;
    }
    const message = { row: index + 1, to, subject: title, text: fill(templates[1], values), warnings };
    if (html !== null) message.html = fill(templates[2], values, escapeHtml);
    ready.push(message);
  });
  return { ready, held };
}
