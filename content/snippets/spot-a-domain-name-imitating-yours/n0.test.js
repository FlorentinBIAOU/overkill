import test from 'node:test';
import assert from 'node:assert/strict';

import { MAX_HOST, MAX_INPUT, MAX_LABEL, MIN_FUZZY, checkDomain, fold, hostOf, oneChange } from './n0.js';

// Tous les domaines sont fictifs, sous des suffixes réservés.
const A_MOI = ['banque-dupont.example', 'axa.example'];

const avis = (adresse, aMoi = A_MOI) => {
  const rendu = checkDomain(adresse, aMoi);
  return [rendu.decision, rendu.reason, rendu.of];
};
const suspect = (adresse, raison, of = 'banque-dupont.example') =>
  assert.deepEqual(avis(adresse), ['suspect', raison, of], adresse);
const rien = (adresse) => assert.deepEqual(avis(adresse), ['no-signal', 'nothing-matched', null], adresse);

test('point de rupture : une autre lettre et un mot ajouté ne déclenchent rien', () => {
  rien('banqve-dupont-securite.test');
  suspect('banque-dupont-securite.test', 'contains-your-name');
  suspect('banqve-dupont.test', 'one-change-away');
});

test('deux changements à la fois ne déclenchent rien', () => {
  for (const adresse of ['bq-dupont.test', 'dupont-banque.test', 'banque.dupont.test', 'banque-clupont.test']) rien(adresse);
  assert.equal(avis('paypai-login.test', ['paypal.example'])[0], 'no-signal');
});

test('votre domaine et ses sous-domaines sont les vôtres', () => {
  for (const adresse of ['banque-dupont.example', 'https://www.banque-dupont.example/connexion',
    'service@banque-dupont.example', 'www.banque-dupont.example.']) {
    assert.deepEqual(avis(adresse), ['yours', 'your-domain', 'banque-dupont.example'], adresse);
  }
});

test('les quatre signaux', () => {
  suspect('banque-dupont.test', 'same-name');
  suspect('http://banque-dupont.example.compte-verif.test/x', 'same-name');
  suspect('banquedupont.test', 'same-once-folded');
  suspect('banqve-dupont.test', 'one-change-away');
  suspect('banque-dupont-immobilier.test', 'contains-your-name');
});

test("les quatre changements d'une lettre", () => {
  for (const nom of ['banque-duponts.test', 'banque-dupon.test', 'banque-dupond.test', 'banque-dupnot.test']) {
    suspect(nom, 'one-change-away');
  }
  assert.ok(!oneChange('banque', 'banque') && !oneChange('banque', 'bnaqeu'));
  assert.ok(oneChange('ab', 'ba') && oneChange('', 'a') && !oneChange('', 'ab'));
});

test('les caractères sosies sont rabattus, y compris en punycode', () => {
  const cyrillique = 'b\u{430}nqu\u{435}-dupont';
  const puny = new URL(`http://${cyrillique}.test`).hostname;
  assert.ok(puny.startsWith('xn--'));
  for (const adresse of [`${cyrillique}.test`, puny, 'banque-dup0nt.test', 'banque-dûpont.test']) {
    suspect(adresse, 'same-once-folded');
  }
  assert.equal(checkDomain(puny, A_MOI).host, `${cyrillique}.test`);
  assert.equal(fold('rnodern'), 'modem');
  assert.equal(fold('vvvv'), 'ww');
});

test('un seul caractère absent de la table reste à une lettre, deux passent', () => {
  const armenien = '\u{585}';
  suspect(`banque-dup${armenien}nt.test`, 'one-change-away');
  rien(`banque-d${armenien}${armenien}ont.test`);
});

test('sous cinq lettres, le nom entier entre traits d\'union seulement', () => {
  assert.equal(MIN_FUZZY, 5);
  assert.deepEqual(avis('axa-assurance.test'), ['suspect', 'contains-your-name', 'axa.example']);
  assert.deepEqual(avis('axa.test'), ['suspect', 'same-name', 'axa.example']);
  rien('axe.test');
  rien('taxation.test');
  assert.equal(avis('abce.test', ['abcd.example'])[0], 'no-signal');
  assert.equal(avis('abcdf.test', ['abcde.example'])[1], 'one-change-away');
});

test('un voisin honnête à une lettre est signalé comme un fraudeur', () => {
  assert.equal(avis('boulangerie-marlin.test', ['boulangerie-martin.example'])[1], 'one-change-away');
});

test('un domaine que vous oubliez de donner est signalé', () => {
  suspect('banque-dupont.test', 'same-name');
  assert.equal(avis('banque-dupont.test', [...A_MOI, 'banque-dupont.test'])[0], 'yours');
});

test("ce qui précède l'arobase n'est pas le site", () => {
  const rendu = checkDomain('https://banque-dupont.example@evil.test/', A_MOI);
  assert.deepEqual([rendu.host, rendu.decision], ['evil.test', 'no-signal']);
  assert.equal(hostOf('https://evil.test\\@banque-dupont.example'), 'evil.test');
  assert.equal(hostOf('https://mailer.test/?u=banque-dupont.example'), 'mailer.test');
  assert.equal(hostOf('Service <alerte@banque-dupont.test>'), 'banque-dupont.test');
  assert.equal(hostOf('banque-dupont.test:443'), 'banque-dupont.test');
  assert.equal(hostOf('evil.test/?u=https://banque-dupont.example'), 'evil.test');
  assert.equal(hostOf('evil.test/<banque-dupont.example>'), 'evil.test');
  assert.equal(hostOf('mailto:alerte@banque-dupont.test'), 'banque-dupont.test');
});

test('le nom affiché ne fait pas passer une adresse pour la vôtre', () => {
  for (const adresse of ['banque-dupont.example/support <alerte@evil.test>', 'banque-dupont.example <alerte@evil.test>',
    '"banque-dupont.example/aide" <alerte@evil.test>', 'banque-dupont.example/?a=b#c <alerte@evil.test>']) {
    assert.equal(hostOf(adresse), 'evil.test', adresse);
    rien(adresse);
  }
  suspect('Service A/B <alerte@banque-dupont.test>', 'same-name');
  assert.equal(hostOf('from=<alerte@banque-dupont.test>'), 'banque-dupont.test');
  assert.equal(hostOf('<https://evil.test/aide>'), 'evil.test');
  assert.equal(avis('Service A/B <alerte@banque-dupont.example>')[0], 'yours');
});

test('deux adresses dans un texte sont illisibles', () => {
  for (const adresse of ['https://banque-dupont.example/aide <alerte@evil.test>', 'https://evil.test/ <a@banque-dupont.example>',
    'banque-dupont.example/<alerte@evil.test>', 'banque-dupont.example/support <evil.test>',
    'banque-dupont.example/support <alerte@evil.test> (aide)', 'banque-dupont.example/x alerte@evil.test',
    'banque-dupont.example/support@evil.test', '<banque-dupont.example/support@evil.test>',
    'alerte@evil.test, aide@banque-dupont.example', 'alerte@evil.test,aide@banque-dupont.example',
    '<alerte@evil.test>, <aide@banque-dupont.example>', 'evil.test?u=<a@banque-dupont.example>']) {
    assert.deepEqual(avis(adresse), ['unreadable', 'not-a-host-name', null], adresse);
  }
  // Témoins : un « @ » dans le chemin d'un lien n'en fait pas une adresse électronique.
  assert.equal(hostOf('https://evil.test/?mail=aide@banque-dupont.example'), 'evil.test');
  assert.equal(hostOf('evil.test/@banque'), 'evil.test');
  assert.equal(hostOf('evil.test?<banque-dupont.example>'), 'evil.test');
});

test('un nom contenu dans un mot ordinaire est signalé', () => {
  assert.equal(avis('sous-marine.test', ['marin.example'])[1], 'contains-your-name');
});

test("production : ce qui n'est pas un nom d'hôte est dit", () => {
  for (const adresse of ['', '   ', 'localhost', 'a..test', '.test', 'deux mots.test', 'xn--.test',
    'xn--99999999.test', 'xn--é.test', '🐈.test', '[::1]', null, 4, undefined, {}]) {
    assert.deepEqual(checkDomain(adresse, A_MOI),
      { host: null, decision: 'unreadable', reason: 'not-a-host-name', of: null }, String(adresse));
  }
});

test('production : encodage inattendu', () => {
  const pleineChasse = Array.from('banque-dupont.test', (c) => String.fromCodePoint(c.codePointAt(0) + 0xfee0)).join('');
  for (const adresse of ['BANQUE-DUPONT.TEST', '\u{feff}banque-dupont.test', 'banque-du\u{200b}pont.test',
    'banque-du\u{ad}pont.test', '\u{a0}banque-dupont.test ', 'banque-dupont。test', pleineChasse]) {
    suspect(adresse, 'same-name');
  }
  const compose = 'café-dupont.test';
  assert.equal(hostOf(compose.normalize('NFD')), compose);
});

test('production : valeurs aux limites', () => {
  const etiquette = 'a'.repeat(MAX_LABEL);
  assert.ok(hostOf(`${etiquette}.test`));
  assert.equal(hostOf(`a${etiquette}.test`), null);
  const hote = [etiquette, etiquette, etiquette, 'a'.repeat(MAX_HOST - 3 * MAX_LABEL - 3)].join('.');
  assert.equal(hote.length, MAX_HOST);
  assert.equal(hostOf(hote), hote);
  assert.equal(hostOf(`a${hote}`), null);
  const adresse = `a.test/${'x'.repeat(MAX_INPUT - 7)}`;
  assert.equal(hostOf(adresse), 'a.test');
  assert.equal(hostOf(`${adresse}x`), null);
});

test('production : entrées énormes et hostiles', () => {
  const debut = performance.now();
  for (const adresse of ['a'.repeat(1_000_000), '.'.repeat(1_000_000), '@'.repeat(MAX_INPUT),
    `${'.'.repeat(MAX_INPUT - 1)}a`, 'a.'.repeat(MAX_INPUT / 2), ' <'.repeat(MAX_INPUT / 2),
    `a/@${'.'.repeat(MAX_INPUT - 3)}`, '<@'.repeat(MAX_INPUT / 2), `a/${'@a.'.repeat(682)}`]) {
    assert.equal(checkDomain(adresse, A_MOI).decision, 'unreadable');
  }
  const beaucoup = Array.from({ length: 5000 }, (_, i) => `societe-numero-${i}.example`);
  assert.equal(avis(Array(4).fill('b'.repeat(60)).join('.'), beaucoup)[0], 'no-signal');
  assert.ok(performance.now() - debut < 60_000);
});

test('production : une liste de domaines mal formée lève', () => {
  for (const aMoi of ['banque-dupont.example', [], ['localhost'], ['www.banque-dupont.example'], [null]]) {
    assert.throws(() => checkDomain('banque-dupont.test', aMoi), /registered domains, without www/);
  }
});

test("production : une adresse illisible n'arrête pas les suivantes", () => {
  const lot = ['banque-dupont.test', '???', null, 'evil.test'];
  assert.deepEqual(lot.map((a) => avis(a)[0]), ['suspect', 'unreadable', 'unreadable', 'no-signal']);
});

test("production : un punycode qu'aucun registre n'accepterait est illisible", () => {
  // « ℌℌ » et « ａｂｃ » en pleine chasse, encodés.
  for (const puny of ['xn--c2ga', 'xn--mi7ccd']) assert.equal(hostOf(`${puny}.test`), null, puny);
});
