/**
 * L'essai interactif, qui importe cet extrait, est testé en fin de fichier.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check, RULES } from './n0.js';
import essai from '../../tryouts/live/detect-fraudulent-payment-attempts.js';

const NOW = 100_000;
const IP = '203.0.113.7';
const order = (over = {}) => ({ card: 'fp_awa', email: 'awa@shop.example', ip: IP, ...over });
const past = (minutes, over = {}) => ({ ...order(), at: NOW - 60 * minutes, declined: false, ...over });
const rules = (result) => result.signals.map((s) => [s.rule, s.count, s.limit]);
const range = (n) => Array.from({ length: n }, (_, k) => k);

test('cas nominal : des acheteurs ordinaires passent sans signal', () => {
  const clean = { status: 'no-signal', signals: [], missing: [], read: 0, partial: 0, skipped: 0 };
  assert.deepEqual(check(order(), [], NOW), clean);
  // Code de sécurité mal saisi trois fois, puis juste.
  assert.deepEqual(check(order(), [9, 7, 5].map((m) => past(m, { declined: true })), NOW), { ...clean, read: 3 });
  // Un couple, une carte, deux comptes.
  assert.equal(check(order(), [past(30, { email: 'jean@shop.example' })], NOW).status, 'no-signal');
  // Vente flash : douze acheteurs derrière une même adresse, deux refus.
  const crowd = range(12).map((k) => past(k + 1, { card: `fp_${k}`, email: `p${k}@shop.example`, declined: k < 2 }));
  assert.deepEqual(check(order(), crowd, NOW), { ...clean, read: 12 });
});

test('les quatre règles : juste sous la limite, puis à la limite', () => {
  const cards = [1, 2, 3].map((k) => past(k, { card: `fp_${k}` }));
  assert.deepEqual(rules(check(order(), cards.slice(0, 2), NOW)), []);
  assert.deepEqual(rules(check(order(), cards, NOW)), [['cards-per-account', 4, 4]]);
  const accounts = [1, 2].map((k) => past(k, { email: `p${k}@shop.example` }));
  assert.deepEqual(rules(check(order(), accounts.slice(0, 1), NOW)), []);
  assert.deepEqual(rules(check(order(), accounts, NOW)), [['accounts-per-card', 3, 3]]);
  const declines = [1, 2, 3, 4].map((k) => past(k, { declined: true }));
  assert.deepEqual(rules(check(order(), declines.slice(0, 3), NOW)), []);
  assert.deepEqual(rules(check(order(), declines, NOW)), [['declines-per-card', 4, 4]]);
  const shared = [1, 2, 3, 4, 5].map((k) => past(k, { card: `fp_${k}`, email: `p${k}@shop.example`, declined: true }));
  assert.deepEqual(rules(check(order(), shared.slice(0, 4), NOW)), []);
  assert.deepEqual(rules(check(order(), shared, NOW)), [['declined-cards-per-ip', 5, 5]]);
});

test('point de rupture : une carte volée acceptée du premier coup', () => {
  const who = { email: 'new@shop.example', ip: '198.51.100.4' };
  const stolen = check(order({ card: 'fp_stolen', ...who }), [], NOW);
  const gift = check(order({ card: 'fp_gift', email: 'diaspora@shop.example', ip: '198.51.100.5' }), [], NOW);
  assert.deepEqual(stolen, gift);
  assert.equal(stolen.status, 'no-signal');
  // Témoin : la même personne qui essaie quatre cartes est arrêtée.
  const tries = [1, 2, 3].map((k) => past(k, { card: `fp_${k}`, ...who, declined: true }));
  assert.equal(check(order({ card: 'fp_stolen', ...who }), tries, NOW).status, 'verify');
});

test('point de rupture : un script qui change tout, ou qui attend', () => {
  const changing = range(200).map((k) => past(1, { card: `fp_${k}`, email: `p${k}@shop.example`, ip: `198.51.${k}.1`, declined: true }));
  assert.equal(check(order(), changing, NOW).status, 'no-signal');
  const slow = check(order(), range(8).map((k) => past(61 * (k + 1), { card: `fp_${k}`, declined: true })), NOW);
  assert.deepEqual([slow.status, slow.read], ['no-signal', 0]);
});

test('les faux signalements annoncés', () => {
  // Commandes saisies au téléphone par la boutique, sous une seule adresse.
  const phone = [1, 2, 3].map((k) => past(10 * k, { card: `fp_${k}`, email: 'till@shop.example' }));
  assert.deepEqual(rules(check(order({ email: 'till@shop.example' }), phone, NOW)), [['cards-per-account', 4, 4]]);
  // Un foyer de trois comptes sur une carte.
  const home = ['jean', 'lea'].map((name) => past(20, { email: `${name}@shop.example` }));
  assert.deepEqual(rules(check(order(), home, NOW)), [['accounts-per-card', 3, 3]]);
  // Un acheteur honnête, derrière une adresse où cinq autres cartes ont été refusées.
  const crowd = range(40).map((k) => past(k + 1, { card: `fp_${k}`, email: `p${k}@shop.example`, declined: k < 5 }));
  assert.deepEqual(rules(check(order(), crowd, NOW)), [['declined-cards-per-ip', 5, 5]]);
});

test('relever la limite d’adresse, et ce que cela coûte', () => {
  // Cinq cartes refusées à 5 : signalé ; à 7, il en faut deux de plus.
  const raised = [...RULES.slice(0, 3), [...RULES[3].slice(0, 4), 7]];
  const status = (declined, limits) => check(order(), range(declined).map((k) => (
    past(k + 1, { card: `fp_${k}`, email: `p${k}@shop.example`, declined: true }))), NOW, limits).status;
  assert.deepEqual([4, 5].map((n) => status(n, RULES)), ['no-signal', 'verify']);
  assert.deepEqual([5, 6, 7].map((n) => status(n, raised)), ['no-signal', 'no-signal', 'verify']);
  // Les autres règles ne bougent pas.
  const cards = [1, 2, 3].map((k) => past(k, { card: `fp_${k}` }));
  assert.deepEqual(rules(check(order(), cards, NOW, raised)), [['cards-per-account', 4, 4]]);
});

test('« rien trouvé » ne se confond pas avec « pas regardé »', () => {
  for (const bad of [null, undefined, '', 'unknown', '10.0.0.12', '192.168.1.4', '100.64.3.2', '127.0.0.1', '::1', 'fe80::1',
    'fd00::1', '::ffff:10.0.0.12', '203.0.113.7, 10.0.0.1', '203.0.113.7:443', '1:2:3', 7]) {
    const tries = range(9).map((k) => past(1, { card: `fp_${k}`, email: `p${k}@shop.example`, ip: bad, declined: true }));
    const result = check(order({ ip: bad }), tries, NOW);
    assert.deepEqual([result.status, result.missing, result.partial], ['incomplete', ['ip'], 9], String(bad));
  }
  for (const bad of [null, '', 'guest', '@shop.example', 'awa@', 'Awa <awa@shop.example>', 'a@b.example,c@d.example']) {
    assert.deepEqual(check(order({ email: bad }), [], NOW).missing, ['email'], String(bad));
  }
  // L'historique illisible se voit aussi quand la commande, elle, est complète.
  const result = check(order(), [past(5, { ip: null })], NOW);
  assert.deepEqual([result.status, result.missing, result.partial], ['incomplete', [], 1]);
});

test('un numéro de carte n’est ni utilisé, ni rendu', () => {
  for (const number of ['0000000000000000', '0000 0000 0000 0000', '0000-0000-0000-0000']) {
    const result = check(order({ card: number }), [past(1, { card: number })], NOW);
    assert.deepEqual(result.missing, ['card']);
    assert.ok(!JSON.stringify(result).includes('0000'));
  }
  // Quatorze à dix-neuf chiffres : en dessous et au-dessus, le texte sert de clé.
  const missing = [13, 14, 19, 20].map((n) => check(order({ card: '0'.repeat(n) }), [], NOW).missing);
  assert.deepEqual(missing, [[], ['card'], ['card'], []]);
});

test('secondes et millisecondes mélangées se voient', () => {
  const now = 1_797_976_800;
  const tries = [1, 2, 3, 4, 5, 6].map((k) => past(0, { card: `fp_${k}`, declined: true, at: now - 60 * k }));
  assert.equal(check(order(), tries, now).status, 'verify');
  const pastInMs = check(order(), tries.map((t) => ({ ...t, at: t.at * 1000 })), now);
  assert.deepEqual([pastInMs.status, pastInMs.skipped], ['incomplete', 6]);
  const nowInMs = check(order(), tries, now * 1000);
  assert.deepEqual([nowInMs.status, nowInMs.skipped], ['incomplete', 6]);
});

test('les bornes de l’heure', () => {
  const read = (delta) => check(order(), [past(0, { at: NOW + delta })], NOW).read;
  assert.deepEqual([-3600, -3599, 0, 3599, 3600].map(read), [0, 1, 1, 1, 0]);
});

test('production : une tentative illisible n’empêche pas les autres', () => {
  const tries = [1, 2, 3].map((k) => past(k, { card: `fp_${k}` }));
  const broken = [null, 'x', {}, past(1, { at: '10:02' }), past(1, { at: NaN }), past(1, { declined: 'true' })];
  const result = check(order(), [...tries, ...broken], NOW);
  assert.deepEqual([result.status, result.read, result.skipped], ['verify', 3, 6]);
  assert.equal(check(order(), broken, NOW).status, 'incomplete');
});

test('production : une commande absente est illisible', () => {
  for (const bad of [null, undefined, 'x', 7, {}]) {
    const result = check(bad, [past(1)], NOW);
    assert.deepEqual([result.status, result.missing], ['incomplete', ['card', 'email', 'ip']]);
  }
});

test('production : deux avis du même refus comptent une fois', () => {
  assert.deepEqual(rules(check(order(), Array(6).fill(past(5, { declined: true })), NOW)), []);
});

test('production : la même boîte écrite autrement', () => {
  for (const email of ['Awa@Shop.Example', ' awa@shop.example\u{a0}', 'awa@shop.example\r\n', '\x1fawa@shop.example\x85', '\u{feff}awa@shop.example', 'a\u{200b}wa@shop.example',
    'awa+promo@shop.example', 'awa+1+2@shop.example', '\u{ff41}wa@shop.example']) {
    const tries = [1, 2, 3].map((k) => past(k, { card: `fp_${k}`, email }));
    assert.deepEqual(rules(check(order(), tries, NOW)), [['cards-per-account', 4, 4]], email);
  }
});

test('production : accents décomposés et points Gmail', () => {
  const composed = 'hélène@shop.example';
  const tries = [1, 2, 3].map((k) => past(k, { card: `fp_${k}`, email: composed.normalize('NFD') }));
  assert.equal(check(order({ email: composed }), tries, NOW).status, 'verify');
  // Annoncé : les points d'une adresse Gmail font deux comptes.
  const dots = [1, 2, 3].map((k) => past(k, { card: `fp_${k}`, email: 'a.wa@gmail.example' }));
  assert.equal(check(order({ email: 'awa@gmail.example' }), dots, NOW).status, 'no-signal');
});

test('production : adresses IPv6, et IPv4 recopiée', () => {
  const status = (ip, others) => {
    const tries = others.map((other, k) => past(1, { card: `fp_${k}`, email: `p${k}@shop.example`, ip: other, declined: true }));
    return check(order({ ip }), tries, NOW).status;
  };
  const same = ['2001:db8:1:2::1', '2001:DB8:1:2:3:4:5:6', '2001:0db8:0001:0002::', '2001:db8:1:2:ffff::9', '2001:db8:1:2:0:0:0:7'];
  assert.equal(status('2001:db8:1:2::abcd', same), 'verify');
  assert.equal(status('2001:db8:1:3::abcd', same), 'no-signal');
  assert.equal(status(IP, Array(5).fill(`::ffff:${IP}`)), 'verify');
});

test('production : volume et entrées hostiles', () => {
  const start = performance.now();
  const crowd = range(100_000).map((k) => past(k % 59, {
    card: `fp_${k}`, email: `p${k}@shop.example`, ip: `198.51.${k % 250}.${k % 199}`, declined: k % 9 === 0,
  }));
  assert.equal(check(order(), crowd, NOW).read, 100_000);
  for (const text of ['+'.repeat(200_000), `${'a+'.repeat(100_000)}@`, ':'.repeat(200_000), '0-'.repeat(100_000), '1.'.repeat(100_000), '__proto__']) {
    const all = { card: text, email: text, ip: text };
    assert.equal(check(order(all), [past(1, all)], NOW).status, 'incomplete');
  }
  assert.ok(performance.now() - start < 20_000);
});

test('déterministe, et sans effet sur l’entrée', () => {
  const tries = [1, 2, 3].map((k) => past(k, { card: `fp_${k}`, email: 'Awa+x@shop.example' }));
  const before = JSON.stringify(tries);
  assert.deepEqual(check(order(), tries, NOW), check(order(), tries, NOW));
  assert.equal(JSON.stringify(tries), before);
});

test('zone d’essai : les cas répondent comme annoncé, le dernier échoue', () => {
  const expected = {
    fr: ['À vérifier', 'Aucun signal', 'À vérifier', 'Aucun signal'],
    en: ['To verify', 'No signal', 'To verify', 'No signal'],
  };
  for (const lang of ['fr', 'en']) {
    const said = essai.cases.map((c) => essai.run(typeof c.input === 'string' ? c.input : c.input[lang], lang).verdict.label);
    assert.deepEqual(said, expected[lang]);
    assert.ok(essai.run('', lang).error);
    assert.ok(essai.run('n’importe quoi', lang).error);
  }
  assert.equal(essai.run('10:02 fp_a awa@shop.example 10.0.0.1', 'fr').verdict.label, 'Contrôle incomplet');
  // Fins de ligne Windows : même réponse.
  const first = essai.cases[0].input.fr;
  assert.deepEqual(essai.run(first.replaceAll('\n', '\r\n'), 'fr'), essai.run(first, 'fr'));
  assert.ok(essai.cases.at(-1).fails);
});

test('zone d’essai : autour de minuit, les tentatives de la veille comptent', () => {
  const times = (list) => list.map((time, k) => `${time} fp_${k} lot77@shop.example 198.51.100.4${k < 3 ? ' refusé' : ''}`).join('\n');
  const { label, detail } = essai.run(times(['23:50', '23:55', '23:58', '00:05']), 'fr').verdict;
  assert.deepEqual([label, detail], ['À vérifier', '4 cartes différentes sur ce compte (limite : 4)']);
  assert.equal(essai.run(times(['23:50', '23:55', '23:58', '00:05']), 'en').verdict.label, 'To verify');
  // Plus d'une heure avant minuit ne compte pas ; une minute d'avance sur la commande compte.
  assert.equal(essai.run(times(['22:50', '22:55', '22:58', '00:05']), 'fr').verdict.detail, 'Tentatives précédentes lues dans l’heure : 0. Aucun compte inhabituel.');
  assert.equal(essai.run(times(['10:02', '10:04', '10:09', '10:08']), 'fr').verdict.label, 'À vérifier');
});

test('zone d’essai : les tentatives écartées et les champs inutilisables sont dits', () => {
  const at = (time, ip = '198.51.100.4') => `${time} fp_${time} lot77@shop.example ${ip}`;
  const late = [at('14:00'), at('14:05'), at('14:10'), at('10:00')].join('\n');
  assert.deepEqual(essai.run(late, 'fr').verdict, {
    label: 'Contrôle incomplet',
    detail: 'Rien d’inhabituel n’a été compté, mais tout n’a pas pu l’être. Tentatives écartées, datées d’une heure ou plus après la commande : 3.',
  });
  assert.ok(essai.run(late, 'en').verdict.detail.endsWith('Attempts set aside, dated an hour or more after the order: 3.'));
  const flagged = [at('09:57'), at('09:58'), at('09:59'), at('14:00'), at('10:00')].join('\n');
  assert.ok(essai.run(flagged, 'fr').verdict.detail.endsWith('datées d’une heure ou plus après la commande : 1.'));
  const proxy = [at('09:59', '10.0.0.1'), at('10:00', '10.0.0.1')].join('\n');
  assert.equal(essai.run(proxy, 'fr').verdict.detail, 'Rien d’inhabituel n’a été compté, mais tout n’a pas pu l’être. '
    + 'Inutilisable sur cette commande : adresse IP. Tentatives précédentes à qui il manque une donnée utilisable : 1.');
  assert.ok(essai.run(proxy, 'en').verdict.detail.includes('Unusable on this order: IP address.'));
  assert.ok(essai.run(at('24:10'), 'fr').error);
});
