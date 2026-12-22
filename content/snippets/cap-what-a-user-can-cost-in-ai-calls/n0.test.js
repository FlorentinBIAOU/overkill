import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { Worker } from 'node:worker_threads';

import { MAX_AMOUNT, openLedger, reserve, settle, spentOrHeld, worstCase } from './n0.js';

const HELD = 'the estimate is now held';
const NO_ROOM = 'the estimate does not fit in what is left of the cap';
const USED = 'this call id was already used, nothing more is held';
const REPLACED = 'the hold was replaced by the billed amount';
const ABOVE = 'the billed amount is above the amount that was held';
const AGAIN = 'this call was already settled, the first amount stays';
const UNKNOWN = 'no hold exists for this call id';

const folder = mkdtempSync(join(tmpdir(), 'cap-'));
after(() => rmSync(folder, { recursive: true, force: true }));
const ledger = () => openLedger(':memory:');

/** Run one reservation in each of `count` threads released together. */
async function atOnce(path, count, estimate, callId = (i) => `c${i}`) {
  openLedger(path).close();
  const gate = new SharedArrayBuffer(4);
  const code = `
    const { parentPort, workerData: d } = require('node:worker_threads');
    import(d.module).then(({ openLedger, reserve }) => {
      const db = openLedger(d.path);
      const gate = new Int32Array(d.gate);
      parentPort.postMessage('ready');
      Atomics.wait(gate, 0, 0);
      parentPort.postMessage(reserve(db, 'u', d.call, d.estimate, 100));
      db.close();
    });`;
  const workers = Array.from({ length: count }, (_, i) => new Worker(code, {
    eval: true,
    workerData: { module: new URL('./n0.js', import.meta.url).href, path, gate, call: callId(i), estimate },
  }));
  const next = (worker) => new Promise((resolve, reject) => {
    worker.once('message', resolve);
    worker.once('error', reject);
  });
  await Promise.all(workers.map(next));
  const answers = workers.map(next);
  Atomics.store(new Int32Array(gate), 0, 1);
  Atomics.notify(new Int32Array(gate), 0);
  return Promise.all(answers);
}

/** Ten calls launched together under a cap of 100, each billed 40. */
async function burst(path, estimate) {
  const answers = await atOnce(path, 10, estimate);
  const db = openLedger(path);
  answers.forEach((answer, i) => answer.allowed && settle(db, `c${i}`, 40));
  return [answers.filter((a) => a.allowed).length, spentOrHeld(db, 'u')];
}

test('point de rupture : une réservation trop basse laisse dépasser', async () => {
  assert.deepEqual(await burst(join(folder, 'bas.db'), 10), [10, '400']);
});

test('point de rupture : témoin, au pire cas deux passent', async () => {
  assert.deepEqual(await burst(join(folder, 'haut.db'), 40), [2, '80']);
});

test('appels simultanés : le plafond n’est pas dépassé', async () => {
  const path = join(folder, 'cap.db');
  const answers = await atOnce(path, 20, 10);
  assert.equal(answers.filter((a) => a.allowed).length, 10);
  assert.deepEqual(new Set(answers.map((a) => a.reason)), new Set([HELD, NO_ROOM]));
  assert.equal(spentOrHeld(openLedger(path), 'u'), '100');
});

test('scénario : lire puis écrire laisse passer tous les appels', async () => {
  let spent = 0;
  let passed = 0;
  const naive = async () => {
    if (spent + 10 <= 100) {
      await new Promise((resolve) => setImmediate(resolve)); // the model call
      spent += 10;
      passed += 1;
    }
  };
  await Promise.all(Array.from({ length: 20 }, naive));
  assert.equal(passed, 20);
});

test('le même appel rejoué en parallèle n’est réservé qu’une fois', async () => {
  const path = join(folder, 'replay.db');
  const answers = await atOnce(path, 10, 10, () => 'c');
  assert.equal(answers.filter((a) => a.allowed).length, 1);
  assert.deepEqual(new Set(answers.map((a) => a.reason)), new Set([HELD, USED]));
  assert.equal(spentOrHeld(openLedger(path), 'u'), '10');
});

test('réserver puis régler au montant facturé', () => {
  const db = ledger();
  assert.deepEqual(reserve(db, 'u', 'c', '795', '2000000'), { allowed: true, remaining: '1999205', reason: HELD });
  assert.deepEqual(settle(db, 'c', 312), { settled: true, reason: REPLACED });
  assert.equal(spentOrHeld(db, 'u'), '312');
  assert.deepEqual(settle(db, 'c', 999), { settled: false, reason: AGAIN });
  assert.equal(spentOrHeld(db, 'u'), '312');
  assert.deepEqual(reserve(db, 'u', 'c', 795, 2000000n), { allowed: false, remaining: '1999688', reason: USED });
  assert.deepEqual(settle(db, 'nope', 1), { settled: false, reason: UNKNOWN });
});

test('une facture au-dessus de la réservation est enregistrée et dite', () => {
  const db = ledger();
  reserve(db, 'u', 'c', 10, 100);
  assert.deepEqual(settle(db, 'c', 130), { settled: true, reason: ABOVE });
  assert.deepEqual(reserve(db, 'u', 'd', 1, 100), { allowed: false, remaining: '-30', reason: NO_ROOM });
});

test('une réservation jamais réglée reste retenue, et zéro la libère', () => {
  const db = ledger();
  reserve(db, 'u', 'c', 100, 100);
  assert.equal(reserve(db, 'u', 'd', 1, 100).allowed, false);
  settle(db, 'c', 0);
  assert.equal(reserve(db, 'u', 'e', 100, 100).allowed, true);
});

test('la période dans la clé ouvre un budget neuf', () => {
  const db = ledger();
  assert.equal(reserve(db, 'u42:2026-12', 'a', 100, 100).allowed, true);
  assert.equal(reserve(db, 'u42:2027-01', 'b', 100, 100).allowed, true);
});

test('le pire cas arrondit une fois, après la somme', () => {
  assert.equal(worstCase(1200, 1024, '150000', '600000'), '795');
  assert.equal(worstCase(1, 1, '400000', '400000'), '1');
  assert.equal(worstCase(0, 0, '400000', '400000'), '0');
});

test('production : un montant qui n’est pas un entier est refusé', () => {
  const db = ledger();
  const arabicDigits = String.fromCharCode(0x661, 0x662);
  for (const bad of [0.0123, 10.5, 2 ** 53, '12,500', '1.5', '-1', -1, '', null, true, arabicDigits, ' 12', MAX_AMOUNT + 1n, '9'.repeat(5000)]) {
    assert.throws(() => reserve(db, 'u', 'c', bad, 100), RangeError, String(bad).slice(0, 20));
    assert.throws(() => settle(db, 'c', bad), RangeError);
  }
  assert.equal(spentOrHeld(db, 'u'), '0');
});

test('production : valeurs aux limites', () => {
  const db = ledger();
  assert.equal(reserve(db, 'u', 'a', 101, 100).allowed, false);
  assert.deepEqual(reserve(db, 'u', 'b', 100, 100), { allowed: true, remaining: '0', reason: HELD });
  assert.equal(reserve(db, 'u', 'c', 1, 100).allowed, false);
  assert.equal(reserve(db, 'v', 'd', 1, 0).allowed, false);
  assert.equal(reserve(db, 'w', 'e', MAX_AMOUNT, MAX_AMOUNT).allowed, true);
  assert.equal(spentOrHeld(db, 'w'), '1000000000000000');
  assert.throws(() => reserve(db, 'u', 'f', 0, 100), RangeError);
});

test('production : entrée vide et identifiants trop longs', () => {
  const db = ledger();
  for (const [user, call] of [['', 'c'], ['u', ''], ['u'.repeat(201), 'c'], [null, 'c']]) {
    assert.throws(() => reserve(db, user, call, 1, 100), RangeError);
  }
  assert.equal(spentOrHeld(db, 'personne'), '0');
});

test('production : deux écritures d’un identifiant font deux budgets', () => {
  const db = ledger();
  const users = ['zoé', 'zoé'.normalize('NFD'), 'zoé' + String.fromCharCode(0x200b), 'Zoé', '🙂'];
  users.forEach((user, i) => {
    assert.equal(reserve(db, user, `c${i}`, 100, 100).allowed, true);
  });
});

test('production : un identifiant hostile reste une donnée', () => {
  const db = ledger();
  const hostile = "u'; DROP TABLE account; --";
  assert.equal(reserve(db, hostile, hostile, 10, 100).allowed, true);
  assert.equal(spentOrHeld(db, hostile), '10');
});

test('production : base verrouillée, l’appel lève et rien n’est réservé', () => {
  const path = join(folder, 'locked.db');
  const db = openLedger(path);
  const other = openLedger(path);
  db.exec('PRAGMA busy_timeout = 50');
  other.exec('BEGIN IMMEDIATE');
  assert.throws(() => reserve(db, 'u', 'c', 10, 100), /locked/);
  other.exec('ROLLBACK');
  assert.equal(spentOrHeld(db, 'u'), '0');
});

test('production : grand volume', () => {
  const db = ledger();
  const start = performance.now();
  for (let i = 0; i < 20000; i += 1) reserve(db, 'u', `c${i}`, 1, 10000);
  assert.equal(spentOrHeld(db, 'u'), '10000');
  assert.ok(performance.now() - start < 30000);
});
