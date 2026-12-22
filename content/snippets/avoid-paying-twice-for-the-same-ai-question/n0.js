/**
 * Serve an answer already paid for when the same request comes back.
 *
 * Level N0, exact match. The key is a hash of the scope and of the WHOLE
 * request: model, instructions, conversation, settings. Change one character
 * and it is another question, paid for again. Uses `node:sqlite`, built into
 * Node (no flag needed from 22.13, still marked experimental in 22).
 *
 * What the code guarantees:
 * - `scope` is mandatory and part of the key: an answer stored for one scope is
 *   never served to another;
 * - `call` receives a copy of what was hashed: build the model call from it, and
 *   it answers the question that the key describes;
 * - a value JSON could lose (Blob, ArrayBuffer, Map, Set, promise, function, NaN,
 *   any class instance without toJSON) throws before any call: pass a plain
 *   object, a file's text or its hash. A Date is written as text, a Buffer as its
 *   bytes, and an undefined field counts as absent;
 * - identical requests started together in this process make one call; two
 *   processes can still pay once each;
 * - an empty answer is not stored, and an exception stores nothing;
 * - if the store fails once open, the model is called and its answer is returned.
 *   A file that cannot be opened throws in the constructor.
 *
 * The caller's part:
 * - `scope` comes from your server session (tenant, user), never from the
 *   request body. Use one shared scope only for answers anyone may read;
 * - whatever changes the answer goes in the request: today's date, the
 *   documents found, the stock level. The code cannot see what you leave out;
 * - `call` throws on a refusal or an answer cut short, or they get stored;
 * - `ttlSeconds` is how long you accept a stale answer. There is no default;
 * - for a "try again" button, call the model directly;
 * - answers are stored in clear. `forget(scope)` erases them and rewrites the
 *   file, not your backups; it throws if the file is busy: call it again. An
 *   answer still being written then is stored afterwards. An expired answer is
 *   overwritten at the next store, and traces can remain until `forget`.
 */
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export class AnswerCache {
  constructor(path, ttlSeconds, clock = () => Date.now() / 1000) {
    if (!(ttlSeconds > 0)) throw new RangeError('ttlSeconds must be above zero');
    Object.assign(this, { ttl: ttlSeconds, clock, pending: new Map(), db: new DatabaseSync(path) });
    this.db.exec('PRAGMA busy_timeout = 5000');
    this.db.exec('PRAGMA secure_delete = ON'); // expired answers are overwritten, not just unlinked
    this.db.exec('CREATE TABLE IF NOT EXISTS answer (key TEXT PRIMARY KEY, scope TEXT NOT NULL,'
      + ' answer TEXT NOT NULL, stored_at REAL NOT NULL)');
    this.db.exec('CREATE INDEX IF NOT EXISTS answer_age ON answer (stored_at)');
  }

  async ask(scope, request, call) {
    if (typeof scope !== 'string' || !scope.trim()) {
      throw new TypeError('scope is required: say who may read this answer');
    }
    // Sorted keys: the same request built in another order is the same request.
    const text = JSON.stringify([scope, request], faithful);
    const key = createHash('sha256').update(text).digest('hex');
    if (this.pending.has(key)) {
      return result(await this.pending.get(key), false, 'an identical request was already under way');
    }
    const work = (async () => this.#stored(key) ?? this.#paid(key, scope, await call(JSON.parse(text)[1])))();
    const shared = work.then(({ answer }) => answer);
    shared.catch(() => {}); // those who waited get the same error; nobody waiting is fine
    this.pending.set(key, shared);
    try {
      return await work;
    } finally {
      this.pending.delete(key);
    }
  }

  forget(scope) {
    const erased = this.db.prepare('DELETE FROM answer WHERE scope = ?').run(scope).changes;
    this.db.exec('VACUUM'); // rewrites the file: a delete alone can leave text behind
    return Number(erased);
  }

  #stored(key) {
    let row;
    try {
      row = this.db.prepare('SELECT answer, stored_at FROM answer WHERE key = ?').get(key);
    } catch {
      return null; // a broken store costs a call, not an outage
    }
    const age = row ? this.clock() - row.stored_at : -1;
    if (age < 0 || age >= this.ttl) return null;
    return result(row.answer, false, 'the same request was answered before', Math.floor(age));
  }

  #paid(key, scope, answer) {
    if (typeof answer !== 'string' || !answer.trim()) {
      return result(answer, true, 'new call, not stored: the answer is empty or not text');
    }
    const now = this.clock();
    try {
      this.db.prepare('DELETE FROM answer WHERE stored_at <= ?').run(now - this.ttl);
      this.db.prepare('INSERT OR REPLACE INTO answer VALUES (?, ?, ?, ?)').run(key, scope, answer, now);
    } catch {
      return result(answer, true, 'new call, not stored: the store raised an error');
    }
    return result(answer, true, 'new call, answer stored');
  }
}

function result(answer, paid, source, ageSeconds = 0) {
  return { answer, paid, source, age_seconds: ageSeconds };
}

/** Sorts the keys, and refuses a value that JSON would drop or empty without a word. */
function faithful(name, value) {
  const isObject = value !== null && typeof value === 'object' && !Array.isArray(value);
  const parent = isObject ? Object.getPrototypeOf(value) : null;
  const lost = value === undefined ? Array.isArray(this) || this[name] !== undefined : value === null && this[name] !== null;
  const unwritable = ['function', 'symbol'].includes(typeof value) || (typeof value === 'number' && !Number.isFinite(value));
  if (lost || unwritable || (parent && Object.getPrototypeOf(parent))) {
    throw new TypeError(`"${name}" cannot be written as JSON: pass text, finite numbers, lists or plain objects`);
  }
  return isObject ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]])) : value;
}
