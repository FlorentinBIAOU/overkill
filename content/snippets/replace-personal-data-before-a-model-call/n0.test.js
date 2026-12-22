/** Le niveau N0, jumeau de n0.test.py. Toutes les personnes, adresses et numéros sont fictifs. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { putBack, swapOut } from './n0.js';

const SOURCE = readFileSync(new URL('./n0.js', import.meta.url), 'utf8');
const RECORD = { 'Claire Fontaine': 'PERSON', '12 rue des Lilas, 69002 Lyon': 'ADDRESS' };

test("point de rupture : un nom que vous n'avez pas fourni part en clair", () => {
  const text = "Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, Claire Fontaine";
  const [safe, vault] = swapOut(text, RECORD);
  assert.equal(safe, "Bonjour, je vous écris pour ma fille Léa, qui n'a pas reçu son colis. Cordialement, [PERSON_1]");
  assert.deepEqual(vault, { '[PERSON_1]': 'Claire Fontaine' });
  const english = 'Hello, I am writing about my daughter Lea, whose parcel never came. Regards, Claire Fontaine';
  assert.equal(swapOut(english, RECORD)[0], 'Hello, I am writing about my daughter Lea, whose parcel never came. Regards, [PERSON_1]');
});

test('point de rupture : ce que la docstring dit ne pas voir', () => {
  const text = 'Née le 12 mars 1984, diabétique, au 3 rue du Port, pseudo clairefontaine84 ou claire_fontaine, Mme Fontayne';
  assert.deepEqual(swapOut(text, RECORD), [text, {}]);
});

test("l'aller-retour est exact", () => {
  const text = 'Claire Fontaine, 06 12 34 56 78, claire@example.org, FR76 3000 6000 0112 3456 7890 189, 12 rue des Lilas 69002 Lyon.';
  const [safe, vault] = swapOut(text, RECORD);
  assert.equal(safe, '[PERSON_1], [PHONE_1], [EMAIL_1], [IBAN_1], [ADDRESS_1].');
  assert.deepEqual(putBack(safe, vault), { text, missing: [], unknown: [] });
});

test('production : les écritures ordinaires sont reconnues', () => {
  for (const [written, kind] of Object.entries({
    '06 12 34 56 78': 'PHONE', '06.12.34.56.78': 'PHONE', '0612345678': 'PHONE', '+33 (0)6 12 34 56 78': 'PHONE',
    '+32 470 12 34 56': 'PHONE', '079 123 45 67': 'PHONE', '07700 900123': 'PHONE', '(415) 555-0123': 'PHONE',
    '06\u{a0}12\u{a0}34\u{a0}56\u{a0}78': 'PHONE', '06\u{200d}12\u{200d}34\u{200d}56\u{200d}78': 'PHONE',
    '０６ １２ ３４ ５６ ７８': 'PHONE', fr7630006000011234567890189: 'IBAN', '2 85 05 78 006 084 36': 'NUMBER',
    '4111 1111 1111 1111': 'NUMBER', 'jean.du-pont+colis@exemple.fr': 'EMAIL',
  })) {
    const text = `voici ${written} merci`;
    const [safe, vault] = swapOut(text);
    assert.equal(safe, `voici [${kind}_1] merci`, written);
    assert.equal(putBack(safe, vault).text, text);
  }
});

test("une date suivie d'une heure n'est pas un téléphone", () => {
  for (const text of ['le 01/02/2026 14:30', 'le 01.02.2026 14:30', 'le 01-02-2026 à 9 h', 'le 2026-02-01 14:30', 'le 2026-02-01 14 h', 'facture 2026-0417 de 12,50 euros']) {
    assert.deepEqual(swapOut(text), [text, {}]);
  }
});

test('un nom connu est reconnu sous ses écritures et chacune a son jeton', () => {
  const text = 'CLAIRE FONTAINE, claire  fontaine, Mme Fontaine, Fontaine Claire';
  const [safe, vault] = swapOut(text, RECORD);
  assert.equal(safe, '[PERSON_1], [PERSON_2], Mme [PERSON_3], [PERSON_3] [PERSON_4]');
  assert.equal(putBack(safe, vault).text, text);
  for (const written of ['Léa', 'Le\u{301}a', 'LÉA']) {
    const [out, kept] = swapOut(`ma fille ${written}.`, { Lea: 'PERSON' });
    assert.equal(out, 'ma fille [PERSON_1].');
    assert.equal(putBack(out, kept).text, `ma fille ${written}.`);
  }
});

test('une liste de prénoms remplace aussi les mots ordinaires', () => {
  assert.equal(swapOut('une pierre rose chez Ramel', { Pierre: 'PERSON', Rose: 'PERSON' })[0], 'une [PERSON_1] [PERSON_2] chez Ramel');
});

test('un nom court fourni est remplacé partout', () => {
  for (const [text, name, expected] of [
    ['Bonjour, ici M. Li, merci de rappeler Mme Li.', 'Wei Li', 'Bonjour, ici M. [PERSON_1], merci de rappeler Mme [PERSON_1].'],
    ['Mme Ng a appelé. Jo Ng rappellera.', 'Jo Ng', 'Mme [PERSON_1] a appelé. [PERSON_2] rappellera.'],
    ['Message de M. Van, à rappeler', 'Thi Van', 'Message de M. [PERSON_1], à rappeler'],
    ['merci de rappeler mme li', 'Wei Li', 'merci de rappeler mme [PERSON_1]'],
    ["MME VAN, Mr Li's order", 'Li Van', "MME [PERSON_1], Mr [PERSON_2]'s order"],
    ['Mme Fontaine et Mme Petit', 'Mme Fontaine', '[PERSON_1] et Mme Petit'],
  ]) {
    const [safe, vault] = swapOut(text, { [name]: 'PERSON' });
    assert.equal(safe, expected);
    assert.equal(putBack(safe, vault).text, text);
  }
});

test("les deux limites d'un mot cherché seul", () => {
  const known = { 'K. Benali': 'PERSON', 'Thi Van': 'PERSON' };
  assert.deepEqual(swapOut('K a appelé m. van ce matin', known), ['K a appelé m. van ce matin', {}]);
  assert.equal(swapOut('K. Benali a appelé M. Van', known)[0], '[PERSON_1] a appelé M. [PERSON_2]');
});

test('neuf chiffres ou plus sont remplacés', () => {
  for (const [text, expected] of [
    ['My SSN is 123-45-6789, call me back.', 'My SSN is [NUMBER_1], call me back.'],
    ['My SSN is 123 45 6789 or 123456789.', 'My SSN is [NUMBER_1] or [NUMBER_2].'],
    ['Mon numéro de sécu : 1 85 05 2A 006 084 36', 'Mon numéro de sécu : [NUMBER_1]'],
    ['Mon numéro de sécu : 185052b00608436', 'Mon numéro de sécu : [NUMBER_1]'],
    ['Mon numéro de sécu : 1 85 05 78 006 084', 'Mon numéro de sécu : [NUMBER_1]'],
    ['4155550123, 6 12 34 56 78, 612 345 678', '[NUMBER_1], [NUMBER_2], [NUMBER_3]'],
    ['né le 01-02-1985 1 85 05 78 006 084', 'né le 01-[NUMBER_1]'],
    ['facture 20260417, 69002 Lyon', 'facture 20260417, 69002 Lyon'],
  ]) {
    const [safe, vault] = swapOut(text);
    assert.equal(safe, expected);
    assert.equal(putBack(safe, vault).text, text);
  }
});

test('production : une étiquette illisible est refusée', () => {
  const [safe, vault] = swapOut('Client Acme', { Acme: 'company' });
  assert.equal(safe, 'Client [COMPANY_1]');
  assert.equal(putBack(safe, vault).text, 'Client Acme');
  assert.equal(swapOut('Mme Fontaine', { 'Claire Fontaine': 'person' })[0], 'Mme [PERSON_1]');
  for (const kind of ['CUSTOMER_ID', 'SOCIÉTÉ', 'FULL NAME', '']) {
    assert.throws(() => swapOut('Client Acme', { Acme: kind }), { name: 'TypeError', message: `kind '${kind}': letters A to Z only` });
  }
});

test('un faux positif revient exactement', () => {
  const text = 'la commande 0123 4567 8901 et une eau claire';
  const [safe, vault] = swapOut(text, RECORD);
  assert.equal(safe, 'la commande [PHONE_1] et une eau [PERSON_1]');
  assert.equal(putBack(safe, vault).text, text);
});

test("les petits mots d'un nom ne sont pas cherchés seuls", () => {
  assert.deepEqual(swapOut('le prix des fleurs', { 'Marie des Rosiers': 'PERSON' }), ['le prix des fleurs', {}]);
  assert.deepEqual(swapOut('la rue est barrée', RECORD), ['la rue est barrée', {}]);
});

test("un nom ne casse pas l'adresse électronique qui le contient", () => {
  assert.equal(swapOut('claire.fontaine@example.org', RECORD)[0], '[EMAIL_1]');
});

test("les jetons restent stables d'un tour à l'autre", () => {
  const [, vault] = swapOut('Claire Fontaine appelle le 06 12 34 56 78', RECORD);
  const [second, later] = swapOut('rappelez le 06 12 34 56 78 ou le 06 00 00 00 00', RECORD, vault);
  assert.equal(second, 'rappelez le [PHONE_1] ou le [PHONE_2]');
  assert.deepEqual(later, { ...vault, '[PHONE_2]': '06 00 00 00 00' });
  assert.equal(Object.keys(vault).length, 2);
});

test("un coffre partagé révélerait le nom d'un autre", () => {
  const [, vault] = swapOut('Claire Fontaine', RECORD);
  assert.equal(putBack('[PERSON_1]', vault).text, 'Claire Fontaine');
  assert.deepEqual(putBack('[PERSON_1]', {}), { text: '[PERSON_1]', missing: [], unknown: ['[PERSON_1]'] });
});

test("production : un jeton tapé par l'auteur n'est pas confondu", () => {
  const text = '[PERSON_1] et [person_2] sont écrits par Claire Fontaine';
  const [safe, vault] = swapOut(text, RECORD);
  assert.equal(safe, '[PERSON_1] et [person_2] sont écrits par [PERSON_3]');
  assert.deepEqual(putBack(safe, vault), { text, missing: [], unknown: ['[PERSON_1]', '[PERSON_2]'] });
});

test('les jetons abîmés par le modèle sont relus ou signalés', () => {
  const vault = { '[PERSON_1]': 'Léa', '[PERSON_10]': 'Noé', '[PHONE_1]': '06' };
  assert.deepEqual(putBack('\\[PERSON\\_1\\], [person_10], [PERSONNE_1]', vault), {
    text: 'Léa, Noé, [PERSONNE_1]', missing: ['[PHONE_1]'], unknown: ['[PERSONNE_1]'],
  });
});

test("production : une valeur remise n'est pas relue comme un jeton", () => {
  const vault = { '[ADDRESS_1]': '[PERSON_1] \\1 $&', '[PERSON_1]': 'Léa' };
  assert.equal(putBack('[ADDRESS_1]', vault).text, '[PERSON_1] \\1 $&');
});

test('production : entrée vide', () => {
  assert.deepEqual(swapOut(''), ['', {}]);
  assert.deepEqual(swapOut('', { '': 'PERSON', '-': 'PERSON' }), ['', {}]);
  assert.deepEqual(putBack('', {}), { text: '', missing: [], unknown: [] });
});

for (const [name, text] of [['lettres', 'a'.repeat(200_000)], ['zéros', '0 '.repeat(100_000)], ['crochets', '['.repeat(200_000)],
  ['points', `${'a.b'.repeat(60_000)}@`], ['indicatifs', '+33 6 '.repeat(30_000)]]) {
  test(`production : une entrée hostile termine (${name})`, () => {
    const start = performance.now();
    const [safe, vault] = swapOut(text, RECORD);
    assert.equal(putBack(safe, vault).text, text);
    assert.ok(performance.now() - start < 30_000);
  });
}

test("production : une entrée énorme garde l'aller-retour", () => {
  const two = (n) => String(n).padStart(2, '0');
  const text = Array.from({ length: 5000 }, (_, i) => (
    `Claire Fontaine 06 12 ${two(Math.floor(i / 100))} ${two(i % 100)} 78 c${i}@example.org 🙂`)).join('\n');
  const start = performance.now();
  const [safe, vault] = swapOut(text, RECORD);
  assert.ok(performance.now() - start < 30_000);
  assert.equal(putBack(safe, vault).text, text);
  assert.equal(Object.keys(vault).length, 10_001);
});

test("n0 n'emploie aucune dépendance", () => {
  assert.doesNotMatch(SOURCE, /^import |import\(/m);
  assert.deepEqual(swapOut('Claire Fontaine', RECORD), swapOut('Claire Fontaine', RECORD));
});
