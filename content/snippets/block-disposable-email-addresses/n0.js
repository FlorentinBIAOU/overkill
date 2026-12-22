/**
 * Refuse an address whose domain is on a list of throwaway mail services.
 *
 * Rung N0. The list is an argument: load the public list
 * (disposable-email-domains) and say when you fetched it. Nothing here touches
 * the network, so the answer is only as recent as that list.
 *
 * A package pinned to a version freezes the list on the day it was published. To
 * keep it current, download the repository file at regular intervals and read it
 * with loadList. That refuses an error page but can accept a file cut short: compare
 * its size with the last copy, and keep that copy when the download fails. Load the
 * list once at start-up, not at each sign-up.
 *
 * Three verdicts, kept apart: "disposable", "not_listed" and "not_checked".
 * "not_listed" does not mean the mailbox exists or will last; a service opened
 * yesterday, or a private domain pointed at one, gets that answer. Only a
 * confirmation message shows that a mailbox receives, and a throwaway one does too.
 *
 * Every parent domain is tried, so an entry covers its subdomains. If your list
 * holds a shared hosting suffix, all of it is refused: add yours to "allowed".
 *
 * The alias services in ALIAS_DOMAINS (Apple, Firefox Relay, DuckDuckGo,
 * addy.io) are never refused, whatever the list says: some public lists hold them.
 * A person can switch an alias off, but it forwards to a mailbox they keep. That
 * set is short and hand-written: add the ones you meet. The part before the @ is
 * never judged, so "+tag" addresses pass through.
 *
 * A display name, two addresses in one field or a domain written with accents
 * are not repaired: they come back "not_checked". Send the bare address, and an
 * internationalised domain in its punycode form.
 */

const DOMAIN = /^(?:[a-z0-9-]{1,63}\.)+[a-z0-9-]*[a-z][a-z0-9-]*$/;

// Relay domains that forward to a lasting mailbox.
export const ALIAS_DOMAINS = new Set([
  'privaterelay.appleid.com', 'private.icloud.com', 'mozmail.com',
  'duck.com', 'anonaddy.me', 'anonaddy.com',
]);

const BLANKS = /^[\t\n\f\r ]+|(?<![\t\n\f\r ])[\t\n\f\r ]+$/g;
export const MAX_ADDRESS = 254;

/** One domain per line. Throws on anything else, such as an error page. */
export function loadList(text) {
  const domains = new Set();
  text.replace(/^\u{feff}/u, '').split('\n').forEach((line, index) => {
    const entry = line.replace(BLANKS, '').toLowerCase();
    if (!entry || entry.startsWith('#')) return;
    if (!DOMAIN.test(entry)) throw new Error(`line ${index + 1} of the list is not a domain name`);
    domains.add(entry);
  });
  return domains;
}

/**
 * `listedOn` is the day the list was fetched, `today` the day of the check, both
 * "YYYY-MM-DD". A list older than `maxAgeDays`, or dated in the future, is
 * still applied and the report says `stale`.
 *
 * @param {string} address
 * @param {Set<string>} blocklist
 */
export function checkDisposable(address, blocklist, listedOn, today, { allowed = [], maxAgeDays = 30 } = {}) {
  const age = (day(today) - day(listedOn)) / 86_400_000;
  const report = (verdict, reason, domain = null, matched = null) => ({
    verdict, domain, matched, reason, list_age_days: age, stale: age < 0 || age > maxAgeDays,
  });

  if (typeof address !== 'string') return report('not_checked', 'not a text value');
  const written = address.replace(BLANKS, '');
  // Counted in characters, as Python does; the slice keeps a huge input cheap.
  if ([...written.slice(0, 2 * MAX_ADDRESS + 1)].length > MAX_ADDRESS) return report('not_checked', 'longer than an address can be');
  const parts = written.split('@');
  if (parts.length !== 2) return report('not_checked', 'not exactly one @');
  const [local, typed] = parts;
  if (!local) return report('not_checked', 'nothing before the @');
  if (/[^\x00-\x7f]/.test(typed)) return report('not_checked', 'the domain is not written in ASCII');
  const domain = typed.toLowerCase().replace(/\.$/, '');
  if (!DOMAIN.test(domain)) return report('not_checked', 'the part after the @ is not a domain name');

  const labels = domain.split('.');
  const parents = labels.slice(0, -1).map((_, i) => labels.slice(i).join('.'));
  const exceptions = new Set([...allowed].map((entry) => entry.toLowerCase()));
  const excepted = parents.find((parent) => exceptions.has(parent));
  if (excepted) return report('not_listed', 'allowed by your exceptions', domain, excepted);
  const alias = parents.find((parent) => ALIAS_DOMAINS.has(parent));
  if (alias) return report('not_listed', 'domain of a known alias service', domain, alias);
  if (!blocklist?.size) return report('not_checked', 'the list is empty', domain);
  const hit = parents.find((parent) => blocklist.has(parent));
  if (hit) return report('disposable', 'listed as disposable', domain, hit);
  return report('not_listed', 'absent from the list', domain);
}

function day(text) {
  const time = /^\d{4}-\d{2}-\d{2}$/.test(text) ? Date.parse(`${text}T00:00:00Z`) : NaN;
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== text) {
    throw new Error(`not a YYYY-MM-DD date: ${text}`);
  }
  return time;
}
