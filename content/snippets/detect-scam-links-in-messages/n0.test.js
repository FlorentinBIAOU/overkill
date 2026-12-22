import test from 'node:test';
import assert from 'node:assert/strict';

import { MAX_MESSAGE, checkMessage } from './n0.js';

// Every address is made up, under reserved endings, except well-known public services.
const BLOCKED = new Set(['evil.test', 'bad.test']);

const seen = (message, blocked = BLOCKED) => checkMessage(message, blocked).map((r) => [r.host, r.decision, r.reason]);
const one = (message) => {
  const found = seen(message);
  assert.equal(found.length, 1, message);
  return found[0].slice(1);
};
const all = (messages, expected) => {
  for (const message of messages) assert.deepEqual(one(message), expected, message);
};

test('point de rupture : une page neuve au texte honnête passe', () => {
  all(['Votre compte est bloqué, confirmez ici : https://espace-client-verification.test/connexion'],
    ['no-signal', 'nothing-matched']);
  all(['[www.banque.example](https://espace-client-verification.test/connexion)'],
    ['suspect', 'text-shows-another-site']);
});

test('la liste de blocage', () => {
  all(['https://evil.test', 'www.evil.test/a', 'regarde evil.test.', 'https://login.evil.test/x',
    'bad.test', 'HTTPS://EVIL.TEST/', 'https://%65vil.test/'], ['blocked', 'on-your-blocklist']);
  all(['https://notevil.test'], ['no-signal', 'nothing-matched']);
  assert.equal(seen('https://a.shared.test/x', new Set(['shared.test']))[0][1], 'blocked');
});

test('un signe collé après l’hôte ne cache pas l’hôte', () => {
  for (const message of ['Va voir ‘https://evil.test’ vite',
    'https://evil.test’',
    'https://evil.test–merci',
    '«https://evil.test»',
    'https://evil.test’/a',
    'https://evil.test:80’',
    'https://evil.test|',
    '`https://evil.test`',
    'https://evil.test🎁',
    'https://evil.test%E2%80%99',
    'https://ok.test’@evil.test/x',
    'Votre colis attend...evil.test/suivi',
    'voir/evil.test',
    '-evil.test']) {
    assert.deepEqual(seen(message), [['evil.test', 'blocked', 'on-your-blocklist']], message);
  }
  // Deux adresses séparées par une virgule sont deux liens.
  assert.deepEqual(seen('https://ok.test/a,https://evil.test/b').map((item) => item[0]), ['ok.test', 'evil.test']);
  assert.deepEqual(seen('x@mon-site.fr y@sous.orange.fr jean-paul.dupont@orange.fr'), []);
});

test('même hôte dans les deux langages', () => {
  const listed = new Set(['xn--strae-oqa.test', '192.168.1.1', 'evil.test']);
  for (const message of ['http://straße.test/login',
    'https://xn--strae-oqa.test',
    'https://STRAẞE.test']) {
    assert.deepEqual(seen(message, listed), [['xn--strae-oqa.test', 'blocked', 'on-your-blocklist']], message);
  }
  assert.deepEqual(seen('http://192.168.1.1/', listed)[0].slice(0, 2), ['192.168.1.1', 'blocked']);
  for (const message of ['http://192.168.001.001/',
    'http://3232235777/a',
    'http://0xC0A80101/',
    'http://[::1]/',
    'https://a–b.evil.test',
    'https://evil.test–merci.beaucoup',
    'https://i❤.example',
    'https://xn--a.test',
    'https://evil.testمرحبا']) {
    assert.deepEqual(seen(message, listed), [[null, 'unreadable', 'not-a-readable-address']], message);
  }
  assert.deepEqual(['https://faß.test', 'https://ΑΣ.test', 'https://उदाहरण.test'].map((m) => seen(m)[0][0]),
    ['xn--fa-hia.test', 'xn--mxa0b.test', 'xn--p1b6ci4b4b3a.test']);
});

test('les signaux', () => {
  all(['http://banque.example@autre.test/x'], ['suspect', 'text-before-at-sign']);
  all(['[ici](javascript:alert(1))', '[ici](data:text/html,x)'], ['suspect', 'not-a-web-address']);
  all(['[banque.example](https://autre.test/)',
    '[Connectez-vous sur impots.example](https://autre.test)'], ['suspect', 'text-shows-another-site']);
});

test('messages ordinaires', () => {
  all(['La doc : https://docs.python.org/fr/3/library/re.html.',
    "Regarde sur leboncoin.fr/annonces, c'est moins cher !",
    '[notre site](https://www.boulangerie.example/horaires) jean.dupont@orange.fr',
    'Connexion https://app.example/login?next=https%3A%2F%2Fapp.example%2Fcompte',
    '[www.boutique.example](https://boutique.example/promo)',
    '«https://boulogne-billancourt.example/mairie»',
    'Voir (https://fr.wikipedia.org/wiki/Paris_(homonymie)).'], ['no-signal', 'nothing-matched']);
  assert.deepEqual(seen('Résultat : 3.14, prix 12,50 €, e.g. demain'), []);
  assert.equal(checkMessage('https://a.example/Paris_(x)).')[0].link, 'https://a.example/Paris_(x))');
  assert.deepEqual(seen('[appelez](tel:+33123456789) [aide](/aide/liens) [haut](#haut)'), []);
});

test('les faux signalements annoncés', () => {
  all(['[www.boutique.example](https://clic.lettre.test/t/1)', '[ASP.NET](https://learn.microsoft.com/)'],
    ['suspect', 'text-shows-another-site']);
  all(['voir README.md'], ['no-signal', 'nothing-matched']);
});

test('les limites annoncées', () => {
  all(['https://evil.testmerci', 'https://ok.example/https://evil.test', 'https://ok.example/r?to=https%3A%2F%2Fautre.test', 'https://ok.example/r#//autre.test/p',
    'https://bit.ly/abc', 'http://192.0.2.1/a'], ['no-signal', 'nothing-matched']);
  assert.deepEqual(seen('192.0.2.1/login'), []);
  const html = '<a href="https://autre.test/">banque.example</a>';
  assert.deepEqual(seen(html).map((item) => item[2]), ['nothing-matched', 'nothing-matched']);
});

test('production : vide', () => {
  assert.deepEqual(seen(''), []);
  assert.equal(seen('https://evil.test', new Set())[0][2], 'nothing-matched');
});

test('production : encodage', () => {
  all(['https://ev\u{200b}il.test', '\u{feff}evil.test', 'evil\u{ad}.test', 'ｅｖｉｌ.test',
    'https://evil.test\u{a0}!', '🎁https://evil.test'], ['blocked', 'on-your-blocklist']);
  const accented = new Set(['xn--socit-esab.example']);
  assert.equal(seen('voir socie\u{301}te\u{301}.example', accented)[0][1], 'blocked');
});

test('production : limites', () => {
  assert.deepEqual(seen('a'.repeat(MAX_MESSAGE)), []);
  assert.deepEqual(seen('a'.repeat(MAX_MESSAGE + 1)), [[null, 'unreadable', 'message-too-long']]);
});

test('production : adresses illisibles', () => {
  all(['http://[oups', 'https://a.test:99999/', 'https://...'], ['unreadable', 'not-a-readable-address']);
  assert.equal(seen('http://[oups puis https://evil.test')[1][1], 'blocked');
});

test('production : hôte jamais inventé', () => {
  for (const message of ['http://', 'https:///', 'https://?a=1', 'https://#x', 'https://:80', 'https://@']) {
    assert.deepEqual(seen(`[ici](${message})`).map((item) => item[0]), [null], message);
  }
  assert.equal(seen('https://example.com/a')[0][0], 'example.com');
});

test('production : nom accentué répété', () => {
  // URL.canParse with a base refuses such a name once the engine has optimised the call.
  const hosts = new Set();
  for (let i = 0; i < 50000; i += 1) hosts.add(seen('https://é.test')[0][0]);
  assert.deepEqual([...hosts], ['xn--9ca.test']);
});

test('production : entrées hostiles', () => {
  const start = Date.now();
  for (const piece of ['a.', 'a-', '[', '[a](', '<a ', '<a href="x">', 'www.', 'http://', 'a@', 'https://a.test ', '%', '(']) {
    checkMessage(piece.repeat(MAX_MESSAGE).slice(0, MAX_MESSAGE), BLOCKED);
  }
  assert.ok(Date.now() - start < 30000);
});
