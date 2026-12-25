/**
 * List the links of one message and say what each one shows about where it goes.
 *
 * Rung N0. It reads plain text and Markdown links, "[text](target)" or "[text][label]"
 * with its definition, and opens nothing: no request leaves your server. Each host is looked up, with its parent domains, in a set of
 * lowercase host names that you load from a blocklist. Then two signals are read in
 * the link itself: text before an "@", and a visible text naming another site. A
 * Markdown link whose target is not a web page is reported too. The first match
 * gives the reason.
 *
 * Not seen: a link shortener, which hides where it goes (put its host in the set to
 * hold such links), and a second address carried in the path, the query or the
 * fragment, so a trusted site that forwards elsewhere passes. A letter stuck to the end
 * of a host is read as part of it, as a browser does: "a.testthanks" is another
 * name.
 *
 * "unreadable" is a link to hold, not a safe one. It covers an IP address written as
 * anything but four plain decimal numbers ("3221225985", "192.0.2.001", IPv6) and a
 * name with a sign before its last dot, such as an emoji, or far too long for a host. A sign after the last dot, a
 * curly quote or a dash, is left out of the host.
 *
 * "no-signal" means nothing here saw anything, not that the link is safe: a page
 * put online today, under a name of its own, passes. Redirects are not followed:
 * fetching an address a stranger posted makes your server call whatever they chose
 * (SSRF).
 *
 * A shared host in the set blocks every page on it.
 *
 * Visible text is read as an address when it has "http://", "https://", "www." or a
 * common ending. Only its site is compared: in "whois.com/whois/orange.fr", the second
 * name is part of the path. A bare name under a rarer ending, such as "bank.shop", is
 * not compared. Honest text that names a site other than its target is reported all
 * the same: a product called "ASP.NET", "our review of orange.fr", a brand that owns
 * two domains, a newsletter link rewritten for click counting.
 *
 * In Markdown, a text of more than 500 characters, brackets nested more than once, and
 * a sign or an escape inside a name, such as "www.ban*k*.example", are not undone: the
 * target is listed, but the text is not compared with it. A link by reference gives a
 * report for its text, one for its definition, and one for an address in its text.
 *
 * A file name such as "README.md" is listed as a link: it looks like a country ending.
 * Without "http://" or "www.", an address is found only if it is a name:
 * "192.0.2.1/login" alone is not. HTML is not parsed: an address in it is still found,
 * but its visible text is not compared with its target. To compare a host with your
 * own domain, see the entry on lookalike domain names.
 *
 * The latency given here is for a message of up to a few thousand characters; at
 * MAX_MESSAGE, reading takes longer.
 */

export const MAX_MESSAGE = 20000;
// Characters a reader never sees: soft hyphen, zero-width and direction marks, variation selectors.
const INVISIBLE = /[\xAD\u{34F}\u{200B}-\u{200F}\u{202A}-\u{202E}\u{2060}-\u{206F}\u{FE00}-\u{FE0F}\u{FEFF}]/gu;
// Visible text, where brackets may hold brackets once: no link inside.
const TEXT = String.raw`(?:[^[\]]|\[[^[\]]{0,500}\](?!\()){0,500}`;
// [text](target), [text][label], or a label alone. A label is looked up in the definitions.
const MARKDOWN = new RegExp(String.raw`\[(${TEXT})\](?:\(\s{0,5}<?(?=([^\s)>]{1,2000}))\2[^)\n]{0,200}\)`
  + String.raw`|\[([^[\]]{0,500})\](?!\()|(?![[(:]))`, 'g');
const DEFINITION = /(?:^|[\r\n])[ >]{0,9}\[([^[\]]{1,500})\]:\s{0,5}<?([^\s>]{1,2000})/g;
// A target starting with "#" or a single "/" stays on your own site. A browser reads "\" as "/".
const OWN_SITE = /^(?:#|\.{0,2}\/(?![/\\])|(?:mailto|tel):)/i;
// A name may hold accented letters: \w alone would cut "société.example" in two.
const WORD = '\\p{L}\\p{N}_';
// Not inside an e-mail address, nor in the middle of a name. "_" may open italics or bold.
const NAME = `(?<![\\p{L}\\p{N}@]_{0,2})(?<![${WORD}][.-])(?<![${WORD}]--)(?:[\\p{L}\\p{N}][${WORD}-]{0,62}\\.){1,10}`;
// An address ends where a sign such as a comma introduces the next one.
const REST = `(?:(?![^${WORD}/=?&#%:.@+-](?:https?://|www\\.))[^\\s<>"«»“”])`;
const BARE = new RegExp(`(?:https?://|(?<![\\p{L}\\p{N}@.-])www\\.)${REST}+|${NAME}`
  + `\\p{L}{2,24}(?!_*[\\p{L}\\p{N}]|[@-])(?:[:/?#]${REST}*)?`, 'giu');
const RTL = /[\p{Script=Arabic}\p{Script=Hebrew}]/u;
const LTR = /[^\P{L}\p{Script=Arabic}\p{Script=Hebrew}]/u;
const SHOWN = new RegExp(`(?:https?://|www\\.)[^\\s<>]+|${NAME}(?:com|net|org|fr|be|ch|ca|de|uk|io|co|info|gov|test|example)(?!_*[\\p{L}\\p{N}]|[@-])`, 'giu');
// A host and what follows it, even without a dot ("localhost:3000/a") or with an IP address.
const PLAIN = new RegExp(`(?<![${WORD}.-])([a-z0-9_.-]+)[:/?#]\\S*`, 'giu');

/** { hasAt, host } of a web address, or null. A sign stuck after the host is left out. */
function parse(link) {
  const rest = link.trim().replace(/^(https?:)?[/\\]*/i, '').replaceAll('\\', '/');
  const [authority] = rest.split(/[/?#]/);
  let place = '%';
  try {
    // A host has at most 253 characters: past 500, even encoded, it is not read.
    const written = authority.slice(authority.lastIndexOf('@') + 1);
    if (written.length < 500) place = decodeURIComponent(written);
  } catch { /* badly encoded: not guessed */ }
  // Engines disagree on the capital sharp s: "ẞ" is read as "ß", as in Python.
  place = place.replace(INVISIBLE, '').normalize('NFKC').replaceAll('。', '.').replaceAll('ẞ', 'ß');
  if (/[%\u{FFFD}]/u.test(place)) return null;
  const labels = place.replace(/(?<![^\p{L}\p{M}\p{N}])[^\p{L}\p{M}\p{N}]+$/u, '').split('.');
  const last = labels.pop().replace(/[^\p{L}\p{M}\p{N}_:-].*$/su, '');
  if (last === '' || /[^\p{L}\p{M}\p{N}_:-]/u.test(labels.join(''))) return null;
  const name = [...labels, last].join('.');
  // Left-to-right and right-to-left letters do not mix in a label.
  if (name.split('.').some((label) => RTL.test(label) && LTR.test(label))) return null;
  // The reserved base only gives the scheme: after "//" the host is always the link's own.
  const host = URL.parse(`//${name}`, 'http://example.com')?.hostname ?? '';
  if (!/^(?:[a-z0-9_-]{1,63}\.)*[a-z0-9_-]{1,63}$/.test(host)) return null;
  // A browser turns 3221225985 into 192.0.2.1: only four plain decimal numbers are accepted here.
  if (/^[\d.]+$/.test(host) && host !== name.split(':')[0]) return null;
  return { hasAt: authority.includes('@'), host };
}

const site = (host) => `.${host.replace(/^www\./, '')}`;

/** True when the address is readable and belongs to another site than host. */
function elsewhere(address, host) {
  // What follows a colon, a port or a word, says nothing about the site.
  const other = parse(address.replace(/:(?!\/\/).*/s, ''));
  return other !== null && !site(other.host).endsWith(site(host)) && !site(host).endsWith(site(other.host));
}

/** True when the visible text names another site. What follows an address is its path, not a site. */
function showsAnother(shown, host) {
  const text = shown.replace(PLAIN, (whole, name) => (name.replace(/^_+|_+$/g, '').toLowerCase() === host ? ' ' : whole));
  return [...text.matchAll(BARE)].some(([address]) => {
    const [named] = address.match(SHOWN) ?? [];
    return named && elsewhere(address, host) && elsewhere(named, host);
  });
}

/** `decision` is "blocked", "suspect", "no-signal" or "unreadable". */
function checkLink(link, shown, blocked) {
  const report = (decision, reason, host = null) => ({ link, host, decision, reason });
  if (/^(?!https?:)[a-z][a-z0-9+.-]*:(?!\d)/i.test(link)) return report('suspect', 'not-a-web-address');
  const parsed = parse(link);
  if (parsed === null) return report('unreadable', 'not-a-readable-address');
  const { hasAt, host } = parsed;
  const listed = host.split('.').some((_, i, labels) => blocked.has(labels.slice(i).join('.')));
  if (listed) return report('blocked', 'on-your-blocklist', host);
  if (hasAt) return report('suspect', 'text-before-at-sign', host);
  if (showsAnother(shown, host)) return report('suspect', 'text-shows-another-site', host);
  return report('no-signal', 'nothing-matched', host);
}

/** One report per target or address found. A message over the cap is not read at all: hold it. */
export function checkMessage(message, blocked = new Set()) {
  if (message.length > MAX_MESSAGE) return [{ link: '', host: null, decision: 'unreadable', reason: 'message-too-long' }];
  // Otherwise a decomposed accent or an invisible character cuts a name in two.
  const text = message.replace(INVISIBLE, '').normalize('NFKC');
  // Of two definitions with the same label, the first counts.
  const targets = new Map([...text.matchAll(DEFINITION)].reverse().map((m) => [m[1].toLowerCase(), m[2]]));
  const found = [...text.matchAll(MARKDOWN)].map((m) => [m[2] ?? targets.get((m[3] || m[1]).toLowerCase()) ?? '#', m[1]]);
  for (const [match] of text.replace(MARKDOWN, (whole, shown, target) => (target ? ' ' : whole)).matchAll(BARE)) {
    // A closing bracket belongs to the address only if the address opened one.
    const signs = match.includes('(') ? /(?<![.,;:!?\]}'*_~‘’`|])[.,;:!?\]}'*_~‘’`|]+$/ : /(?<![.,;:!?\]}'*_~‘’`|)])[.,;:!?\]}'*_~‘’`|)]+$/;
    found.push([match.replace(signs, ''), '']);
  }
  return found.filter(([link]) => !OWN_SITE.test(link)).map(([link, shown]) => checkLink(link, shown, blocked));
}
