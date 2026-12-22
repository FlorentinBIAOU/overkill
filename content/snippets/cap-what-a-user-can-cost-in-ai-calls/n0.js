/**
 * Stop one user's calls at a budget, even when several start at once.
 *
 * Level N0. Hold the most a call can cost BEFORE making it, then replace the
 * hold with the billed amount. Check and hold happen in one write transaction,
 * so two calls cannot both take the last of the budget. Uses `node:sqlite`,
 * built into Node (no flag needed from 22.13, still marked experimental in 22).
 *
 * Amounts are whole numbers of the smallest unit you bill in (millionths of
 * your currency, say), passed as integers, BigInts or strings of digits, never
 * as fractions, and returned as strings of digits. Prices are yours: none is
 * written here.
 *
 * The caller's part:
 * - `user`, `call` and `cap` come from your server, never from the request body;
 * - put the period in `user` ("u42:2026-12") if the budget renews;
 * - hold a maximum, not an average: `worstCase` with the output limit you send;
 * - settle with 0 only if you know the call was not billed; a hold nobody
 *   settles stays held;
 * - if the database throws, do not make the call.
 */
import { DatabaseSync } from 'node:sqlite';

export const MAX_AMOUNT = 10n ** 15n;
const PER = 1_000_000n; // prices are given per this many tokens

export function openLedger(path) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 5000');
  db.exec('CREATE TABLE IF NOT EXISTS account (user TEXT PRIMARY KEY, committed INTEGER NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS hold (call TEXT PRIMARY KEY, user TEXT NOT NULL,'
    + ' amount INTEGER NOT NULL, settled INTEGER NOT NULL)');
  return db;
}

/** The most one call can be billed, rounded up once, after the sum. */
export function worstCase(inputTokens, maxOutputTokens, inputPrice, outputPrice) {
  const total = amount(inputTokens) * amount(inputPrice)
    + amount(maxOutputTokens) * amount(outputPrice);
  return String((total + PER - 1n) / PER);
}

export function reserve(db, user, call, estimate, cap) {
  const held = amount(estimate, 1n);
  const limit = amount(cap);
  name(user);
  name(call);
  return write(db, () => {
    const answer = (allowed, reason) => ({ allowed, remaining: String(limit - BigInt(spentOrHeld(db, user))), reason });
    if (db.prepare('SELECT 1 FROM hold WHERE call = ?').get(call)) {
      return answer(false, 'this call id was already used, nothing more is held');
    }
    db.prepare('INSERT OR IGNORE INTO account VALUES (?, 0)').run(user);
    // One conditional update: the same statement works on a database server.
    const { changes } = db.prepare('UPDATE account SET committed = committed + ? WHERE user = ? AND committed + ? <= ?')
      .run(held, user, held, limit);
    if (!Number(changes)) return answer(false, 'the estimate does not fit in what is left of the cap');
    db.prepare('INSERT INTO hold VALUES (?, ?, ?, 0)').run(call, user, held);
    return answer(true, 'the estimate is now held');
  });
}

export function settle(db, call, actual) {
  const billed = amount(actual);
  name(call);
  return write(db, () => {
    const row = db.prepare('SELECT user, amount, settled FROM hold WHERE call = ?').get(call);
    if (!row) return { settled: false, reason: 'no hold exists for this call id' };
    if (row.settled) return { settled: false, reason: 'this call was already settled, the first amount stays' };
    db.prepare('UPDATE account SET committed = committed - ? + ? WHERE user = ?').run(row.amount, billed, row.user);
    db.prepare('UPDATE hold SET amount = ?, settled = 1 WHERE call = ?').run(billed, call);
    if (billed > row.amount) return { settled: true, reason: 'the billed amount is above the amount that was held' };
    return { settled: true, reason: 'the hold was replaced by the billed amount' };
  });
}

export function spentOrHeld(db, user) {
  return String(db.prepare('SELECT committed FROM account WHERE user = ?').get(user)?.committed ?? 0n);
}

function write(db, work) {
  db.exec('BEGIN IMMEDIATE'); // one writer at a time, from the first read on
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

function amount(value, least = 0n) {
  const whole = typeof value === 'bigint' || Number.isSafeInteger(value)
    || (typeof value === 'string' && /^[0-9]{1,16}$/.test(value));
  if (!whole || BigInt(value) < least || BigInt(value) > MAX_AMOUNT) {
    throw new RangeError(`expected a whole number from ${least} to ${MAX_AMOUNT}, got ${String(value).slice(0, 40)}`);
  }
  return BigInt(value);
}

function name(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 200) {
    throw new RangeError('user and call ids are strings of 1 to 200 characters');
  }
}
