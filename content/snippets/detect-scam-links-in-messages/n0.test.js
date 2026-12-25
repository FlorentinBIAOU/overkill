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

test('une adresse affichée honnête n’est pas signalée', () => {
  // Docstring : seul le site du texte affiché est comparé, ce qui le suit est son chemin.
  all(['[github.com/nom/nom.github.io](https://github.com/nom/nom.github.io)',
    '[fr.trustpilot.com/review/boutique.fr](https://fr.trustpilot.com/review/boutique.fr)',
    '[web.archive.org/web/2020/old.example](https://web.archive.org/web/2020/old.example)',
    '[https://whois.com/whois/orange.fr](https://whois.com/whois/orange.fr)',
    '[www.whois.com/whois/orange.fr](https://whois.com/whois/orange.fr)',
    '[whois.com/whois/orange.fr](https://www.whois.com/whois/orange.fr)',
    '[whois.com/whois/orange.fr/](https://whois.com/whois/orange.fr/)',
    '[whois.com:8080/orange.fr](https://whois.com:8080/orange.fr)',
    '[whois.com?site=orange.fr](https://whois.com/?site=orange.fr)',
    '[whois.com/#orange.fr](https://whois.com/#orange.fr)',
    '[whois.com#orange.fr](https://whois.com#orange.fr)',
    '[Whois.COM/Whois/Orange.FR](https://whois.com/Whois/Orange.FR)',
    '[WWW.WHOIS.COM/ORANGE.FR](https://whois.com/ORANGE.FR)',
    '[société.fr/avis/orange.fr](https://société.fr/avis/orange.fr)',
    '[société.fr/avis/orange.fr](https://xn--socit-esab.fr/avis/orange.fr)',
    '[société.fr/été/orange.fr](https://xn--socit-esab.fr/%C3%A9t%C3%A9/orange.fr)',
    '[avis.shop/orange.fr](https://avis.shop/orange.fr)',
    '[avis.shop/orange.fr](https://www.avis.shop/orange.fr)',
    '[web.dev/x/google.com](https://web.dev/x/google.com)',
    '[nom.github.io/orange.fr](https://nom.github.io/orange.fr)',
    '[medium.com/@orange.fr](https://medium.com/@orange.fr)',
    '[npmjs.com/package/socket.io](https://www.npmjs.com/package/socket.io)',
    '[192.168.1.1/orange.fr](http://192.168.1.1/orange.fr)',
    '[localhost:3000/orange.fr](http://localhost:3000/orange.fr)',
    '[wiki/orange.fr](http://wiki/orange.fr)',
    '[http://localhost:3000/orange.fr](http://localhost:3000/orange.fr)',
    '[**whois.com/whois/orange.fr**](https://whois.com/whois/orange.fr)',
    '[`whois.com/orange.fr`](https://whois.com/orange.fr)',
    '[(whois.com/orange.fr)](https://whois.com/orange.fr)',
    '[Voir whois.com/orange.fr, merci](https://whois.com/orange.fr)',
    '[whois.com/whois/…/orange.fr](https://whois.com/whois/a/orange.fr)',
    '[//whois.com/orange.fr](https://whois.com/orange.fr)',
    '[boutique.fr.](https://boutique.fr/)',
    '[Allez sur boutique.fr.Merci](https://boutique.fr)',
    '[boutique.fr:](https://boutique.fr)',
    '[jean@orange.fr](https://contact.example/)',
    '[whois.com//orange.fr](https://whois.com//orange.fr)',
    '[https://www.boutique.fr/](https://boutique.fr)'], ['no-signal', 'nothing-matched']);
});

test('un texte qui montre un autre site reste signalé', () => {
  all(['[banque.example](https://autre.test)',
    '[banque.example/connexion](https://autre.test/connexion)',
    '[www.banque.example/a](https://autre.test/a)',
    '[BANQUE.EXAMPLE](https://autre.test)',
    '[https://banque.example/a](https://autre.test/a)',
    '[banque.example:443/a](https://autre.test)',
    '[banque.example:connexion](https://autre.test)',
    '[www.banque.example:connexion](https://autre.test)',
    '[banque.example#a](https://autre.test)',
    '[banque.example/autre.test](https://autre.test/)',
    '[https://banque.example/autre.test](https://autre.test/)',
    '[avis.shop/orange.fr](https://autre.test/orange.fr)',
    '[https://banque.shop](https://autre.test)',
    '[localhost/orange.fr](https://autre.test/)',
    '[voir/banque.fr](https://autre.test/)',
    '[banque.fr.](https://autre.test)',
    '[banque.fr.Merci](https://autre.test)',
    '[autre.test banque.fr](https://autre.test)',
    '[autre.test/x banque.fr](https://autre.test/x)',
    '[banque.fr](https://banque.fr.autre.test)',
    '[banque.fr/x](https://autre.test/banque.fr/x)',
    '[**banque.fr**](https://autre.test)',
    '[société.fr/a](https://societe.fr/a)',
    '[-banque.fr](https://autre.test)',
    '[banque.fr](https://ma-banque.fr)',
    '[orange.fr/whois.com](https://whois.com/)',
    '[banque.fr>connexion](https://autre.test)',
    '[192.0.2.1/banque.fr](https://autre.test/)',
    '[//banque.fr/x](https://autre.test/x)'], ['suspect', 'text-shows-another-site']);
});

test('un signe Markdown collé ne cache pas l’hôte', () => {
  all(["Avis de la mairie : _www.evil.test/suivi_ avant ce soir",
    "__www.evil.test__",
    "__www.evil.test/x__",
    "*www.evil.test*",
    "**www.evil.test**",
    "***www.evil.test***",
    "___www.evil.test/x___",
    "~~www.evil.test/x~~",
    "(www.evil.test)",
    "_evil.test_",
    "__evil.test/x__",
    "**_evil.test_**",
    "_https://evil.test/x_",
    "a_www.evil.test/x",
    "_voir www.evil.test_",
    "[votre espace](/\\evil.test/a)",
    "[votre espace](\\\\evil.test/a)"], ['blocked', 'on-your-blocklist']);
  all(["[_whois.com/whois/orange.fr_](https://whois.com/whois/orange.fr)",
    "[_localhost:3000/orange.fr_](http://localhost:3000/orange.fr)",
    "[[whois.com/orange.fr]](https://whois.com/orange.fr)",
    "mon_site.fr/_next/a_b"], ['no-signal', 'nothing-matched']);
  assert.deepEqual(seen("x@mon_site.fr _jean.dupont@orange.fr_ @_nom.fr [aide][1] [x] [ ]\n\n[1]: /aide"), []);
});

test('les liens Markdown par référence et à crochets doublés', () => {
  for (const message of ["[www.banque.example][1]\n\n[1]: https://autre.test/connexion",
    "[www.banque.example][1]\r\n\r\n[1]: <https://autre.test/connexion> \"titre\"\r\n",
    "[www.banque.example][]\n\n[www.banque.example]: https://autre.test",
    "[www.banque.example]\n\n[WWW.banque.example]: https://autre.test",
    "[1]: https://autre.test/connexion\n[1]: https://banque.example\n\n[www.banque.example][1]",
    "> [banque.example][A]\n>\n> [a]: https://autre.test",
    "[[www.banque.example]][1]\n\n[1]: https://autre.test/connexion",
    "[www.banque.example][1]: voir\n\n[1]: https://autre.test/connexion"]) {
    assert.deepEqual(seen(message)[0], ['autre.test', 'suspect', 'text-shows-another-site'], message);
  }
  all(["[[www.banque.example]](https://autre.test)",
    "[Voir [www.banque.example] ici](https://autre.test)",
    "[_www.banque.example_](https://autre.test)",
    "[__banque.example__](https://autre.test)",
    "[~~banque.example/a~~](https://autre.test)",
    "[a][www.banque.example](https://autre.test)"], ['suspect', 'text-shows-another-site']);
  // Docstring : le texte, l'étiquette définie et l'adresse affichée donnent chacun un résultat.
  assert.deepEqual(seen("[www.banque.example][1]\n\n[1]: https://autre.test/connexion").map((item) => item[0]), ['autre.test', 'www.banque.example', 'autre.test']);
  const honest = '[boutique.fr/orange.fr][1]\n\n[1]: https://boutique.fr/orange.fr';
  assert.ok(seen(honest).every((item) => item[1] === 'no-signal'));
  assert.equal(seen('[ici][1]\n\n[1]: https://evil.test')[0][1], 'blocked');
});

test('limites du Markdown', () => {
  for (const text of ['a'.repeat(501) + ' www.banque.example', '[[[www.banque.example]]]', 'www.ban*qu*e.example']) {
    const found = seen(`[${text}](https://autre.test)`).map((item) => item.join(' '));
    assert.ok(found.includes('autre.test no-signal nothing-matched'), text);
  }
});

test('production : hôte très long sous un texte', () => {
  assert.deepEqual(seen(`[ici](${'www.'.repeat(499)})`), [[null, 'unreadable', 'not-a-readable-address']]);
  const refs = `\n[1]: https://${'a.'.repeat(240)}test\n${'[a.fr][1]'.repeat(1900)}`;
  const start = Date.now();
  assert.equal(seen(refs)[0][1], 'suspect');
  assert.ok(Date.now() - start < 30000);
});

test('les faux signalements annoncés', () => {
  all(['[www.boutique.example](https://clic.lettre.test/t/1)', '[ASP.NET](https://learn.microsoft.com/)',
    '[our review of orange.fr](https://avis.example/42)', '[boutique.fr](https://boutique.com/)'],
    ['suspect', 'text-shows-another-site']);
  all(['voir README.md'], ['no-signal', 'nothing-matched']);
});

test('les limites annoncées', () => {
  all(['https://evil.testmerci', 'https://ok.example/https://evil.test', 'https://ok.example/r?to=https%3A%2F%2Fautre.test', 'https://ok.example/r#//autre.test/p',
    'https://bit.ly/abc', 'http://192.0.2.1/a', '[bank.shop](https://autre.test/)'], ['no-signal', 'nothing-matched']);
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
  for (const piece of ['[a]', '[[a]', '[a[b', '_', '_a.', '\n[1]: a', 'a.', 'a-', '[', '[a](', 'a/', '[a/a.fr](https://a.fr)', '[a](https://a', '<a ', '<a href="x">', 'www.', 'http://', 'a@', 'https://a.test ', '%', '(']) {
    checkMessage(piece.repeat(MAX_MESSAGE).slice(0, MAX_MESSAGE), BLOCKED);
  }
  assert.ok(Date.now() - start < 30000);
});
