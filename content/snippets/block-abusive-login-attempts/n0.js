/**
 * Block abusive login attempts without handing anyone a way to lock an account.
 *
 * Level N0. Failures are counted three ways over a sliding window of 15 minutes:
 * - one account from one address: 5, then that pair is blocked;
 * - one address over many accounts: 20 different accounts, then it is blocked;
 * - one account from all addresses: 10, then a challenge is asked, never a block.
 * A known device is counted on its own, outside the last two. No dependency.
 *
 * Call `attempt` BEFORE checking the password: it counts the attempt as a failure
 * at once, so that requests sent together cannot all read the same count. Call
 * `succeeded` when the password turns out right.
 *
 * The caller's part:
 * - `account` is the identifier your user lookup uses, `address` is the one your
 *   server saw: never a header the client can write. Behind your own proxy, take
 *   the value the proxy sets, or all your users share the proxy's address;
 * - `device` comes from a signed cookie that YOU issued after a successful login of
 *   this account and have just verified; otherwise leave it empty;
 * - "challenge" asks for a step the attacker cannot pass and the owner can, such
 *   as a link sent by e-mail. Treated as a refusal, it locks the owner out;
 * - once it is passed, call again with `challengePassed: true`.
 *
 * Limits: the counters live in one process and are lost on restart. Someone behind
 * the same address as the owner can block that pair. Behind an address blocked for
 * spraying, people without a known device wait too. Guessing spread over many
 * addresses still gets 10 tries per window on each account before the challenge.
 * An IPv6 address is counted by its /64 block.
 */
export class LoginGuard {
  constructor({ pairLimit = 5, sprayLimit = 20, accountLimit = 10, window = 900 } = {}) {
    // seen: [kind, ...] -> Map(entry -> time)
    Object.assign(this, { pairLimit, sprayLimit, accountLimit, window, calls: 0, due: 1000, seen: new Map() });
  }

  attempt(account, address, { now = performance.now() / 1000, device, challengePassed = false } = {}) {
    const name = readAccount(account);
    const place = readAddress(address);
    if (!name) return answer('block', 'no account name');
    const source = device ? `device ${device}` : place;
    const pair = source && JSON.stringify(['pair', name, source]);
    const spray = place && !device && JSON.stringify(['address', place]);
    const total = !device && JSON.stringify(['account', name]);
    this.sweep(now);
    for (const [key, limit, why] of [
      [pair, this.pairLimit, 'too many failures from this device or address on this account'],
      [spray, this.sprayLimit, 'too many different accounts failed from this address'],
    ]) {
      const held = this.live(key, now);
      if (held.size >= limit) return answer('block', why, Math.min(...held.values()) + this.window - now);
    }
    if (this.live(total, now).size >= this.accountLimit && !challengePassed) return answer('challenge', 'too many failures on this account');
    // No await between the reads above and the writes below: nothing can slip in.
    this.calls += 1;
    for (const [key, entry] of [[pair, this.calls], [total, JSON.stringify([source, this.calls])], [spray, name]]) {
      if (key) this.seen.set(key, (this.seen.get(key) ?? new Map()).set(entry, now));
    }
    return answer('allow', source ? 'under every limit' : 'address not read, account count only');
  }

  succeeded(account, address, { device } = {}) {
    const name = readAccount(account);
    const place = readAddress(address);
    const source = device ? `device ${device}` : place;
    this.seen.delete(JSON.stringify(['pair', name, source]));
    if (device) return;
    this.seen.get(JSON.stringify(['address', place]))?.delete(name);
    const total = this.seen.get(JSON.stringify(['account', name])) ?? new Map();
    const mine = [...total.keys()].filter((entry) => JSON.parse(entry)[0] === source);
    // Without an address, only the latest attempt is known to be this one.
    for (const entry of source ? mine : mine.slice(-1)) total.delete(entry);
  }

  live(key, now) {
    const kept = new Map([...(this.seen.get(key) ?? [])].filter(([, at]) => now - at < this.window));
    if (this.seen.has(key)) this.seen.set(key, kept);
    return kept;
  }

  /** Now and then, forget the keys whose every entry has expired. */
  sweep(now) {
    if ((this.due -= 1) > 0) return;
    for (const key of this.seen.keys()) if (this.live(key, now).size === 0) this.seen.delete(key);
    this.due = Math.max(1000, this.seen.size);
  }
}

const answer = (action, reason, wait = 0) => ({ action, reason, retry_after: Math.ceil(wait) });

function readAccount(value) {
  const text = typeof value === 'string' ? value.slice(0, 320).normalize('NFKC') : '';
  // Invisible format characters (zero width space, byte order mark) are dropped.
  return text.replace(/\p{Cf}/gu, '').trim().toLowerCase();
}

/** One IPv4 address, or one IPv6 /64 block; null when it cannot be read. */
function readAddress(value) {
  // A port is dropped: "203.0.113.4:5512" and "[2001:db8::1]:443" are common.
  const given = typeof value === 'string' ? value.trim() : '';
  const withPort = /^\[(.+)\](:[0-9]+)?$|^([0-9.]+):[0-9]+$/.exec(given);
  let text = (withPort ? (withPort[1] ?? withPort[3]) : given).split('%')[0].toLowerCase();
  const byte = '(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])';
  const ipv4 = new RegExp(`^${byte}([.]${byte}){3}$`);
  if (ipv4.test(text)) return text;
  // "::ffff:192.0.2.1" is an IPv4 address. Any other dotted tail lies beyond the /64.
  const tail = text.slice(text.lastIndexOf(':') + 1);
  if (text === `::ffff:${tail}` && ipv4.test(tail)) return tail;
  if (ipv4.test(tail)) text = `${text.slice(0, -tail.length)}0:0`;
  const halves = text.split('::').map((half) => (half ? half.split(':') : []));
  const [start, end = []] = halves;
  const missing = 8 - start.length - end.length;
  if (halves.length > 2 || (halves.length === 2 ? missing < 1 : missing !== 0)) return null;
  if (![...start, ...end].every((group) => /^[0-9a-f]{1,4}$/.test(group))) return null;
  const all = [...start, ...Array(missing).fill('0'), ...end].map((group) => parseInt(group, 16));
  if (all.slice(0, 5).every((group) => group === 0) && all[5] === 0xffff) {
    return [all[6] >> 8, all[6] & 255, all[7] >> 8, all[7] & 255].join('.');
  }
  return `${all.slice(0, 4).map((group) => group.toString(16).padStart(4, '0')).join('')}/64`;
}
