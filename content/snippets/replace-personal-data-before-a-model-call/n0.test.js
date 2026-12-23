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
  const text = 'Née le 12 mars 1984, diabétique, au 3 rue du Port, pseudo cfontaine84, Mme Fontayne';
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

test("deux coordonnées collées ou séparées d'un signe sont remplacées", () => {
  for (const [text, expected] of [
    ["Claire Fontaine - 06 12 34 56 78 / 04 72 10 20 30", "Claire Fontaine - [PHONE_1] / [PHONE_2]"],
    ["Tél. 06 12 34 56 78 - 04 72 10 20 30", "Tél. [PHONE_1] - [PHONE_2]"],
    ["06.12.34.56.78 / 04.72.10.20.30", "[PHONE_1] / [PHONE_2]"],
    ["06 12 34 56 78 ou 04 72 10 20 30", "[PHONE_1] ou [PHONE_2]"],
    ["04 72 10 20 30", "[PHONE_1]"],
    ["06 12 34 56 78 06 98 76 54 32 07 11 22 33 44", "[PHONE_1] [PHONE_2] [PHONE_3]"],
    ["06-12-34-56-78–04-72-10-20-30", "[PHONE_1]–[PHONE_2]"],
    ["+33612345678+33472102030", "[PHONE_1][PHONE_2]"],
    ["06 12 34 56 78/79", "[PHONE_1]"],
    ["02/123 45 67 - 0470/12 34 56", "[PHONE_1]"],
    ["(415) 555-0123 / 1-415-555-0199", "[PHONE_1] / [PHONE_2]"],
    ["a.b@example.org-paul@example.org", "[EMAIL_1]"],
    ["a.b@example.org+o'brien@example.org/li@example.org", "[EMAIL_1]/[EMAIL_2]"],
    ["paul@example.org06 12 34 56 78", "[EMAIL_1]"],
    ["06 12 34 56 78paul@example.org", "[EMAIL_1]"],
    ["FR76 3000 6000 0112 3456 7890 189 06 12 34 56 78", "[IBAN_1]"],
    ["NL91 ABNA 0417 1643 00 MT84 MALT 0110 0001 2345 MTLC AST0 01S", "[IBAN_1] [IBAN_2]"],
    ["FR14 2004 1010 0505 0001 3M02 606/GB29 NWBK 6016 1331 9268 19", "[IBAN_1]/[IBAN_2]"],
    ["FR76-3000-6000-0112-3456-7890-189_DE89 3704 0044 0532 0130 00", "[IBAN_1]_[IBAN_2]"],
    ["1 85 05 78 006 084 / 36 - 06 12 34 56 78", "[NUMBER_1] - [PHONE_1]"],
    ["06 12 34 56 78 - 1 85 05 2A 006 084 36", "[PHONE_1]"],
    ["1 85 05 2A 006 084 36 2 90 11 2B 112 683 05", "[NUMBER_1]"],
    ["4111 1111 1111 1111/123-45-6789", "[NUMBER_1]"],
    ["Claire06 12 34 56 78", "Claire[PHONE_1]"],
  ]) {
    const [safe, vault] = swapOut(text);
    assert.equal(safe, expected);
    assert.equal(putBack(safe, vault).text, text);
  }
});

test('dates, montants, références et plages ordinaires restent en place', () => {
  for (const text of [
    "le 01/02/2026 06:30 / 02/02/2026 07:30",
    "du 01-02-2026 01-03-2026",
    "du 01/02/2026 - 03/02/2026",
    "du 01/02/2026-03/02/2026",
    "du 01/02 - 01/03/2026",
    "01/02/26 - 03/02/26",
    "03/2026 - 04/2026",
    "2026-02-01/2026-02-15",
    "semaine 04 01/02/2026",
    "exercice 2024/2025 - 2025/2026",
    "factures 2026-0417 / 2026-0418",
    "commandes 1204567 / 1204568",
    "12 500,00 € - 15 000,00 €",
    "10 000 - 20 000 €",
    "69002 Lyon / 75011 Paris",
    "lots 0012-0045",
    "de 08h30 à 12h00 / 14:00-18:00",
    "pages 120-135, 140-152",
    "réf. AB-2041/B, version 2.14.3 / 2.15.0",
  ]) assert.deepEqual(swapOut(text), [text, {}]);
});

test('les restes en clair que la docstring annonce', () => {
  for (const [text, expected] of [
    ["06 12 34 56 78 ou 79", "[PHONE_1] ou 79"],
    ["claire/paul@example.org", "claire/[EMAIL_1]"],
    ["06\t12\t34\t56\t78", "06\t12\t34\t56\t78"],
    ["4111  1111  1111  1111", "4111  1111  1111  1111"],
    ["06,12,34,56,78", "06,12,34,56,78"],
    ["06 12 34\n56 78", "06 12 34\n56 78"],
    ["06 12 34\r\n56 78", "06 12 34\r\n56 78"],
    ["gb82west12345698765432", "gb82west[NUMBER_1]"],
    ["030 12 10 1985", "030 12 10 1985"],
    ["facture 2026-0417", "facture 2026-0417"],
  ]) assert.equal(swapOut(text)[0], expected);
  assert.equal(swapOut('Claire FontainePaul', RECORD)[0], '[PERSON_1] FontainePaul');
  assert.equal(swapOut('712 rue des Lilas, 69002 Lyon', RECORD)[0], '712 rue des Lilas, 69002 Lyon');
});

test('deux mille paires tirées au hasard ne laissent rien à moitié', () => {
  const shapes = [
    "0% ## ## ## ##", "0%.##.##.##.##", "0%########", "0%/##/##/##/##", "+33 % ## ## ## ##", "+33 (0)% ## ## ## ##", "0033%########",
    "+32 47# ## ## ##", "047#/## ## ##", "02/### ## ##", "079 ### ## ##", "020 #### ####", "+221 77 ### ## ##", "(4%#) ###-####", "4%#-###-####",
    "FR## #### #### #### #### #### ###", "FR############A########", "DE####################", "GB## WXYZ #### #### #### ##", "NL##ABCD##########",
    "MT## WXYZ #### #### ###W XYWX ##Z", "%# ## ## 57", "%#.##.##.57", "%# ### #57", "4## ## #57", "8### ##57", "1 8# 05 ## ### ### ##", "28#112B########", "2 9# 11 2A ### ### ##", "1 8# 05 ## ### ### / ##", "###-##-####",
    "4### #### #### ####", "5###############", "claire##@example.org", "o'brien.li@mail.example.org",
  ];
  const separators = ["", " ", "/", " / ", "-", " - ", "–", " – ", "—", ".", ", ", ";", " | ", "_", "+", "&", " : ", " (", "\n", "\r\n"];
  let seed = 2026;
  const draw = (size) => {
    seed = (seed * 48271) % 2147483647;
    return seed % size;
  };
  const value = () => shapes[draw(shapes.length)].replace(/[#%]/g, (sign) => (sign === '#' ? draw(10) : 1 + draw(9)));
  for (let i = 0; i < 2000; i += 1) {
    const [one, two] = [value(), value()];
    const separator = separators[draw(separators.length)];
    const text = `voir ${one}${separator}${two}, merci`;
    const [safe, vault] = swapOut(text);
    const rest = safe.replace(/\[[A-Z]+_\d\]/g, '');
    assert.ok(rest.startsWith('voir ') && rest.endsWith(', merci') && !/[\p{L}\p{N}]/u.test(rest.slice(5, -7)), `${text} => ${safe}`);
    assert.equal(putBack(safe, vault).text, text);
  }
});

test('production : les fins de ligne Windows ne changent rien', () => {
  const text = '06 12 34 56 78 / 04 72 10 20 30\n12 rue des Lilas,\n69002 Lyon\nClaire Fontaine\nle 01/02/2026\n';
  for (const written of [text, text.replaceAll('\n', '\r\n')]) {
    const [safe, vault] = swapOut(written, RECORD);
    assert.equal(safe.replaceAll('\r\n', '\n'), '[PHONE_1] / [PHONE_2]\n[ADDRESS_1]\n[PERSON_1]\nle 01/02/2026\n');
    assert.equal(putBack(safe, vault).text, written);
  }
});

test('un téléphone de huit chiffres groupés est remplacé', () => {
  for (const [text, expected] of [
    ["Bonjour, je suis à Lomé, rappelez-moi au 90 12 34 56. Merci", "Bonjour, je suis à Lomé, rappelez-moi au [PHONE_1]. Merci"],
    ["Tél. 76 12 34 56 (Bamako)", "Tél. [PHONE_1] (Bamako)"],
    ["Nom : Koffi. Note : 90 12 34 56, rappeler le soir", "Nom : Koffi. Note : [PHONE_1], rappeler le soir"],
    ["Notes: 20 12 34 56, call after 6pm", "Notes: [PHONE_1], call after 6pm"],
    ["Note : 90 12 34 56 est mon nouveau numéro", "Note : [PHONE_1] est mon nouveau numéro"],
    ["Tél : 70 12 34 56 / 78 65 43 21", "Tél : [PHONE_1] / [PHONE_2]"],
    ["Tunis : 20 123 456", "Tunis : [PHONE_1]"],
    ["My number is 20 12 34 56, I live in Copenhagen", "My number is [PHONE_1], I live in Copenhagen"],
    ["Call me on 8123 4567 tomorrow", "Call me on [PHONE_1] tomorrow"],
    ["+228 90 12 34 56", "[PHONE_1]"],
    ["Sénégal 77 123 45 67", "Sénégal [NUMBER_1]"],
    ["412 34 567, 34 10 1234, 90.12.34.56, 90-12-34-56", "[PHONE_1], [PHONE_2], [PHONE_3], [PHONE_4]"],
    ["70 12 34 56/57", "[PHONE_1]"],
    ["90 12 34 56 01/02/2026", "[PHONE_1] 01/02/2026"],
    ["70 12 34 56 06 12 34 56 78", "[PHONE_1] [PHONE_2]"],
    ["liste 12 15 09 18", "liste [PHONE_1]"],
    ["Notes : 12 14 09 17", "Notes : [PHONE_1]"],
    ["+228 90123456", "[PHONE_1]"],
  ]) {
    const [safe, vault] = swapOut(text);
    assert.equal(safe, expected);
    assert.equal(putBack(safe, vault).text, text);
  }
  for (const text of ["rappelez le 90123456", "99 123456", "2222-1234", "2012 3456", "20 123 000", "555 1234"]) assert.deepEqual(swapOut(text), [text, {}]);
  assert.equal(swapOut('rappelez le 90123456 ou le 2222-1234', { 90123456: 'PHONE', '2222-1234': 'PHONE' })[0], 'rappelez le [PHONE_1] ou le [PHONE_2]');
});

test('huit chiffres ordinaires restent en place', () => {
  for (const text of [
    "12 500 000 FCFA",
    "12 345 678 FCFA",
    "12 345 678,90 €",
    "12.345.678 €",
    "€12 345 678",
    "10 500 000 habitants",
    "budget 120 000 - 150 000 €",
    "scores 12 15 09 18",
    "Tailles 36 38 40 42",
    "21-19 18-21 21-15",
    "6-4 7-5 6-3",
    "12 03 26 09h30",
    "12 03 26 09:30",
    "3 March 2026 1430",
    "exercices 2024 2025",
    "articles 1240-1245",
    "10 20 30 40 %",
    "69002 Lyon 75011 Paris",
  ]) assert.deepEqual(swapOut(text), [text, {}]);
});

test('un nom turc est reconnu sans égard à la casse', () => {
  assert.equal(swapOut('ışık, ISIK et Işık', { Işık: 'PERSON' })[0], '[PERSON_1], [PERSON_2] et [PERSON_3]');
});

test('neuf chiffres ou plus sont remplacés', () => {
  for (const [text, expected] of [
    ['My SSN is 123-45-6789, call me back.', 'My SSN is [NUMBER_1], call me back.'],
    ['My SSN is 123 45 6789 or 123456789.', 'My SSN is [NUMBER_1] or [NUMBER_2].'],
    ['Mon numéro de sécu : 1 85 05 2A 006 084 36', 'Mon numéro de sécu : [NUMBER_1]'],
    ['Mon numéro de sécu : 185052b00608436', 'Mon numéro de sécu : [NUMBER_1]'],
    ['Mon numéro de sécu : 1 85 05 78 006 084', 'Mon numéro de sécu : [NUMBER_1]'],
    ['4155550123, 6 12 34 56 78, 612 345 678', '[NUMBER_1], [NUMBER_2], [NUMBER_3]'],
    ['né le 01-02-1985 1 85 05 78 006 084', 'né le 01-02-1985 [NUMBER_1]'],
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
  ['points', `${'a.b'.repeat(60_000)}@`], ['indicatifs', '+33 6 '.repeat(30_000)],
  ['adresses', 'a@b.c+'.repeat(40_000)], ['dates', '01/02/2026 '.repeat(20_000)], ['iban', 'FR76 3000 '.repeat(20_000)]]) {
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
