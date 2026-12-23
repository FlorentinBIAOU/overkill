/**
 *
 * Match bank operations with ledger entries, and report what cannot be decided.
 *
 * Rung N0. Amounts are read from text into integer cents, never into a floating
 * point number. Money in is positive on BOTH sides: turn the debit and credit
 * columns of the ledger into that sign before calling.
 *
 * Rows are dicts of strings: `id`, `date` (YYYY-MM-DD), `amount` ("1234.56",
 * "-1 234,56", "1.234,56"), and optionally `label` (statement), `ref` (ledger)
 * and `currency` (both sides or neither). A row that cannot be read is listed in
 * `rejected` (side and row number) and the others go on.
 *
 * Each operation gets one status:
 *   matched_by_reference  its label quotes the `ref` of the one entry that fits;
 *   matched_by_amount     one entry has this amount within the window and no other
 *                         operation can take it. Nothing says it is the same deal;
 *   proposed              one group of 2 to 4 entries adds up: confirm it;
 *   ambiguous             several answers fit: they are listed (20 at most);
 *   review                the label quotes a reference that does not fit;
 *   unmatched             looked for, not found;
 *   not_searched          more than 30 entries to combine, or 2,000,000 groups
 *                         already tried: NOT looked for.
 *
 * What this does not do:
 *   - an amount and a date do not say who paid: an entry missing from the ledger
 *     lets another one of the same amount take its place;
 *   - groups are not tried when a single entry already has the amount;
 *   - several operations paying one entry (instalments) are not searched;
 *   - bank fees or an exchange difference leave the pair apart: exact cents only;
 *   - a quoted `ref` reserves its entry: no other operation takes it;
 *   - a ledger whose signs are reversed matches nothing, and is not diagnosed;
 *   - a `ref` under four letters or digits is ignored, and so is one the label
 *     writes differently (F20260142 for F-2026-0142);
 *   - a cheque cashed later than the window is reported, not matched.
 */

// "12,500" is refused: two decimals at most. A dot or comma between thousands is
// read only when the other one follows as the decimal mark.
const AMOUNT = /^([+−-]?)([0-9]{1,3}(?:\.[0-9]{3})+(?=,)|[0-9]{1,3}(?:,[0-9]{3})+(?=\.)|[0-9]{1,3}(?:[ '][0-9]{3})+|[0-9]+)(?:[.,]([0-9]{1,2}))?$/;

export function cents(text) {
  const found = typeof text === 'string' && AMOUNT.exec(text.replace(/[\xa0\u{2009}\u{202f}\t\r\n]/gu, ' ').replace(/^ +| +$/g, ''));
  if (!found) return null;
  const [, sign, grouped, part = ''] = found;
  const units = grouped.replace(/[^0-9]/g, '');
  const value = Number(units) * 100 + Number(part.padEnd(2, '0'));
  return units.length > 12 ? null : sign && sign !== '+' && value ? -value : value;
}

const words = (text) => (typeof text === 'string' ? text.toUpperCase().match(/[0-9A-Z]+/g) ?? [] : []);
const push = (map, key, value) => (map.get(key) ?? map.set(key, []).get(key)).push(value);

function read(rows, side, rejected) {
  const kept = new Map();
  rows.forEach((raw, index) => {
    const { id, date, amount: text, label, ref, currency } = raw ?? {};
    const time = /^20[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
    const day = !Number.isNaN(time) && new Date(time).toISOString().startsWith(date) ? time / 86_400_000 : null;
    const amount = cents(text);
    if (typeof id !== 'string' || !id || kept.has(id) || day === null || amount === null) {
      rejected.push({ side, row: index });
    } else kept.set(id, { id, day, amount, label, ref, currency: String(currency || '').trim().toUpperCase() });
  });
  return [...kept.values()];
}

const groups = (pool, k) => (k ? pool.flatMap((e, i) => groups(pool.slice(i + 1), k - 1).map((rest) => [e, ...rest])) : [[]]);

/** Pair `statement` operations with `ledger` entries; see the header. */
export function reconcile(statement, ledger, { windowDays = 5 } = {}) {
  const rejected = [];
  const operations = read(statement, 'statement', rejected);
  const entries = read(ledger, 'ledger', rejected);
  const refs = new Map();
  const byDay = new Map();
  for (const e of entries) {
    if (words(e.ref).join('').length >= 4) push(refs, words(e.ref).join(' '), e.id);
    push(byDay, e.day, e);
  }
  const sizes = new Set([...refs.keys()].map((r) => r.split(' ').length));
  for (const op of operations) {
    const w = words(op.label);
    op.cited = [...sizes].flatMap((n) => w.flatMap((_, at) => refs.get(w.slice(at, at + n).join(' ')) ?? []));
  }
  // A quoted entry is left to the operations that quote it.
  const quoted = new Set(operations.flatMap((op) => op.cited));
  let budget = 2_000_000;
  const tried = operations.map((op) => {
    const near = Array.from({ length: 2 * windowDays + 1 }, (_, i) => byDay.get(op.day - windowDays + i) ?? []).flat();
    const usable = near.filter((e) => e.currency === op.currency && (op.cited.includes(e.id) || !quoted.has(e.id)));
    const quotesAll = (ids) => op.cited.every((id) => ids.includes(id));
    const same = usable.filter((e) => e.amount === op.amount).map((e) => e.id).sort();
    const found = same.filter((id) => !op.cited.length || (op.cited.includes(id) && quotesAll(same))).map((id) => [id]);
    if (found.length) return [op, found, true];
    const pool = usable.filter((e) => e.amount * op.amount > 0 && Math.abs(e.amount) < Math.abs(op.amount));
    const [n, two] = [pool.length, (pool.length * (pool.length - 1)) / 2];
    const tries = Math.round(two + (two * (n - 2)) / 3 + (two * (n - 2) * (n - 3)) / 12); // groups of 2, 3 and 4
    if (n > 30 || tries > budget) return [op, found, false];
    budget -= tries;
    for (const group of [2, 3, 4].flatMap((k) => groups(pool, k))) {
      const ids = group.map((e) => e.id);
      if (group.reduce((sum, e) => sum + e.amount, 0) === op.amount && quotesAll(ids)) found.push(ids);
    }
    return [op, found, true];
  });
  const claims = new Map();
  for (const [, found] of tried) for (const id of new Set(found.flat())) claims.set(id, (claims.get(id) ?? 0) + 1);
  const taken = new Set();
  const done = tried.map(([op, found, searched]) => {
    const alone = found.length === 1 && found[0].every((id) => claims.get(id) === 1);
    let status = !searched ? 'not_searched' : op.cited.length ? 'review' : 'unmatched';
    if (found.length) status = alone ? 'proposed' : 'ambiguous';
    if (alone && found[0].length === 1) {
      status = op.cited.length ? 'matched_by_reference' : 'matched_by_amount';
      taken.add(found[0][0]);
    }
    return { id: op.id, status, entries: found.slice(0, 20) };
  });

  return { operations: done, open_entries: entries.filter((e) => !taken.has(e.id)).map((e) => e.id), rejected };
}
