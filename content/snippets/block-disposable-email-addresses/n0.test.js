// Tests de N0 : écarter les adresses jetables avec une liste datée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { disposableEmailBlocklistSet, isDisposableEmail } from 'disposable-email-domains-js';

import { ALIAS_DOMAINS, MAX_ADDRESS, checkDisposable, loadList } from './n0.js';

const LISTE = new Set(['yopmail.com', 'mailinator.com', 'jetable.org']);
const publique = disposableEmailBlocklistSet();
const controle = (adresse, liste = LISTE, options) =>
  checkDisposable(adresse, liste, '2026-12-15', '2026-12-22', options);
const paire = (r) => [r.verdict, r.reason];

test('point de rupture : un domaine absent de la liste passe', () => {
  assert.deepEqual(paire(controle('essai@boite-neuve.example', publique)), ['not_listed', 'absent from the list']);
  assert.equal(controle('essai@example.com', publique).verdict, 'not_listed');
  // Témoin : un service répertorié est refusé.
  assert.deepEqual(paire(controle('essai@yopmail.com', publique)), ['disposable', 'listed as disposable']);
});

test('un sous-domaine est refusé, et le paquet le refuse aussi', () => {
  assert.equal(publique.has('boite.yopmail.com'), false);
  assert.equal(controle('essai@boite.yopmail.com', publique).matched, 'yopmail.com');
  assert.equal(isDisposableEmail('essai@boite.yopmail.com'), true);
  assert.equal(controle('essai@pasyopmail.com').verdict, 'not_listed');
});

test('le contrôle tout fait répond « non jetable » à ce qu’il ne sait pas lire', () => {
  assert.equal(isDisposableEmail('essai@yopmail.com'), true);
  assert.equal(isDisposableEmail('Essai <essai@yopmail.com>'), false);
  assert.equal(isDisposableEmail('essai@yopmail.com.'), false);
  assert.equal(controle('Essai <essai@yopmail.com>', publique).verdict, 'not_checked');
  assert.equal(controle('essai@yopmail.com.', publique).verdict, 'disposable');
});

test('les alias ne sont pas refusés, même si la liste les contient', () => {
  for (const domaine of ALIAS_DOMAINS) {
    assert.equal(publique.has(domaine), false, domaine);
    assert.deepEqual(paire(controle(`alias-exemple@${domaine}`, new Set([domaine]))),
      ['not_listed', 'domain of a known alias service']);
  }
  assert.equal(controle('alias-exemple@boite.mozmail.com').matched, 'mozmail.com');
  assert.equal(controle('essai+boutique@example.org').verdict, 'not_listed');
});

test('vos exceptions passent avant la liste', () => {
  assert.deepEqual(paire(controle('essai@equipe.mailinator.com', LISTE, { allowed: ['Mailinator.com'] })),
    ['not_listed', 'allowed by your exceptions']);
});

test('ce qui n’est pas contrôlé le dit', () => {
  const nom = 'the part after the @ is not a domain name';
  const ascii = 'the domain is not written in ASCII';
  for (const [entree, raison] of [
    [null, 'not a text value'],
    ['', 'not exactly one @'],
    ['essai@yopmail.com, essai@example.com', 'not exactly one @'],
    ['@yopmail.com', 'nothing before the @'],
    ['essai@jétable.example', ascii],
    ['essai@yopmail.com\u{200b}', ascii],
    ['essai@yopmail.com\u{a0}', ascii],
    ['Essai <essai@yopmail.com>', nom],
    ['essai@yopmail', nom],
    ['essai@[192.0.2.1]', nom],
    ['essai@192.0.2.1', nom],
    ['essai@yopmail..com', nom],
    [`${'a'.repeat(1_000_000)}@yopmail.com`, 'longer than an address can be'],
  ]) assert.deepEqual(paire(controle(entree)), ['not_checked', raison], String(entree).slice(0, 60));
});

test('production : entrée banale, casse, blancs, point final', () => {
  for (const adresse of ['  Essai@YOPMAIL.COM \r\n', 'essai@yopmail.com.', 'prénom.nom@yopmail.com']) {
    assert.equal(controle(adresse).verdict, 'disposable', adresse);
  }
});

test('une liste vide ne dit pas « non listé »', () => {
  assert.deepEqual(paire(controle('essai@yopmail.com', new Set())), ['not_checked', 'the list is empty']);
});

test('la date de la liste est rendue et la liste périmée signalée', () => {
  const age = (du, options) => {
    const r = checkDisposable('essai@yopmail.com', LISTE, du, '2026-12-22', options);
    assert.equal(r.verdict, 'disposable');
    return [r.list_age_days, r.stale];
  };
  assert.deepEqual(age('2026-12-22'), [0, false]);
  assert.deepEqual(age('2026-11-22'), [30, false]);
  assert.deepEqual(age('2026-11-21'), [31, true]);
  assert.deepEqual(age('2026-12-23'), [-1, true]);
  assert.deepEqual(age('2026-12-15', { maxAgeDays: 6 }), [7, true]);
  for (const faux of ['22/12/2026', '2026-02-30', '']) assert.throws(() => age(faux));
});

test('le chargement lit la liste et refuse une page d’erreur', () => {
  assert.deepEqual(loadList('\u{feff}Yopmail.com\r\n# commentaire\r\n\r\njetable.org\n'),
    new Set(['yopmail.com', 'jetable.org']));
  assert.equal(loadList('').size, 0);
  assert.equal(loadList('yopmail.com\njetable.or').size, 2); // fichier tronqué : accepté
  for (const faux of ['404: Not Found', '<!doctype html>', '["yopmail.com"]']) {
    assert.throws(() => loadList(faux), /line 1 of the list is not a domain name/);
  }
  assert.equal(loadList([...publique].join('\n')).size, publique.size);
});

test('production : valeurs aux limites', () => {
  const base = '@yopmail.com';
  assert.equal(controle('a'.repeat(MAX_ADDRESS - base.length) + base).verdict, 'disposable');
  assert.equal(controle('a'.repeat(MAX_ADDRESS - base.length + 1) + base).verdict, 'not_checked');
  // La longueur se compte en caractères : un emoji compte pour un, comme en Python.
  assert.equal(controle('😀'.repeat(MAX_ADDRESS - base.length) + base).verdict, 'disposable');
  assert.equal(controle('😀'.repeat(MAX_ADDRESS - base.length + 1) + base).verdict, 'not_checked');
});

test('production : entrées très grandes et hostiles', () => {
  const debut = performance.now();
  for (const enorme of ['@'.repeat(1_000_000), `${' '.repeat(500_000)}x${' '.repeat(500_000)}`, `a@${'a.'.repeat(500_000)}`]) {
    assert.equal(controle(enorme).verdict, 'not_checked');
  }
  for (let i = 0; i < 10_000; i += 1) assert.equal(controle(`essai${i}@yopmail.com`, publique).verdict, 'disposable');
  assert.ok(performance.now() - debut < 10_000);
});
