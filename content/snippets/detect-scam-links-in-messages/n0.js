/**
 * List the links of one message and say what each one shows about where it goes.
 *
 * Rung N0. It reads plain text and Markdown links and opens nothing: no request
 * leaves your server. Each host is looked up, with its parent domains, in a set of
 * lowercase host names that you load from a blocklist. Then two signals are read in
 * the link itself: text before an "@", and a visible text naming another site. A
 * Markdown link whose target is not a web page is reported too. The first match
 * gives the reason.
 *
 * Not seen: a link shortener, which hides where it goes (put its host in the set to
 * hold such links), a number written instead of a name, and a second address carried
 * in the query or the fragment, so a trusted site that forwards elsewhere passes.
 *
 * "no-signal" means nothing here saw anything, not that the link is safe: a page
 * put online today, under a name of its own, passes. Redirects are not followed:
 * fetching an address a stranger posted makes your server call whatever they chose
 * (SSRF).
 *
 * A shared host in the set blocks every page on it. Visible text is read as an
 * address when it has "http://", "https://", "www." or a common ending, so a
 * product called "ASP.NET" linking elsewhere is reported. So is a newsletter link
 * rewritten for click counting. A file name such as "README.md" is listed as a link: it
 * looks like a country ending. Without "http://" or "www.", an address is found
 * only if it is a name: "192.0.2.1/login" alone is not. HTML is not parsed: an
 * address in it is still found, but its visible text is not compared with its
 * target. To compare a host with your own domain, see the entry on lookalike
 * domain names.
 */

export const MAX_MESSAGE = 20000;
// Characters a reader never sees: soft hyphen, zero-width ones, byte order mark.
const INVISIBLE = /[\xAD\u{200B}\u{200C}\u{200D}\u{2060}\u{FEFF}]/gu;
const MARKDOWN = /\[([^[\]]{0,500})\]\(\s{0,5}<?([^\s)>]{1,2000})[^)\n]{0,200}\)/g;
// A name may hold accented letters: \w alone would cut "société.example" in two.
const WORD = '\\p{L}\\p{N}_';
const NAME = `(?<![${WORD}@./-])(?:[\\p{L}\\p{N}][${WORD}-]{0,62}\\.){1,10}`;
const BARE = new RegExp(`(?:https?://|(?<![${WORD}@.-])www\\.)[^\\s<>"«»“”]+|${NAME}`
  + `\\p{L}{2,24}(?![${WORD}@-])(?:[:/?#][^\\s<>"«»“”]*)?`, 'giu');
const SHOWN = new RegExp(`(?:https?://|www\\.)[^\\s<>]+|${NAME}(?:com|net|org|fr|be|ch|ca|de|uk|io|co|info|gov|test|example)(?![${WORD}@-])`, 'giu');

/** { hasAt, host, query, fragment } of a web address as a browser reads it, or null. */
function parse(link) {
  const rest = link.trim().replace(/^(https?:)?[/\\]*/i, '').replaceAll('\\', '/');
  // The reserved base only gives the scheme: after "//" the host is always the link's own.
  const url = URL.parse(`//${rest}`, 'http://example.com');
  const host = url?.hostname.replace(/^\[|\]$/g, '').replace(/(?<!\.)\.+$/, '') ?? '';
  if (!/^(?:[a-z0-9_.-]+|[0-9a-f.]*:[0-9a-f:.]*)$/.test(host)) return null;
  return { hasAt: /^[^/?#]*@/.test(rest), host };
}

const site = (host) => `.${host.replace(/^www\./, '')}`;

/** True when the address is readable and belongs to another site than host. */
function elsewhere(address, host) {
  const other = parse(address);
  return other !== null && !site(other.host).endsWith(site(host)) && !site(host).endsWith(site(other.host));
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
  const another = (shown.match(SHOWN) ?? []).some((named) => elsewhere(named.replace(/[.,;:!?)]$/, ''), host));
  if (another) return report('suspect', 'text-shows-another-site', host);
  return report('no-signal', 'nothing-matched', host);
}

/** One report per link found. A message over the cap is not read at all: hold it. */
export function checkMessage(message, blocked = new Set()) {
  if (message.length > MAX_MESSAGE) return [{ link: '', host: null, decision: 'unreadable', reason: 'message-too-long' }];
  // Otherwise a decomposed accent or an invisible character cuts a name in two.
  const text = message.replace(INVISIBLE, '').normalize('NFKC');
  // A target starting with "#" or a single "/" stays on your own site.
  const found = [...text.matchAll(MARKDOWN)].filter((m) => !/^(?:#|\.{0,2}\/(?!\/)|(?:mailto|tel):)/i.test(m[2])).map((m) => [m[2], m[1]]);
  for (const [match] of text.replace(MARKDOWN, ' ').matchAll(BARE)) {
    const link = match.replace(/(?<![.,;:!?\]}'*_])[.,;:!?\]}'*_]+$/, '');
    // A closing bracket belongs to the address only if the address opened one.
    found.push([link.includes('(') ? link : link.replace(/(?<!\))\)+$/, ''), '']);
  }
  return found.map(([link, shown]) => checkLink(link, shown, blocked));
}
