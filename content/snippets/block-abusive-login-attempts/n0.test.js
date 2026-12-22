import assert from 'node:assert/strict';
import test from 'node:test';
import { LoginGuard } from './n0.js';

const MARIE = 'marie@exemple.fr';
const ADDR = '203.0.113.4';
const PAIR = 'too many failures from this device or address on this account';
const SPRAY = 'too many different accounts failed from this address';
const ACCOUNT = 'too many failures on this account';

const run = (guard, attempts, { start = 0, every = 1 } = {}) =>
  attempts.map(([a, ip], i) => guard.attempt(a, ip, { now: start + i * every }).action);
const times = (n, make) => Array.from({ length: n }, (_, i) => make(i));
const botnet = (n) => times(n, (i) => `10.${Math.floor(i / 250)}.${i % 250}.1`);
const allowed = (actions) => actions.filter((action) => action === 'allow').length;
const five = ['allow', 'allow', 'allow', 'allow', 'allow'];

test('cas nominal : deux fautes puis le bon mot de passe', () => {
  const guard = new LoginGuard();
  assert.deepEqual(run(guard, times(3, () => [MARIE, ADDR])), ['allow', 'allow', 'allow']);
  guard.succeeded(MARIE, ADDR);
  assert.deepEqual(guard.attempt(MARIE, ADDR, { now: 10 }), { action: 'allow', reason: 'under every limit', retry_after: 0 });
  assert.deepEqual(run(guard, times(5, () => [MARIE, ADDR]), { start: 11 }), ['allow', 'allow', 'allow', 'allow', 'block']);
});

test('point de rupture : mille comptes depuis mille adresses passent tous', () => {
  const attempts = botnet(1000).map((ip, i) => [`p${i}@exemple.fr`, ip]);
  assert.equal(allowed(run(new LoginGuard(), attempts, { every: 0 })), 1000);
});

test('point de rupture : témoin, depuis une seule adresse vingt passent', () => {
  const attempts = times(1000, (i) => [`p${i}@exemple.fr`, ADDR]);
  assert.equal(allowed(run(new LoginGuard(), attempts, { every: 0 })), 20);
});

test('un essai réparti est identique à la faute d’un distrait', () => {
  const typo = new LoginGuard().attempt(MARIE, ADDR, { now: 0 });
  assert.deepEqual(new LoginGuard().attempt('autre@exemple.fr', '10.0.0.1', { now: 0 }), typo);
});

test('un compte depuis une adresse : cinq essais, puis le blocage expire', () => {
  const guard = new LoginGuard();
  assert.deepEqual(run(guard, times(7, () => [MARIE, ADDR]), { every: 0 }), [...five, 'block', 'block']);
  assert.deepEqual(guard.attempt(MARIE, ADDR, { now: 60 }), { action: 'block', reason: PAIR, retry_after: 840 });
  assert.equal(guard.attempt(MARIE, ADDR, { now: 899 }).action, 'block');
  assert.equal(guard.attempt(MARIE, ADDR, { now: 900 }).action, 'allow');
});

test('un tiers ne bloque pas le compte d’un autre', () => {
  const guard = new LoginGuard();
  run(guard, times(500, () => [MARIE, '192.0.2.66']), { every: 0 });
  assert.equal(guard.attempt(MARIE, ADDR, { now: 1 }).action, 'allow');
});

test('verdict : un verrou par compte laisse un tiers enfermer le titulaire', () => {
  const naive = (failures, account) => (failures.filter((name) => name === account).length >= 5 ? 'block' : 'allow');
  assert.equal(naive(times(5, () => MARIE), MARIE), 'block');
  const guard = new LoginGuard();
  run(guard, times(5, () => [MARIE, '192.0.2.66']), { every: 0 });
  assert.equal(guard.attempt(MARIE, ADDR, { now: 1 }).action, 'allow');
});

test('verdict : sans compteur par compte, un essai réparti passe entier', () => {
  const attempts = botnet(1000).map((ip) => [MARIE, ip]);
  assert.equal(allowed(run(new LoginGuard({ accountLimit: 1e9 }), attempts, { every: 0 })), 1000);
  assert.equal(allowed(run(new LoginGuard(), attempts, { every: 0 })), 10);
});

test('au-delà de dix, une vérification est demandée, jamais un blocage', () => {
  const guard = new LoginGuard();
  run(guard, botnet(500).map((ip) => [MARIE, ip]), { every: 0 });
  assert.deepEqual(guard.attempt(MARIE, ADDR, { now: 1 }), { action: 'challenge', reason: ACCOUNT, retry_after: 0 });
  assert.equal(guard.attempt(MARIE, ADDR, { now: 2, challengePassed: true }).action, 'allow');
  const passed = times(8, () => guard.attempt(MARIE, '192.0.2.9', { now: 3, challengePassed: true }).action);
  assert.deepEqual(passed, [...five, 'block', 'block', 'block']);
});

test('réparti sur une journée : dix essais par quart d’heure', () => {
  const guard = new LoginGuard();
  let total = 0;
  for (let q = 0; q < 96; q += 1) total += allowed(run(guard, botnet(50).map((ip) => [MARIE, ip]), { start: q * 900, every: 0 }));
  assert.equal(total, 960);
});

test('vingt comptes depuis une adresse', () => {
  const guard = new LoginGuard();
  run(guard, times(19, (i) => [`p${i}`, ADDR]), { every: 0 });
  assert.equal(guard.attempt('p19', ADDR, { now: 0 }).action, 'allow');
  assert.deepEqual(guard.attempt('p20', ADDR, { now: 0 }), { action: 'block', reason: SPRAY, retry_after: 900 });
});

test('un bureau qui réussit ne remplit pas le compteur de l’adresse', () => {
  const guard = new LoginGuard();
  for (let i = 0; i < 300; i += 1) {
    assert.deepEqual(run(guard, times(2, () => [`p${i}`, ADDR]), { start: i, every: 0 }), ['allow', 'allow']);
    guard.succeeded(`p${i}`, ADDR);
  }
});

test('un appareil connu passe malgré l’attaque et reste limité', () => {
  const guard = new LoginGuard();
  run(guard, botnet(50).map((ip) => [MARIE, ip]), { every: 0 });
  run(guard, times(30, (i) => [`p${i}`, ADDR]), { every: 0 });
  const actions = botnet(8).map((ip) => guard.attempt(MARIE, ip, { now: 1, device: 'd1' }).action);
  assert.deepEqual(actions, [...five, 'block', 'block', 'block']);
});

test('un voisin de la même adresse bloque la paire, sauf appareil connu', () => {
  const guard = new LoginGuard();
  run(guard, times(5, () => [MARIE, ADDR]), { every: 0 });
  assert.equal(guard.attempt(MARIE, ADDR, { now: 1 }).action, 'block');
  assert.equal(guard.attempt(MARIE, ADDR, { now: 1, device: 'd1' }).action, 'allow');
});

test('requêtes simultanées : cinq passent', async () => {
  const guard = new LoginGuard();
  const seen = await Promise.all(times(100, async () => guard.attempt(MARIE, ADDR).action));
  assert.equal(allowed(seen), 5);
});

test('les écritures d’un même compte partagent le compteur', () => {
  const guard = new LoginGuard();
  run(guard, times(5, () => [MARIE, ADDR]), { every: 0 });
  const hidden = String.fromCodePoint(0x200b);
  const mark = String.fromCodePoint(0xfeff);
  for (const variant of ['Marie@Exemple.fr ', ' MARIE@EXEMPLE.FR', `mar${hidden}ie@exemple.fr`, `${mark}marie@exemple.fr`]) {
    assert.equal(guard.attempt(variant, ADDR, { now: 1 }).action, 'block', variant);
  }
  assert.equal(guard.attempt('zoé'.normalize('NFD'), ADDR, { now: 1 }).action, 'allow');
});

test('les écritures d’une adresse', () => {
  const table = [
    ['2001:db8:1:2::1', '2001:0DB8:0001:0002:ffff::9', 'block'],
    ['2001:db8:1:2::1', '2001:db8:1:3::1', 'allow'],
    ['192.0.2.1', '::ffff:192.0.2.1', 'block'],
    ['::ffff:192.0.2.1', '::ffff:192.0.2.2', 'allow'],
    ['192.0.2.1', '192.0.2.1:5512', 'block'],
    ['2001:db8::1', '[2001:db8::2]:443', 'block'],
    ['fe80::1%eth0', 'fe80::2', 'block'],
  ];
  for (const [first, again, action] of table) {
    const guard = new LoginGuard();
    run(guard, times(5, () => [MARIE, first]), { every: 0 });
    assert.equal(guard.attempt(MARIE, again, { now: 1 }).action, action, again);
  }
});

test('adresse illisible : personne n’est bloqué', () => {
  for (const bad of ['', null, 'inconnu', '203.0.113.4, 10.0.0.1', '01.2.3.4', '1.2.3', '::g']) {
    const guard = new LoginGuard();
    const first = guard.attempt(MARIE, bad, { now: 0 });
    assert.deepEqual(first, { action: 'allow', reason: 'address not read, account count only', retry_after: 0 });
    assert.ok(!run(guard, times(20, () => [MARIE, bad]), { every: 0 }).includes('block'));
    assert.equal(allowed(run(guard, times(100, (i) => [`p${i}`, bad]))), 100);
  }
  const guard = new LoginGuard();
  for (let i = 0; i < 50; i += 1) {
    assert.equal(guard.attempt(MARIE, null, { now: i }).action, 'allow');
    guard.succeeded(MARIE, null);
  }
});

test('production : entrée vide', () => {
  for (const account of ['', '   ', null, 12]) {
    assert.deepEqual(new LoginGuard().attempt(account, ADDR, { now: 0 }), { action: 'block', reason: 'no account name', retry_after: 0 });
  }
  new LoginGuard().succeeded(null, null);
});

test('production : entrée hostile et très longue', () => {
  const guard = new LoginGuard();
  const start = performance.now();
  assert.equal(guard.attempt("' OR 1=1 -- 🙂".repeat(100000), '['.repeat(500000), { now: 0 }).action, 'allow');
  assert.equal(guard.attempt(MARIE, `${'1'.repeat(500000)}:`, { now: 0 }).action, 'allow');
  assert.ok(performance.now() - start < 10000);
});

test('production : grand volume, puis oubli', () => {
  const guard = new LoginGuard();
  const start = performance.now();
  for (let i = 0; i < 100000; i += 1) {
    guard.attempt(`p${i}`, `10.${Math.floor(i / 62500)}.${Math.floor(i / 250) % 250}.${i % 250}`, { now: i / 100 });
  }
  for (let i = 0; i < 400000; i += 1) guard.attempt(MARIE, ADDR, { now: 10000 });
  assert.equal(guard.seen.size, 3);
  assert.ok(performance.now() - start < 60000);
});
