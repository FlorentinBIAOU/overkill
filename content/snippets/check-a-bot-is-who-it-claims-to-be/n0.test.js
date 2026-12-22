import test from 'node:test';
import assert from 'node:assert/strict';

import { systemResolver, verifyBot } from './n0.js';

const GOOGLE = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const BING = 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)';
const APPLE = 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 Safari/605.1.15 (Applebot/0.1; +http://www.apple.com/go/applebot)';
const DUCK = 'DuckDuckBot/1.1; (+http://duckduckgo.com/duckduckbot.html)';
const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0';

const CONFIRMED = "the reverse name is under the operator's domain and resolves back to the address";
const NO_PTR = 'the address has no reverse DNS name';
const OUTSIDE = "no reverse name of the address is under the operator's domain";
const NOT_BACK = 'the reverse name does not resolve back to the address';
const FAILED = 'a DNS lookup failed';

const GENUINE = '66.249.66.1';
const CLOUD = '203.0.113.7'; // documentation address standing for a rented cloud machine
const PTR = {
  [GENUINE]: ['crawl-66-249-66-1.googlebot.com'],
  '157.55.39.1': ['msnbot-157-55-39-1.search.msn.com'],
  '17.241.208.161': ['17-241-208-161.applebot.apple.com'],
  [CLOUD]: ['7.113.0.203.bc.googleusercontent.com'],
};

// A local double: reverse and forward tables, no network.
function fakeDns(ptr = PTR, forward = null, failing = []) {
  const table = forward ?? Object.fromEntries(
    Object.entries(ptr).flatMap(([ip, names]) => names.map((n) => [n, [ip]])));
  const calls = [];
  return {
    calls,
    reverse: async (address) => {
      calls.push(address);
      if (failing.includes('reverse')) throw new Error('timeout');
      return ptr[address] ?? [];
    },
    forward: async (name) => {
      if (failing.includes('forward') || failing.includes(name)) throw new Error('timeout');
      return table[name] ?? [];
    },
  };
}

async function check(ip, ua = GOOGLE, options = {}) {
  const { verdict, reason } = await verifyBot(ua, ip, { resolver: fakeDns(), ...options });
  return [verdict, reason];
}

const published = (...prefixes) => ({
  prefixes: prefixes.map((p) => ({ [p.includes(':') ? 'ipv6Prefix' : 'ipv4Prefix']: p })),
});

test('point de rupture : derrière un relais, le vrai Googlebot est refusé', async () => {
  assert.deepEqual(await check('203.0.113.10'), ['not_confirmed', NO_PTR]);
  assert.deepEqual(await check(GENUINE), ['confirmed', CONFIRMED]); // witness
});

test('cas ordinaire : les trois opérateurs à DNS', async () => {
  assert.deepEqual(await verifyBot(GOOGLE, GENUINE, { resolver: fakeDns() }),
    { robot: 'Googlebot', verdict: 'confirmed', reason: CONFIRMED });
  assert.deepEqual(await check('157.55.39.1', BING), ['confirmed', CONFIRMED]);
  assert.deepEqual(await check('17.241.208.161', APPLE), ['confirmed', CONFIRMED]);
});

test('une machine Google Cloud n’est pas Googlebot', async () => {
  const dns = fakeDns();
  const [name] = await dns.reverse(CLOUD);
  assert.ok(name.endsWith('.googleusercontent.com') && (await dns.forward(name)).includes(CLOUD));
  assert.deepEqual(await check(CLOUD), ['not_confirmed', OUTSIDE]);
});

test('un nom qui ressemble ne suffit pas', async () => {
  for (const name of ['crawl.evilgooglebot.com', 'googlebot.com.attacker.example', 'googlebot.com', 'crawl.google.com']) {
    assert.deepEqual(await check(CLOUD, GOOGLE, { resolver: fakeDns({ [CLOUD]: [name] }) }), ['not_confirmed', OUTSIDE]);
  }
});

test('un nom inverse falsifié est démasqué par la résolution directe', async () => {
  const resolver = fakeDns({ [CLOUD]: ['crawl-66-249-66-1.googlebot.com'] },
    { 'crawl-66-249-66-1.googlebot.com': [GENUINE] });
  assert.deepEqual(await check(CLOUD, GOOGLE, { resolver }), ['not_confirmed', NOT_BACK]);
});

test('le même User-Agent donne deux verdicts', async () => {
  assert.equal((await check(GENUINE))[0], 'confirmed');
  assert.equal((await check('198.51.100.20'))[0], 'not_confirmed');
});

test('DuckDuckBot se vérifie par la liste et sans DNS', async () => {
  const ranges = { DuckDuckBot: published('104.43.54.127/32') };
  const resolver = fakeDns();
  assert.deepEqual(await check('104.43.54.127', DUCK, { ranges, resolver }),
    ['confirmed', 'the address is in the list provided for this robot']);
  assert.deepEqual(await check('104.43.54.127', DUCK, { resolver }),
    ['undetermined', 'no address list was provided for this robot']);
  assert.deepEqual(resolver.calls, []);
});

test('une liste périmée refuse une adresse nouvelle', async () => {
  const ranges = { DuckDuckBot: published('104.43.54.127/32') };
  assert.deepEqual(await check('104.43.55.116', DUCK, { ranges }),
    ['not_confirmed', 'the address is not in the list provided for this robot']);
});

test('une liste périmée retombe sur le DNS pour Googlebot', async () => {
  const ranges = { Googlebot: published('192.0.2.0/24', '2001:db8::/64') };
  assert.deepEqual(await check(GENUINE, GOOGLE, { ranges }), ['confirmed', CONFIRMED]);
  assert.equal((await check('2001:db8::5', GOOGLE, { ranges }))[1], 'the address is in the list provided for this robot');
});

test('une panne de DNS n’accuse personne', async () => {
  for (const step of ['reverse', 'forward']) {
    assert.deepEqual(await check(GENUINE, GOOGLE, { resolver: fakeDns(PTR, null, [step]) }), ['undetermined', FAILED]);
  }
});

test('une panne sur un nom n’empêche pas le suivant', async () => {
  const resolver = fakeDns({ [GENUINE]: ['a.googlebot.com', 'b.googlebot.com'] },
    { 'b.googlebot.com': [GENUINE] }, ['a.googlebot.com']);
  assert.equal((await check(GENUINE, GOOGLE, { resolver }))[0], 'confirmed');
});

test('limite : cinq noms inverses sont vérifiés', async () => {
  const names = [1, 2, 3, 4, 5, 6].map((i) => `n${i}.googlebot.com`);
  for (const [position, verdict] of [[5, 'confirmed'], [6, 'not_confirmed']]) {
    const resolver = fakeDns({ [CLOUD]: names }, { [`n${position}.googlebot.com`]: [CLOUD] });
    assert.equal((await check(CLOUD, GOOGLE, { resolver }))[0], verdict);
  }
});

test('une adresse interne n’est pas celle du visiteur', async () => {
  for (const ip of ['10.0.0.4', '192.168.1.1', '172.31.0.1', '100.64.0.1', '127.0.0.1', '::1', 'fd00::1']) {
    assert.deepEqual(await check(ip), ['undetermined', "the address is internal: this is not the visitor's address"]);
  }
});

test('entrée qui n’est pas une adresse', async () => {
  for (const ip of ['', null, '66.249.66.1:443', '66.249.66.1, 10.0.0.1', 'unknown', '66.249.066.001',
    '６６.249.66.1', 'a'.repeat(1_000_000)]) {
    assert.deepEqual(await check(ip), ['undetermined', 'the address is not a valid IP address']);
  }
});

test('entrée banale : les écritures d’une même adresse', async () => {
  for (const ip of [`  ${GENUINE}\n`, `::ffff:${GENUINE}`, '::ffff:42f9:4201', '0:0:0:0:0:FFFF:66.249.66.1']) {
    assert.equal((await check(ip))[0], 'confirmed');
  }
});

test('deux écritures IPv6 et une casse différente', async () => {
  const resolver = fakeDns({ '2001:db8::1': ['Crawl.GOOGLEBOT.com.'] },
    { 'crawl.googlebot.com': ['2001:0DB8:0:0:0:0:0:1'] });
  assert.equal((await check('2001:DB8:0::1', GOOGLE, { resolver }))[0], 'confirmed');
});

test('aucune prétention, aucune requête', async () => {
  const hidden = `Google${String.fromCharCode(0x200b)}bot`;
  for (const ua of ['', null, FIREFOX, 'AdsBot-Google (+http://www.google.com/adsbot.html)', hidden]) {
    const resolver = fakeDns();
    assert.deepEqual(await verifyBot(ua, GENUINE, { resolver }),
      { robot: null, verdict: 'no_claim', reason: 'the user agent names no robot this function covers' });
    assert.deepEqual(resolver.calls, []);
  }
});

test('production : User-Agent énorme', async () => {
  assert.equal((await check(GENUINE, `${'é'.repeat(5_000_000)}Googlebot`))[0], 'confirmed');
});

test('le résolveur système distingue l’absence de la panne', async () => {
  const fails = (code) => async () => { throw Object.assign(new Error(code), { code }); };
  const run = async (dns) => (await verifyBot(GOOGLE, GENUINE, { resolver: systemResolver(dns) })).reason;
  assert.equal(await run({ reverse: fails('ENOTFOUND') }), NO_PTR);
  assert.equal(await run({ reverse: fails('ETIMEOUT') }), FAILED);
  const reverse = async () => ['x.googlebot.com'];
  assert.equal(await run({ reverse, resolve4: async () => [GENUINE], resolve6: fails('ENODATA') }), CONFIRMED);
  assert.equal(await run({ reverse, resolve4: fails('ESERVFAIL'), resolve6: fails('ENODATA') }), FAILED);
});
