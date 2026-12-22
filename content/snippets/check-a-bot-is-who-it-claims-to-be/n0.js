/**
 * Confirm that a visitor calling itself a search engine really is one.
 *
 * Level N0. The User-Agent is text the client chooses, so it only says which
 * proof to ask for. Google, Bing and Apple document a two-way DNS check: the
 * address has a reverse name under their domain, and that name resolves back to
 * the address. DuckDuckGo documents a list of addresses instead: pass it in
 * `ranges`.
 *
 * Only .googlebot.com is accepted for Googlebot. Google's general procedure also
 * lists googleusercontent.com, where a rented Google Cloud machine has a reverse
 * name that resolves back to it. Other Google robots are not covered.
 *
 * Pass the address of the connection, or the one your own proxy recorded, never a
 * header the client wrote. A list you pass is only as fresh as your copy of it.
 * Cache answers, keep this check out of a path that cannot wait, and do not treat
 * "undetermined" as an impostor.
 */
import { Resolver } from 'node:dns/promises';
import { BlockList, SocketAddress, isIP } from 'node:net';

// robot: [token looked for in the User-Agent, domains of its reverse names]
const ROBOTS = {
  Googlebot: ['googlebot', ['googlebot.com']],
  bingbot: ['bingbot', ['search.msn.com']],
  Applebot: ['applebot', ['applebot.apple.com']],
  DuckDuckBot: ['duckduckbot', []],
};
const family = (address) => (isIP(address) === 6 ? 'ipv6' : 'ipv4');

function network(prefixes) {
  const list = new BlockList();
  for (const prefix of prefixes) {
    const [address, bits] = prefix.split('/');
    list.addSubnet(address, Number(bits ?? (isIP(address) === 6 ? 128 : 32)), family(address));
  }
  return list;
}

const INTERNAL = network(['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8',
  '169.254.0.0/16', '172.16.0.0/12', '192.168.0.0/16', '::/127', 'fc00::/7', 'fe80::/10']);
const MAX_NAMES = 5; // whoever owns the address writes its reverse names

/** An empty list means "no such record"; any other failure throws. */
export function systemResolver(dns = new Resolver({ timeout: 2000, tries: 2 })) {
  const records = (query) => query.catch((error) => {
    if (error.code === 'ENOTFOUND' || error.code === 'ENODATA') return [];
    throw error;
  });
  return {
    reverse: (address) => records(dns.reverse(address)),
    forward: async (name) => (await Promise.all([records(dns.resolve4(name)), records(dns.resolve6(name))])).flat(),
  };
}

// A dual-stack server reports an IPv4 visitor as ::ffff:a.b.c.d.
function normalise(text) {
  const address = String(text).trim().split('%')[0];
  if (isIP(address) !== 6) return isIP(address) ? address : null;
  const full = new SocketAddress({ address, family: 'ipv6' }).address;
  return /^::ffff:([\d.]+)$/.exec(full)?.[1] ?? full;
}

/**
 * verdict: "confirmed", "not_confirmed", "undetermined" or "no_claim".
 * ranges: {robot: the JSON document its operator publishes}.
 */
export async function verifyBot(userAgent, ip, { resolver, ranges = {} } = {}) {
  const claimed = String(userAgent ?? '').toLowerCase();
  const robot = Object.keys(ROBOTS).find((r) => claimed.includes(ROBOTS[r][0])) ?? null;
  const answer = (verdict, reason) => ({ robot, verdict, reason });

  if (robot === null) return answer('no_claim', 'the user agent names no robot this function covers');
  const address = normalise(ip);
  if (address === null) return answer('undetermined', 'the address is not a valid IP address');
  if (INTERNAL.check(address, family(address))) return answer('undetermined', "the address is internal: this is not the visitor's address");
  const domains = ROBOTS[robot][1];
  const published = ranges[robot];
  if (published !== undefined) {
    const list = network(published.prefixes.map((p) => p.ipv4Prefix ?? p.ipv6Prefix));
    if (list.check(address, family(address))) return answer('confirmed', 'the address is in the list provided for this robot');
    if (!domains.length) return answer('not_confirmed', 'the address is not in the list provided for this robot');
  }
  if (!domains.length) return answer('undetermined', 'no address list was provided for this robot');

  const dns = resolver ?? systemResolver();
  const names = await dns.reverse(address).catch(() => null);
  if (!names) return answer('undetermined', 'a DNS lookup failed');
  if (!names.length) return answer('not_confirmed', 'the address has no reverse DNS name');
  const ours = names.map((n) => n.toLowerCase().replace(/\.$/, ''))
    .filter((n) => domains.some((d) => n.endsWith(`.${d}`)));
  if (!ours.length) return answer('not_confirmed', "no reverse name of the address is under the operator's domain");
  const same = network([address]);
  let failed = false;
  for (const name of ours.slice(0, MAX_NAMES)) {
    try {
      const found = await dns.forward(name);
      if (found.some((a) => isIP(a) && same.check(a, family(a)))) {
        return answer('confirmed', "the reverse name is under the operator's domain and resolves back to the address");
      }
    } catch {
      failed = true;
    }
  }
  if (failed) return answer('undetermined', 'a DNS lookup failed');
  return answer('not_confirmed', 'the reverse name does not resolve back to the address');
}
