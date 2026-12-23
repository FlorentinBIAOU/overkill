/**
 * Count recent payment attempts before charging a card, and ask for a check
 * when a count is unusual.
 *
 * Rung N0. Four counts over the last hour, no dependency, no training data:
 * different cards on one account, different accounts on one card, declines on
 * one card, different declined cards on one network address. Nothing here
 * refuses a payment. "verify" means a step more: 3-D Secure, or a human look.
 * Some cards do not support 3-D Secure: decide beforehand what happens then.
 *
 * "no-signal" is not "honest". A stolen card that works first time leaves
 * nothing to count. Neither does a script that changes card, account and
 * address on every try, or one that waits more than an hour between tries.
 *
 * The limits are starting points, not measurements. Run them over your own past
 * orders before turning them on. A phone operator, an office or a campus puts
 * many buyers behind one address, which is why only declined cards count there.
 * Staff keying in phone orders under one email will trip the first rule, and a
 * household with three accounts on one card the second. Pass `rules` to change a
 * limit. Raising the last one spares buyers who share an address, and flags later
 * somebody who opens a new account for each card.
 *
 * What to pass in. "card" is the fingerprint your payment provider gives for a
 * card, never its number, and not a one-off payment id: that one changes on
 * every try and hides a card that comes back. The same card used through a phone
 * wallet may carry a second fingerprint. "ip" is the address your own
 * server saw, not one the browser can write. "at" and "now" are in seconds.
 * "declined" is false until the bank has answered.
 *
 * The time taken grows with the list: pass the last hour only. With thousands of
 * attempts an hour, let your database do the counting.
 *
 * "incomplete" means nothing unusual was counted, but part of the data could not
 * be read. "missing" lists what is unreadable on this order, "skipped" counts the
 * past attempts that could not be used at all, and "partial" those that lacked a
 * usable card, email or address.
 *
 * Declines of one card at the same instant count once, since payment notices
 * often arrive twice. Dots inside a Gmail name are kept, so they make two accounts.
 */

const WINDOW = 3600; // seconds
const DECADE = 315_360_000; // seconds

// [rule, group attempts by, count different, only declined ones, limit]
export const RULES = [
  ['cards-per-account', 'email', 'card', false, 4],
  ['accounts-per-card', 'card', 'email', false, 3],
  ['declines-per-card', 'card', 'at', true, 4],
  ['declined-cards-per-ip', 'ip', 'card', true, 5],
];

const BLANK = /[\s\x00-\x1f\x7f-\x9f\u{200b}-\u{200d}\u{feff}]+/gu;
const CARD_NUMBER = /^[0-9]([.-]?[0-9]){13,18}$/;
const EMAIL = /^([^@+<>,;]+)(?:\+[^@<>,;]*)?@([^@<>,;]+)$/;
// Your own proxy or a home network: every buyer would share it.
const PRIVATE =
  /^(0|10|127|169\.254|192\.168|172\.(1[6-9]|2[0-9]|3[01])|100\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7]))\./;

const clean = (value) => (typeof value === 'string' ? value.normalize('NFKC').replace(BLANK, '') : '');

/** Fourteen to nineteen digits look like a card number: not used, nor returned. */
function cardKey(value) {
  const text = clean(value);
  return !text || CARD_NUMBER.test(text) ? null : text;
}

/** Same mailbox, same key: "Awa+promo@shop.example" is "awa@shop.example". */
function emailKey(value) {
  const found = EMAIL.exec(clean(value).toLowerCase());
  return found ? `${found[1]}@${found[2]}` : null;
}

/** An IPv4 address, or the /64 network of an IPv6 one: one line often holds a whole /64. */
function ipKey(value) {
  const text = clean(value).toLowerCase().replace(/^::ffff:(?=[0-9]+\.)/, '');
  if (/^[0-9]{1,3}(\.[0-9]{1,3}){3}$/.test(text)) return PRIVATE.test(text) ? null : text;
  if (!/^[0-9a-f]{0,4}(:[0-9a-f]{0,4}){2,8}$/.test(text)) return null;
  const gap = text.indexOf('::');
  const sides = gap < 0 ? [text, ''] : [text.slice(0, gap), text.slice(gap + 2)];
  const [left, right] = sides.map((side) => side.split(':').filter(Boolean));
  const zeros = gap < 0 ? 0 : Math.max(8 - left.length - right.length, 0);
  const groups = [...left, ...Array(zeros).fill('0'), ...right];
  const network = groups.slice(0, 4).map((g) => parseInt(g, 16).toString(16)).join(':');
  // Public addresses start with 2 or 3; the others are local or reserved.
  return groups.length === 8 && /^[23][0-9a-f]{3}:/.test(network) ? network : null;
}

const keys = (attempt) => ({
  card: cardKey(attempt.card),
  email: emailKey(attempt.email),
  ip: ipKey(attempt.ip),
});

/** A date absurdly far away is refused: seconds mixed with milliseconds, for one. */
const usable = (attempt, now) =>
  typeof attempt?.declined === 'boolean' && typeof attempt.at === 'number'
  && now - DECADE < attempt.at && attempt.at < now + WINDOW;

/** `order` is about to be paid; `attempts` are the earlier ones, declined or not. */
export function check(order, attempts, now, rules = RULES) {
  const current = keys(order ?? {});
  const good = attempts.filter((a) => usable(a, now));
  const recent = good.filter((a) => a.at > now - WINDOW).map((a) => ({ ...a, ...keys(a) }));
  const signals = [];
  for (const [rule, group, counted, onlyDeclined, limit] of rules) {
    if (current[group] === null) continue;
    const same = recent.filter((a) => a[group] === current[group] && (a.declined || !onlyDeclined));
    const found = new Set(same.map((a) => a[counted]));
    if (!onlyDeclined) found.add(current[counted]);
    found.delete(null);
    if (found.size >= limit) signals.push({ rule, count: found.size, limit });
  }
  const missing = Object.keys(current).filter((name) => current[name] === null);
  const partial = recent.filter((a) => a.card === null || a.email === null || a.ip === null).length;
  const skipped = attempts.length - good.length;
  const status = missing.length || partial || skipped ? 'incomplete' : 'no-signal';
  return { status: signals.length ? 'verify' : status, signals, missing, read: recent.length, partial, skipped };
}
