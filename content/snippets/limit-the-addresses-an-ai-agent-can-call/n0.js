/**
 * Fetch a web address for an agent only if you listed its host and it is public.
 *
 * Rung N0. The host is compared with your list as a whole name: text that merely
 * starts with an approved name is refused. An accented name is compared in the form
 * DNS stores, "xn--...", so "straße" and "strasse" stay two different names. The name
 * is then resolved once, every address found must be public, and the connection goes
 * to those same addresses, so a DNS answer that changes afterwards has no effect. The
 * client never follows a redirect by itself: each one goes through the same checks.
 *
 * The refusals you will meet first. A subdomain is another host: list "www." too,
 * and the host that downloads redirect to. An internal service is refused even when
 * listed. So is a site reached through 64:ff9b:: addresses, on IPv6-only networks.
 * Only GET over https on port 443 is handled, with no credentials and no proxy. A
 * name with an invisible character or a capital "ẞ" is accepted only in its "xn--"
 * form. A long page can pass MAX_BYTES and comes back as "failed": raise it if needed.
 *
 * Not seen: what the agent writes into an approved address, which leaves with the
 * request; what an approved site does with it, such as relaying to another site;
 * an internal service that answers on a public address, if you list it. The text
 * that comes back is untrusted. And a command the agent runs does not go through
 * this function at all: there, let traffic out through a filtering proxy only.
 *
 * "refuse" means a rule said no. "failed" means no rule did, and no usable answer
 * came. Log the reason and send the agent the decision only, because the reasons
 * tell which internal names exist. The timeout covers one exchange, redirects apart;
 * finding the address is not timed.
 */

import dns from 'node:dns';
import { once } from 'node:events';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';

export const MAX_BYTES = 1_000_000;
export const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 10_000;
// Host, optional port 443, then the path and query, then a fragment that is not sent.
const ADDRESS = /^https:\/\/([^\s\x00-\x1f\\/?#@:%[\]]+)(?::443)?([/?][^\s\x00-\x1f\\#]*)?(?:#[^\s\x00-\x1f]*)?$/i;
const HOST_NAME = /^([a-z0-9_-]+\.)+[a-z][a-z0-9-]*$/;
// What cannot be in a host name, control and space characters, and what URL libraries drop or read in different ways inside a name.
const UNSAFE = /[\p{C}\p{Z}\p{Default_Ignorable_Code_Point}\u1e9e\\/?#@:%[\]]/u;
// IANA special-purpose blocks, multicast, and 168.63.129.16, which serves Azure machines.
const NOT_PUBLIC = blockList(
  '0.0.0.0/8 10.0.0.0/8 100.64.0.0/10 127.0.0.0/8 168.63.129.16/32 169.254.0.0/16 172.16.0.0/12 192.0.0.0/24 ' +
  '192.0.2.0/24 192.88.99.0/24 192.168.0.0/16 198.18.0.0/15 198.51.100.0/24 203.0.113.0/24 224.0.0.0/4 ' +
  '240.0.0.0/4 2001::/23 2001:db8::/32 2002::/16 3fff::/20');
const IPV6_INTERNET = blockList('2000::/3');

/**
 * Return { decision: 'allow' | 'refuse' | 'failed', reason, url, status, body }.
 *
 * "allowedHosts" comes from your configuration, never from the agent. "url" in
 * the result is the address the decision is about, after any redirect.
 */
export async function fetchAllowed(url, allowedHosts, { resolve = systemResolve, send = httpsGet } = {}) {
  const allowed = new Set(Array.isArray(allowedHosts) ? allowedHosts.map(ascii) : ['']);
  if (![...allowed].every((name) => HOST_NAME.test(name))) {
    throw new Error('allowedHosts must be a list of full host names, such as api.example.com');
  }
  const end = (decision, reason, status = null, body = null) => ({ decision, reason, url, status, body });

  for (let turn = 0; turn <= MAX_REDIRECTS; turn += 1) {
    const parts = typeof url === 'string' ? ADDRESS.exec(url) : null;
    if (!parts) return end('refuse', 'this is not a plain https address');
    const host = ascii(parts[1]);
    if (!allowed.has(host)) return end('refuse', 'the host is not on the list');
    const { pathname, search } = new URL(url);
    try {
      const addresses = await resolve(host);
      if (!addresses.length || !addresses.every(isPublic)) {
        return end('refuse', 'the host does not lead only to public addresses');
      }
      const { status, location, body } = await send(host, pathname + search, addresses);
      if (body.length > MAX_BYTES) return end('failed', `the answer is larger than ${MAX_BYTES} bytes`);
      if (![301, 302, 303, 307, 308].includes(status) || !location) {
        return end('allow', 'the host is on the list and public', status, body);
      }
      url = new URL(location, url).href;
    } catch {
      return end('failed', 'the host was not found or did not answer properly');
    }
  }
  return end('refuse', `there are more than ${MAX_REDIRECTS} redirects`);
}

export function isPublic(address) {
  const type = isIP(address) === 6 ? 'ipv6' : 'ipv4';
  return isIP(address) > 0 && (type === 'ipv4' || IPV6_INTERNET.check(address, type)) && !NOT_PUBLIC.check(address, type);
}

const systemResolve = async (host) => (await dns.promises.lookup(host, { all: true })).map((found) => found.address);

/** Connect to the checked addresses; the certificate is still checked for the name. */
async function httpsGet(host, path, addresses) {
  const lookup = (_name, _options, done) => done(null, addresses.map((address) => ({ address, family: isIP(address) })));
  // agent: false opens a new connection instead of reusing one this code did not check.
  const request = https.get({
    host, path, lookup, agent: false, autoSelectFamily: true, autoSelectFamilyAttemptTimeout: 2_000,
    headers: { 'user-agent': 'agent-fetch' }, signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  request.on('error', () => {}); // once() and the loop below report the error; this only avoids a crash.
  const [answer] = await once(request, 'response');
  const chunks = [];
  let size = 0;
  for await (const chunk of answer) {
    chunks.push(chunk);
    if ((size += chunk.length) > MAX_BYTES) break;
  }
  return { status: answer.statusCode, location: answer.headers.location, body: Buffer.concat(chunks) };
}

function blockList(blocks) {
  const list = new BlockList();
  for (const [start, bits] of blocks.split(' ').map((block) => block.split('/'))) {
    list.addSubnet(start, Number(bits), isIP(start) === 6 ? 'ipv6' : 'ipv4');
  }
  return list;
}

/** The name as DNS stores it, or an empty text. */
const ascii = (name) =>
  !UNSAFE.test(name) && URL.canParse(`https://${name}`) ? new URL(`https://${name}`).hostname.replace(/\.$/, '') : '';
