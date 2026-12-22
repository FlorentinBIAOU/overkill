import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { AnswerCache } from './n0.js';

const STORED = 'new call, answer stored';
const AGAIN = 'the same request was answered before';

/** Un modèle double : il compte ses appels et garde ce qu'il a reçu. */
function model(...answers) {
  const seen = [];
  const call = async (request) => {
    seen.push(request);
    const answer = answers.length ? answers.shift() : `réponse ${seen.length}`;
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return Object.assign(call, { seen });
}

const askFor = (question, extra = {}) => ({ model: 'm', temperature: 0, messages: [{ role: 'user', content: question }], ...extra });

function cache(ttl = 3600, path = ':memory:') {
  const clock = { now: 0 };
  return [new AnswerCache(path, ttl, () => clock.now), clock];
}

function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'cache-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('point de rupture : une réponse périmée est resservie', async () => {
  const [c, clock] = cache(2 * 86400);
  const m = model("Oui, jusqu'à 19 h.", 'Non, nous sommes fermés.');
  const question = askFor("Êtes-vous ouverts aujourd'hui ?");
  await c.ask('u1', question, m);
  clock.now = 86400;
  assert.deepEqual(await c.ask('u1', question, m), { answer: "Oui, jusqu'à 19 h.", paid: false, source: AGAIN, age_seconds: 86400 });
});

test('point de rupture : témoin, la date dans la demande', async () => {
  const [c, clock] = cache(2 * 86400);
  const m = model("Oui, jusqu'à 19 h.", 'Non, nous sommes fermés.');
  await c.ask('u1', askFor("Êtes-vous ouverts aujourd'hui ?", { date: 'samedi' }), m);
  clock.now = 86400;
  const got = await c.ask('u1', askFor("Êtes-vous ouverts aujourd'hui ?", { date: 'dimanche' }), m);
  assert.deepEqual([got.answer, got.paid], ['Non, nous sommes fermés.', true]);
});

test('point de rupture : une reformulation est payée de nouveau', async () => {
  const [c] = cache();
  const m = model();
  for (const question of ['Quels sont vos horaires ?', 'Vous ouvrez à quelle heure ?', 'Quels sont vos horaires?',
    'quels sont vos horaires ?', 'Quels sont vos horaires ? ', 'Quels sont vos horaires\xa0?']) {
    assert.equal((await c.ask('u1', askFor(question), m)).paid, true);
  }
  assert.equal(m.seen.length, 6);
});

test('entrée banale : la même demande n’est payée qu’une fois', async () => {
  const [c] = cache();
  const m = model();
  assert.deepEqual(await c.ask('u1', askFor('Quels sont vos horaires ?'), m), { answer: 'réponse 1', paid: true, source: STORED, age_seconds: 0 });
  assert.deepEqual(await c.ask('u1', askFor('Quels sont vos horaires ?'), m), { answer: 'réponse 1', paid: false, source: AGAIN, age_seconds: 0 });
  assert.equal(m.seen.length, 1);
});

test('l’ordre des champs ne change pas la demande', async () => {
  const [c] = cache();
  const m = model();
  await c.ask('u1', { model: 'm', options: { a: 1, b: 2 } }, m);
  assert.equal((await c.ask('u1', { options: { b: 2, a: 1 }, model: 'm' }, m)).paid, false);
});

test('tout réglage modifié fait une autre question', async () => {
  const [c] = cache();
  const m = model();
  const base = askFor('Bonjour');
  for (const request of [base, { ...base, model: 'autre' }, { ...base, temperature: 0.7 }, { ...base, system: 'Sois bref.' },
    { ...base, messages: [{ role: 'user', content: 'Salut' }, ...base.messages] }]) {
    assert.equal((await c.ask('u1', request, m)).paid, true);
  }
});

test('deux utilisateurs ne partagent jamais une réponse', async () => {
  const [c] = cache();
  const m = model('Le solde de Awa.', 'Le solde de Paul.');
  const question = askFor('Quel est mon solde ?');
  assert.equal((await c.ask('awa', question, m)).answer, 'Le solde de Awa.');
  assert.equal((await c.ask('paul', question, m)).answer, 'Le solde de Paul.');
  assert.equal((await c.ask('awa', question, m)).answer, 'Le solde de Awa.');
});

test('une portée collée à la demande ne fabrique pas la clé d’une autre', async () => {
  const [c] = cache();
  const m = model();
  await c.ask('a', 'b', m);
  for (const [scope, request] of [['a","b', ''], ['a ', 'b'], ['ab', ''], ['A', 'b']]) {
    assert.equal((await c.ask(scope, request, m)).paid, true);
  }
});

test('une portée absente est refusée avant tout appel', async () => {
  const [c] = cache();
  const m = model();
  for (const scope of [undefined, null, '', '   ', 42]) {
    await assert.rejects(c.ask(scope, askFor('Bonjour'), m), TypeError);
  }
  assert.equal(m.seen.length, 0);
});

test('l’appel reçoit une copie de ce qui a servi à la clé', async () => {
  const [c] = cache();
  const request = askFor('Bonjour');
  const got = await c.ask('u1', request, async (received) => {
    request.messages[0].content = 'modifié pendant l’appel';
    return received.messages[0].content;
  });
  assert.equal(got.answer, 'Bonjour');
});

test('des demandes identiques lancées ensemble font un seul appel', async () => {
  const [c] = cache();
  const m = model();
  const got = await Promise.all(Array.from({ length: 20 }, () => c.ask('u1', askFor('Bonjour'), m)));
  assert.equal(m.seen.length, 1);
  assert.deepEqual(got.map((r) => r.answer), Array(20).fill('réponse 1'));
  assert.equal(got.filter((r) => r.paid).length, 1);
  assert.deepEqual([...new Set(got.filter((r) => !r.paid).map((r) => r.source))], ['an identical request was already under way']);
  assert.equal(c.pending.size, 0);
});

test('ceux qui attendaient reçoivent la même erreur', async () => {
  const [c] = cache();
  const m = model(new Error('fournisseur en panne'));
  const got = await Promise.allSettled([1, 2, 3].map(() => c.ask('u1', askFor('Bonjour'), m)));
  assert.deepEqual(got.map((r) => r.reason?.message), Array(3).fill('fournisseur en panne'));
  assert.equal(m.seen.length, 1);
});

test('deux caches sur le même fichier paient chacun un appel simultané', async (t) => {
  const path = join(folder(t), 'c.db');
  const [one] = cache(3600, path);
  const [two] = cache(3600, path);
  const got = await Promise.all([one, two].map((c) => c.ask('u1', askFor('Bonjour'), model())));
  assert.deepEqual(got.map((r) => r.paid), [true, true]);
  assert.equal((await two.ask('u1', askFor('Bonjour'), model())).paid, false);
});

test('une exception ne range rien', async () => {
  const [c] = cache();
  const m = model(new Error('fournisseur en panne'), 'enfin');
  await assert.rejects(c.ask('u1', askFor('Bonjour'), m), /en panne/);
  assert.equal(c.pending.size, 0);
  assert.equal((await c.ask('u1', askFor('Bonjour'), m)).answer, 'enfin');
});

test('une réponse vide n’est pas rangée', async () => {
  for (const empty of ['', '  ', null, { text: 'x' }]) {
    const [c] = cache();
    const m = model(empty, 'pleine');
    assert.deepEqual(await c.ask('u1', askFor('Bonjour'), m), { answer: empty, paid: true, source: 'new call, not stored: the answer is empty or not text', age_seconds: 0 });
    assert.equal((await c.ask('u1', askFor('Bonjour'), m)).answer, 'pleine');
  }
});

test('une réponse coupée que call laisse passer est rangée', async () => {
  const [c] = cache();
  const m = model("Pour annuler, il faut d'ab");
  await c.ask('u1', askFor('Bonjour'), m);
  assert.equal((await c.ask('u1', askFor('Bonjour'), m)).answer, "Pour annuler, il faut d'ab");
});

test('si le stockage tombe, la réponse est rendue', async () => {
  const [c] = cache();
  c.db.exec('DROP TABLE answer');
  const m = model();
  for (const expected of ['réponse 1', 'réponse 2']) {
    assert.deepEqual(await c.ask('u1', askFor('Bonjour'), m), { answer: expected, paid: true, source: 'new call, not stored: the store raised an error', age_seconds: 0 });
  }
});

test('forget efface une portée et elle seule', async () => {
  const [c] = cache();
  const m = model();
  await c.ask('u1', askFor('a'), m);
  await c.ask('u1', askFor('b'), m);
  await c.ask('u2', askFor('a'), m);
  assert.equal(c.forget('u1'), 2);
  assert.equal((await c.ask('u1', askFor('a'), m)).paid, true);
  assert.equal((await c.ask('u2', askFor('a'), m)).paid, false);
});

test('les réponses sont en clair et survivent au redémarrage', async (t) => {
  const path = join(folder(t), 'c.db');
  await cache(3600, path)[0].ask('u1', askFor('Bonjour'), model('une réponse lisible'));
  assert.ok(readFileSync(path).includes('une réponse lisible'));
  assert.equal((await cache(3600, path)[0].ask('u1', askFor('Bonjour'), model())).paid, false);
});

test('ce que JSON perdrait lève avant tout appel', async () => {
  const [c] = cache();
  const m = model();
  const bytes = new TextEncoder().encode('contrat A');
  for (const lost of [new Blob(['chat']), bytes, bytes.buffer, new Map([['client', 'Awa']]), new Set(['A']), Promise.resolve('A'),
    NaN, Infinity, () => 'A', Symbol('A'), new Date(NaN), [undefined], new FormData(), new (class Message { role = 'user'; })()]) {
    await assert.rejects(c.ask('u1', askFor('Résume', { piece: lost }), m), /cannot be written as JSON/);
  }
  await assert.rejects(c.ask('u1', undefined, m), /cannot be written as JSON/);
  await assert.rejects(c.ask('u1', { n: 1n }, m), TypeError);
  assert.equal(m.seen.length, 0);
});

test('entrée banale : dates, octets de Buffer et champs absents gardent leur clé', async () => {
  const [c] = cache();
  const m = model();
  const day = (n) => ({ date: new Date(Date.UTC(2026, 0, n)) });
  const file = (text) => ({ file: Buffer.from(text) });
  for (const request of [day(1), day(2), file('A'), file('B'), { t: null }, Object.assign(Object.create(null), { a: 1 })]) {
    assert.equal((await c.ask('u1', request, m)).paid, true);
    assert.equal((await c.ask('u1', request, m)).paid, false);
  }
  assert.equal(m.seen[0].date, '2026-01-01T00:00:00.000Z');
  assert.equal((await c.ask('u1', { a: 1, seed: undefined }, m)).paid, false);
});

test('forget ne laisse aucun texte dans le fichier', async (t) => {
  const path = join(folder(t), 'c.db');
  const [c] = cache(3600, path);
  // Des tailles variées : un simple DELETE, même avec secure_delete, en laissait parfois une trace.
  for (let i = 0; i < 300; i += 1) {
    const who = i % 3 ? 'awa' : 'paul';
    await c.ask(who, `q${i}`, async () => `SECRET-DE-${who} `.repeat(1 + ((i * 7919) % 900)));
  }
  assert.ok(readFileSync(path).includes('SECRET-DE-awa'));
  assert.equal(c.forget('awa'), 200);
  assert.ok(!readFileSync(path).includes('SECRET-DE-awa'));
  assert.ok(readFileSync(path).includes('SECRET-DE-paul'));
});

test('forget lève si le fichier est occupé, et réussit au rappel', async (t) => {
  const path = join(folder(t), 'c.db');
  const [c] = cache(3600, path);
  const [other] = cache(3600, path);
  await c.ask('u1', 'a', model());
  c.db.exec('PRAGMA busy_timeout = 0');
  other.db.exec('BEGIN IMMEDIATE');
  assert.throws(() => c.forget('u1'), /locked/);
  other.db.exec('ROLLBACK');
  assert.equal(c.forget('u1'), 1);
});

test('une réponse périmée est écrasée au rangement suivant', async (t) => {
  const path = join(folder(t), 'c.db');
  const [c, clock] = cache(100, path);
  await c.ask('u1', 'a', model('SECRET-PERIME'));
  clock.now = 100;
  await c.ask('u1', 'b', model('autre'));
  assert.ok(!readFileSync(path).includes('SECRET-PERIME'));
});

test('un fichier impossible à ouvrir lève à la construction', (t) => {
  assert.throws(() => new AnswerCache(join(folder(t), 'absent', 'c.db'), 3600), /unable to open/);
});

test('production : valeurs aux limites du délai', async () => {
  const [c, clock] = cache(100);
  const m = model();
  const paid = async (now) => {
    clock.now = now;
    return (await c.ask('u1', askFor('a'), m)).paid;
  };
  assert.deepEqual([await paid(0), await paid(99), await paid(-1), await paid(99)], [true, false, true, true]);
  for (const bad of [0, -1, NaN, undefined]) assert.throws(() => new AnswerCache(':memory:', bad), RangeError);
});

test('production : les réponses périmées quittent le fichier', async () => {
  const [c, clock] = cache(100);
  await c.ask('u1', askFor('a'), model());
  clock.now = 100;
  await c.ask('u1', askFor('b'), model());
  assert.equal(c.db.prepare('SELECT COUNT(*) AS n FROM answer').get().n, 1);
});

test('production : entrée vide', async () => {
  const [c] = cache();
  const m = model();
  for (const request of ['', {}, [], null]) {
    assert.equal((await c.ask('u1', request, m)).paid, true);
    assert.equal((await c.ask('u1', request, m)).paid, false);
  }
});

test('production : encodages inattendus', async () => {
  const [c] = cache();
  const m = model();
  for (const q of ['Zoé', 'Zoé'.normalize('NFD'), `Zoé${String.fromCharCode(0x200b)}`, `${String.fromCharCode(0xfeff)}Zoé`, '🙂',
    String.fromCharCode(0xd800), String.fromCharCode(0xd801)]) {
    assert.equal((await c.ask('u1', askFor(q), m)).paid, true);
    assert.equal((await c.ask('u1', askFor(q), m)).paid, false);
  }
});

test('production : une entrée hostile reste une donnée', async () => {
  const [c] = cache();
  const hostile = "u'; DROP TABLE answer; --";
  await c.ask(hostile, askFor(hostile), model(hostile));
  assert.equal((await c.ask(hostile, askFor(hostile), model())).answer, hostile);
});

test('production : grand volume', async () => {
  const [c] = cache();
  const start = performance.now();
  for (let i = 0; i < 5000; i += 1) await c.ask('u1', askFor(`question ${i}`), async () => 'ok');
  const big = askFor('mot '.repeat(500_000));
  assert.equal((await c.ask('u1', big, async () => 'ok')).paid, true);
  assert.equal((await c.ask('u1', big, async () => 'ok')).paid, false);
  assert.ok(performance.now() - start < 30_000);
});
