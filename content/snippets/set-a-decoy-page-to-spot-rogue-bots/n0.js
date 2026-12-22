/**
 * Set a decoy page, forbid it in robots.txt, and report who requests it anyway.
 *
 * Rung N0. Node's standard library only. Three pieces, in this order:
 *
 * 1. In robots.txt, "Disallow: /the-decoy/" under "User-agent: *" and under every
 *    named group: a crawler that finds its own name ignores the "*" group. Publish
 *    it a day before the link, since crawlers may keep an old copy that long.
 * 2. In your pages, the link in `DECOY_LINK`. It is not displayed, so neither a
 *    screen reader nor the keyboard reaches it. A browser that applies neither shows
 *    it, which is why its text says not to follow it. Keep the decoy out of your
 *    sitemap.
 * 3. On your access log ("combined" format of nginx and Apache), `report`.
 *
 * It reports and does nothing else: no block, no slowdown, no fake content. An entry
 * in the report is a request, not a proof. A person who reads robots.txt and types
 * the address is in it, and so is every visitor of another site that loads your
 * decoy address as an image. One address can also be shared by many people.
 *
 * The address is the one your server wrote first on the line. Behind a proxy,
 * configure the server to log the client's address, and trust a forwarded header
 * only when your own proxy set it: a client can write that header. A request line
 * that carries a full URL instead of a path is not matched.
 *
 * An address with an accent can be written as it is or percent-encoded, in
 * robots.txt, in the call and in the log: the three are brought to one spelling.
 */
import { BlockList, isIP } from 'node:net';

const LINE = /^(\S+) \S+ \S+ \[([^\]]*)\] "([^"\\]*(?:\\.[^"\\]*)*)" \d{3} (?:\d+|-)(?: "[^"\\]*(?:\\.[^"\\]*)*" "([^"\\]*(?:\\.[^"\\]*)*)")?/;
export const MAXIMUM_LINE = 16384;
const BOM = String.fromCharCode(0xfeff);
const INTERNAL = new BlockList();
for (const range of ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16', '127.0.0.0/8',
  '169.254.0.0/16', '100.64.0.0/10', '::1/128', 'fc00::/7', 'fe80::/10']) {
  const [network, bits] = range.split('/');
  INTERNAL.addSubnet(network, Number(bits), network.includes(':') ? 'ipv6' : 'ipv4');
}

const stripBom = (text) => (text.startsWith(BOM) ? text.slice(1) : text);
// For your pages, with your own address. The inline style holds if a rule of yours shows `hidden`.
export const DECOY_LINK = '<a href="/members-archive/" rel="nofollow" hidden style="display:none">'
  + 'Trap for automated programs, do not follow</a>';

/** The crawler names that this robots.txt does not forbid to request the decoy. */
export function openGroups(robotsTxt, decoy) {
  const groups = new Map([['*', { allow: 0, disallow: 0 }]]);
  let [names, inRules] = [[], true];
  for (const line of stripBom(robotsTxt).split(/\r\n|\r|\n/)) {
    const [head, ...rest] = line.split('#')[0].split(':');
    const key = head.trim().toLowerCase();
    const value = rest.join(':').trim();
    if (key === 'user-agent') {
      [names, inRules] = [inRules ? [] : names, false];
      names.push(value.toLowerCase());
      if (!groups.has(value.toLowerCase())) groups.set(value.toLowerCase(), { allow: 0, disallow: 0 });
    } else if (key === 'allow' || key === 'disallow') {
      inRules = true;
      const rule = oneSpelling(value);
      if (!rule || !matches(rule, oneSpelling(decoy))) continue;
      for (const name of names) groups.get(name)[key] = Math.max(groups.get(name)[key], rule.length);
    }
  }
  // The longest rule wins, and Allow wins a tie (RFC 9309).
  return [...groups].filter(([, rule]) => rule.disallow <= rule.allow).map(([name]) => name);
}

function matches(rule, path) {
  const anchored = rule.endsWith('$');
  const body = (anchored ? rule.slice(0, -1) : rule).split('*')
    .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${anchored ? '$' : ''}`).test(path);
}

/**
 * Who requested the decoy. Throws when the rules do not forbid it, because the
 * report would then name crawlers that did nothing wrong.
 */
export function report(logLines, robotsTxt, decoy) {
  if (!decoy.startsWith('/') || decoy === '/' || /[?#]/.test(decoy)) {
    throw new RangeError('the decoy must be a path below the root, such as /members-archive/');
  }
  const unguarded = openGroups(robotsTxt, decoy);
  if (unguarded.length) throw new RangeError(`robots.txt does not forbid the decoy to: ${unguarded.join(', ')}`);

  const [seen, readers, visitors, skipped] = [new Map(), new Set(), [], []];
  let [target, unreadable] = [oneSpelling(decoy), 0];
  for (const raw of logLines) {
    const line = stripBom(raw);
    if (!line.trim()) continue;
    const found = line.length <= MAXIMUM_LINE ? LINE.exec(line) : null;
    if (!found) { unreadable += 1; continue; }
    const [, address, when, request, agent] = found;
    const path = oneSpelling((request.trim().split(/\s+/)[1] ?? '').split('?')[0]);
    if (path === '/robots.txt') readers.add(address);
    if (!path.startsWith(target)) continue;
    if (!seen.has(address)) seen.set(address, { address, hits: 0, first: when, agent: agent ?? null });
    seen.get(address).hits += 1;
  }

  for (const [address, visitor] of seen) {
    if (isInternal(address)) skipped.push({ ...visitor, reason: 'internal network address' });
    else visitors.push({ ...visitor, read_rules: readers.has(address) });
  }
  return { visitors, skipped, unreadable };
}

// RFC 9309, 2.2.2: "é" and "%C3%A9" are the same address. nginx logs a raw "é" as "\xC3\xA9".
const oneSpelling = (path) => path.toWellFormed().replace(/[^!-~]+/g, encodeURIComponent)
  .replace(/(?:%|\\x)([0-9a-f]{2})/gi, (_, hex) => {
    const char = String.fromCharCode(Number.parseInt(hex, 16));
    return /[!-~]/.test(char) && !'/?#%*$'.includes(char) ? char : `%${hex.toUpperCase()}`;
  });

function isInternal(address) {
  const bare = address.replace(/^::ffff:/i, '');
  const family = isIP(bare);
  // A host name has nothing to compare, so it stays in the report.
  return family !== 0 && INTERNAL.check(bare, family === 6 ? 'ipv6' : 'ipv4');
}
