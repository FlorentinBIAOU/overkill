/**
 * Say whether a host name imitates one of yours, from the two names alone.
 *
 * Rung N0. Feed it what turns up in a mail log, a support ticket or a list of new
 * certificates: a bare host, a URL or an e-mail address. A name is compared after
 * both sides are folded the same way: punycode is decoded, accents are dropped, a
 * short table turns lookalike characters into the Latin letter they pass for, and
 * hyphens are removed. Then come four signals, strongest first: your name under
 * another ending or in front of another domain, the same reading once folded, one
 * letter added, dropped, changed or swapped, and your name inside a longer one.
 *
 * Give it one address at a time. In "Name <address>" the sender writes the name,
 * so only the address is read. A text that holds two addresses, or that reads as a
 * link as well as an e-mail address, is "unreadable": a person has to look.
 *
 * Under five letters only the first two apply, and your name as a whole word
 * between hyphens: one letter of difference would catch half the short names. From
 * five letters on, your name is also found inside an ordinary word ("marin" in
 * "sous-marine"). Two changes at once usually raise nothing: another letter plus
 * an added word ("banqve-dupont-securite"), two other letters, a name cut by a dot,
 * shortened or turned round.
 *
 * The table is short, not the full Unicode list of confusables. In a long name a
 * single unlisted character is still one change away; two of them are not.
 *
 * Give your domains as registered ("shop.example", not "www.shop.example"), all of
 * them: one you forget is reported as an imitation. "no-signal" means these two
 * names do not look alike, not that the address is safe. An honest neighbour one
 * letter away is reported like a fraud, and nothing here looks up who owns it.
 */

import { domainToUnicode } from 'node:url';

export const MAX_INPUT = 2048;
export const MAX_HOST = 253;
export const MAX_LABEL = 63;
export const MIN_FUZZY = 5;
// Cyrillic, then Greek, then dotless i, alpha, script g, zero and one.
const PASSES_FOR = new Map(Array.from('аеорсхуіјѕԁԛԝһӏοανικρıɑɡ01', (c, i) => [c, 'aeopcxyijsdqwhloavikpiagol'[i]]));
// Characters a reader never sees: soft hyphen, zero-width ones, byte order mark.
const IGNORED = /[\u{ad}\u{200b}-\u{200d}\u{2060}\u{feff}]/gu;
// "Name <address>". A name holding "/", "?" or "#" must be set apart by a space.
const NAMED = /^(?:[^/?#\\>]*|(?![a-z0-9+.-]+:[/\\])[^>]*[ \t](?=<[^<>]*@))<([^<>]*)>$/;
// Two addresses in one text: a list, a stray "<", or "site.example/x@other.example".
const TWO = new RegExp([/^[^/?#\\]*[,;]|[ \t]<|^(?=[^@]*@)[^\s<>]*[\s<>]/,
  /^(?![a-z0-9+.-]+:\/\/)[^/?#\\]*[/?#\\].*@[^@/?#\\.]+\.[^@/?#\\]+$/].map((part) => part.source).join('|'));
const SIGNALS = ['same-name', 'same-once-folded', 'one-change-away', 'contains-your-name'];

/** One label in readable form, or null when it cannot be part of a host name. */
function decodeLabel(label) {
  if (label === '' || [...label].length > MAX_LABEL) return null;
  // Gives "" for punycode that does not decode, or decodes to what a name cannot hold.
  if (label.startsWith('xn--')) label = domainToUnicode(label);
  return label && /^[\p{L}\p{M}\p{N}_-]+$/u.test(label) ? label.normalize('NFC') : null;
}

/** The host in a bare name, a URL or an e-mail address, or null. */
export function hostOf(input) {
  if (typeof input !== 'string' || input.length > 2 * MAX_INPUT || [...input].length > MAX_INPUT) return null;
  let text = input.replace(IGNORED, '').normalize('NFKC').trim().toLowerCase();
  text = text.replace(NAMED, (_, address) => address);
  if (TWO.test(text)) return null;
  // Only a leading scheme: a "://" further on belongs to a path or a query.
  text = text.replace(/^[a-z0-9+.-]+:\/\//, '');
  // What precedes the last "@" is a user name, however much it looks like a site.
  const authority = text.split(/[/?#\\]/)[0];
  const host = authority.split('@').at(-1).split(':')[0].replaceAll('。', '.').replace(/(?<!\.)\.+$/, '');
  const labels = host.split('.').map(decodeLabel);
  if ([...host].length > MAX_HOST || labels.length < 2 || labels.includes(null)) return null;
  return labels.join('.');
}

export function fold(label) {
  const plain = Array.from(label.normalize('NFD').replace(/\p{M}/gu, ''), (c) => PASSES_FOR.get(c) ?? c).join('');
  return plain.replaceAll('rn', 'm').replaceAll('vv', 'w').replace(/[-_]/g, '');
}

/** One letter added, dropped, changed, or swapped with the next one. */
export function oneChange(first, second) {
  const [a, b] = [Array.from(first), Array.from(second)];
  if (first === second || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < Math.min(a.length, b.length) && a[i] === b[i]) i += 1;
  const same = (x, y) => a.slice(x).join('') === b.slice(y).join('');
  const swapped = a[i] === b[i + 1] && a[i + 1] === b[i] && same(i + 2, i + 2);
  return same(i + 1, i + 1) || same(i, i + 1) || same(i + 1, i) || swapped;
}

/** The signal one label of the host gives about one of your names, or null. */
function compare(label, name) {
  if (label === name) return 'same-name';
  const [seen, mine] = [fold(label), fold(name)];
  if (seen === mine) return 'same-once-folded';
  const longEnough = [...mine].length >= MIN_FUZZY;
  if (longEnough && oneChange(seen, mine)) return 'one-change-away';
  const inside = longEnough ? seen.includes(mine) : label.split('-').map(fold).includes(mine);
  return inside ? 'contains-your-name' : null;
}

/**
 * `decision` is "yours", "suspect", "no-signal" or "unreadable"; `reason` says
 * what was seen, and `of` which of your domains it concerns.
 */
export function checkDomain(address, ownDomains) {
  const owned = Array.isArray(ownDomains) ? ownDomains.map(hostOf) : [];
  if (owned.length === 0 || owned.some((own) => own === null || own.startsWith('www.'))) {
    throw new RangeError('ownDomains is a list of registered domains, without www');
  }
  const host = hostOf(address);
  if (host === null) return report(null, 'unreadable', 'not-a-host-name');
  const exact = owned.find((own) => host === own || host.endsWith(`.${own}`));
  if (exact) return report(host, 'yours', 'your-domain', exact);
  let best = null;
  for (const own of owned) {
    const name = own.split('.')[0];
    for (const label of host.split('.').slice(0, -1)) {
      const signal = compare(label, name);
      if (signal && (best === null || SIGNALS.indexOf(signal) < SIGNALS.indexOf(best[0]))) best = [signal, own];
    }
  }
  return best === null ? report(host, 'no-signal', 'nothing-matched') : report(host, 'suspect', ...best);
}

function report(host, decision, reason, of = null) {
  return { host, decision, reason, of };
}
