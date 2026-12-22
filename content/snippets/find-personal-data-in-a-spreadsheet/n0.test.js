import assert from 'node:assert/strict';
import { test } from 'node:test';
import { headerKinds, scanTable, valueKinds } from './n0.js';

const one = (header, ...cells) => scanTable([header], cells.map((cell) => [cell]))[0];
const found = (header, ...cells) => one(header, ...cells).findings.map((f) => [f.kind, f.source, f.cells]);
const kinds = (cell) => [...valueKinds(cell)].sort();

/** body, plus the last digit that makes the Luhn sum right. */
function luhn(body) {
  const total = [...body].reverse().map(Number).reduce((sum, d, i) => sum + (i % 2 ? d : d > 4 ? 2 * d - 9 : 2 * d), 0);
  return body + String((10 - (total % 10)) % 10);
}

test('point de rupture : des noms sous « Suivi par » ne sont pas signalés', () => {
  const column = one('Suivi par', 'Claire Fontaine', 'Karim Benali');
  assert.deepEqual(column.findings, []);
  assert.ok(column.header_only.includes('name'));
  assert.deepEqual(found('Nom', 'Claire Fontaine', 'Karim Benali'), [['name', 'header', 0]]);
});

test("ce qui n'est vu que par l'en-tête", () => {
  const column = one('Commentaire', 'allergie aux noix', 'née le 3 mai 1985', '12 rue des Lilas, Nantes');
  assert.deepEqual(column.findings, []);
  assert.deepEqual(column.header_only, ['name', 'address', 'birth date', 'identity document', 'health']);
  assert.deepEqual(found('Allergies', 'noix'), [['health', 'header', 0]]);
  assert.deepEqual(found('Date de naissance', '03/05/1985'), [['birth date', 'header', 0]]);
  assert.deepEqual(found('Adresse', '12 rue des Lilas'), [['address', 'header', 0]]);
  assert.deepEqual(found('N° passeport', '12AB34567'), [['identity document', 'header', 0]]);
});

test('les valeurs parlent sans en-tête', () => {
  assert.deepEqual(found('A', 'claire@example.org', 'payé'), [['email', 'values', 1]]);
  assert.deepEqual(found('B', '06 12 34 56 78', '+33 (0)6 12 34 56 78', '0470/12.34.56', '07700 900123'), [['phone', 'values', 4]]);
  assert.deepEqual(found('C', 'FR76 3000 6000 0112 3456 7890 189', 'fr76-3000-6000-0112-3456-7890-189'), [['iban', 'values', 2]]);
  assert.deepEqual(found('D', '2 85 05 78 006 084 41', '190017512345655'), [['social security number', 'values', 2]]);
  assert.deepEqual(found('E', '4111 1111 1111 1111'), [['payment card', 'values', 1]]);
  assert.deepEqual(found('F', '192.168.1.10'), [['ip address', 'values', 1]]);
});

test('un texte libre est lu au-dedans', () => {
  const cell = 'rappeler au 06 12 34 56 78 ou lea@example.com, IBAN DE89 3704 0044 0532 0130 00 merci';
  assert.deepEqual(kinds(cell), ['email', 'iban', 'phone']);
});

test('les clés de contrôle écartent les numéros faux', () => {
  assert.deepEqual(kinds('FR76 3000 6000 0112 3456 7890 188'), []);
  assert.deepEqual(kinds('4111 1111 1111 1112'), []);
  assert.deepEqual(kinds('2 85 05 78 006 084 42'), []);
  const key = String(97 - (1850519006084 % 97)).padStart(2, '0');
  assert.deepEqual(kinds('1 85 05 2A 006 084 ' + key), ['social security number']);
});

test('un numéro saisi comme nombre perd son zéro', () => {
  assert.deepEqual(found('Contact', 612345678), []);
  assert.deepEqual(found('Tél', 612345678), [['phone', 'header', 0]]);
});

test('les numéros nationaux sans zéro sont manqués', () => {
  for (const number of ['(555) 010-4477', '612 34 56 78', '333 123 4567']) assert.deepEqual(kinds(number), [], number);
});

test("la carte et l'IP acceptent des numéros qui n'en sont pas", () => {
  assert.deepEqual(found('N° commande', luhn('402600012345678')), [['payment card', 'values', 1]]);
  assert.deepEqual(found('N° commande', '2026-000123456788'), []);
  assert.deepEqual(found('Code-barres', '012345678905'), [['phone', 'values', 1]]);
  assert.deepEqual(found('Référence', '0012345678905'), [['phone', 'values', 1]]);
  assert.deepEqual(found('Version', '1.2.3.4'), [['ip address', 'values', 1]]);
});

test("un numéro masqué ou étranger n'est vu que par l'en-tête", () => {
  for (const [header, cell, kind] of [
    ['Social Security Number', '123-45-6789', 'social security number'], ['N° SS', '2850578006084', 'social security number'],
    ['Numéro de sécurité sociale', '2850578006084', 'social security number'],
    ['Credit card', '4111 **** **** 1111', 'payment card'], ['Numéro de carte', '4111 1111 1111 1112', 'payment card'],
    ['Bank account', 'FR76 **** 0189', 'iban'],
  ]) {
    assert.deepEqual(found(header, cell), [[kind, 'header', 0]], header);
    assert.deepEqual(found('Info', cell), [], cell);
  }
});

test("un SIRET n'est pas une carte", () => {
  const sirets = Array.from({ length: 2000 }, (_, i) => luhn(String(2000000000000 + i * 2499999973)));
  assert.deepEqual([...new Set(sirets.map((s) => s[0]))].sort(), ['2', '3', '4', '5', '6']);
  assert.ok(sirets.every((s) => s.length === 14));
  assert.deepEqual(found('Identifiant', ...sirets), []);
  assert.deepEqual(found('Identifiant', '380 129 866 46850', '30569309025904'), []);
  assert.deepEqual(found('Identifiant', '3056 930902 5904'), [['payment card', 'values', 1]]);
});

test('les cartes ordinaires', () => {
  const cards = ['4111-1111-1111-1111', '4111 1111 1111 1111 12/27', '5555 5555 5555 4444', '2223003122003222',
    '3782 822463 10005', '3530 1113 3330 0000', '6011111111111117', '4000000000000000006'];
  assert.deepEqual(found('A', ...cards), [['payment card', 'values', 8]]);
  assert.deepEqual(found('IMEI', '356938035643809'), []);
});

test("un nombre décimal ou une date n'est pas un téléphone", () => {
  assert.deepEqual(found('Taux', '0.3333333333', '0.6666666667', '0.1428571429'), []);
  assert.deepEqual(found('Taux', '0,3333333333', '1,0333333333', '12.0612345678', '-0.3333333333', '0.3333333333.'), []);
  assert.deepEqual(found('Ratio', '0.6666666666666666', `0.${luhn('541234567890123')}`), []);
  assert.deepEqual(found('Le', '01.02.2024 10:30', '01-02-2024 10:30', '2024-01-02 10:30'), []);
  const phones = ['06.12.34.56.78', '0.800.10.20.30', '00.33.6.12.34.56.78', 'Tél.0612345678', '+33.612345678', '06-12-34-56-78\r\n'];
  assert.deepEqual(found('A', ...phones), [['phone', 'values', 6]]);
});

test('une liste de prénoms signale aussi des produits', () => {
  const firstNames = new Set(['louis', 'victoria', 'billy', 'claire']);
  const products = ['Chaise Louis', 'Lampe Victoria', 'Étagère Billy'];
  assert.equal(products.filter((c) => c.toLowerCase().split(' ').some((w) => firstNames.has(w))).length, 3);
  assert.ok(!'Ramel'.toLowerCase().split(' ').some((w) => firstNames.has(w)));
});

test('les en-têtes ordinaires', () => {
  for (const header of ['Nom', 'NOM', 'Prénom', 'Nom/Prénom', 'nom_client', 'firstName', '\ufeffNom']) {
    assert.deepEqual(headerKinds(header), ['name'], header);
  }
  assert.deepEqual(headerKinds('Adresse e-mail'), ['email']);
  assert.deepEqual(headerKinds('Adresse IP'), ['ip address']);
  assert.deepEqual(headerKinds('N° Sécu'), ['social security number']);
  assert.deepEqual(headerKinds('Nom du produit'), []);
  for (const [headers, kind] of [
    [['social security number', 'social_security_number', 'SocialSecurityNumber', 'N°SS', 'Nº SS', 'N° INSEE', 'National Insurance number'], 'social security number'],
    [['payment card', 'Credit card number', 'N° carte', 'Carte bleue', 'N° CB', 'Debit card'], 'payment card'],
    [['birth date', 'Birthday', 'Né le', 'Né(e) le', 'Née le'], 'birth date'],
    [['address', 'Postal code'], 'address'], [['phone', 'N°Tel'], 'phone'],
    [['identity document', 'Carte d’identité', "Numéro de carte d'identité", 'ID card number'], 'identity document'],
    [['name'], 'name'], [['email'], 'email'], [['iban'], 'iban'], [['ip address'], 'ip address'], [['health'], 'health'],
  ]) for (const header of headers) assert.deepEqual(headerKinds(header), [kind], header);
  for (const header of ['HH:MM:SS', 'Code INSEE', 'N° de carte de fidélité', 'Loyalty card number', 'Social network', 'Carte grise']) {
    assert.deepEqual(headerKinds(header), [], header);
  }
  assert.deepEqual(headerKinds('Montant'), []);
});

test('production : entrée banale', () => {
  const rows = [['Claire Fontaine', 'claire@example.org', 'Boulogne-Billancourt', '12,500', 'payé']];
  const report = scanTable(['Nom', 'Courriel', 'Ville', 'Montant', 'Statut'], rows);
  assert.deepEqual(report.map((c) => c.findings.map((f) => f.kind)), [['name'], ['email'], [], [], []]);
});

test('production : entrée vide', () => {
  assert.deepEqual(scanTable([], []), []);
  assert.equal(scanTable(['A'], [])[0].filled, 0);
  assert.equal(one('A', '', null, '  ').filled, 0);
  assert.equal(scanTable(['A', 'B'], [['x']])[1].filled, 0);
});

test('production : encodage', () => {
  assert.deepEqual(kinds('06\u00a012\u00a034\u00a056\u00a078'), ['phone']);
  assert.deepEqual(kinds('cla\u200bire@example.org'), ['email']);
  assert.deepEqual(kinds('０６ １２ ３４ ５６ ７８'), ['phone']);
  assert.deepEqual(kinds('léa@exemple.fr'.normalize('NFD')), ['email']);
  assert.deepEqual(kinds('😀 claire@example.org'), ['email']);
});

test('production : valeurs aux limites', () => {
  assert.deepEqual(kinds('01234567'), []);
  assert.deepEqual(kinds('012345678'), ['phone']);
  assert.deepEqual(kinds('01/02/2024 10:30'), []);
});

test('production : grand volume et entrées hostiles', () => {
  const start = Date.now();
  const rows = Array(20000).fill(['Claire', 'claire@example.org', 'FR76 3000 6000 0112 3456 7890 189']);
  assert.equal(scanTable(['Nom', 'Mail', 'IBAN'], rows)[2].findings[0].cells, 20000);
  for (const text of ['a'.repeat(200000), '0 '.repeat(100000), '1-'.repeat(100000), 'a.'.repeat(100000) + '@', 'FR76 '.repeat(20000), 'a@'.repeat(50000), '4'.repeat(200000), `0.${'3'.repeat(200000)}`, `${'4111 '.repeat(40000)}x`]) {
    assert.deepEqual(kinds(text), []);
  }
  assert.deepEqual(kinds('0.3'.repeat(70000)), ['phone']);
  assert.ok(Date.now() - start < 60000);
});
