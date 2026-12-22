/** Tests de redact-a-pdf-so-it-cannot-be-read-back, N0. Les documents sont dans fixtures.mjs. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';

import {
  DRAW_IMAGE, IMAGE, LOCKED, NESTED, OUTLINED, OUTLINES, SIGNED, attachment, box, comment, form, pdf, pictures, revised, streams, text,
} from './fixtures.mjs';
import { RedactionError, redact } from './n0.js';

const NAME = 'Marie Durand';
// Mêmes largeurs de lettres en Helvetica (a et e) : seul le secret diffère.
const TWIN = 'Merie Durend';
const MAX_PAGES = 100;
const MAX_PIXELS = 10_000_000;

const letter = (name, amount = '12 500,00') => pdf(
  [text(40, 150, `Salaire de ${name} : ${amount} €`) + text(40, 120, 'Mme Durand signe.')],
  { info: `/Title(Dossier ${name})` },
);

const swap = (data, old, next) => Buffer.from(data.toString('latin1').replaceAll(old, next), 'latin1');

const open = (data) => getDocument({ data: new Uint8Array(data), verbosity: VerbosityLevel.ERRORS }).promise;

/** Le texte que rend un autre lecteur que celui de l'extrait. */
async function read(data) {
  const document = await open(data);
  let result = '';
  for (let n = 1; n <= document.numPages; n++) {
    const { items } = await (await document.getPage(n)).getTextContent();
    result += items.map((item) => item.str).join('');
  }
  return result.trim();
}

/** Le fichier contient-il ces mots, flux compressés ouverts ? */
const holds = (data, words) => [data, ...streams(data)].some((part) => part.includes(words));

async function samePicture(one, other, termsOne, termsOther) {
  const [a, b] = [await redact(one, termsOne), await redact(other, termsOther)];
  return Buffer.concat(pictures(a.pdf)).equals(Buffer.concat(pictures(b.pdf)));
}

test('les documents sont les mêmes dans les deux langages', () => {
  const all = Buffer.concat([letter(NAME), comment(NAME), form(NAME), attachment(NAME), NESTED, LOCKED, OUTLINED, SIGNED]);
  assert.equal(createHash('sha256').update(all).digest('hex'), 'a6ad54996036c521706acfc4efa6dfc47c1062201c91c1dadce7c46fe10465cc');
});

// ---------------------------------------------------------------- point de rupture

test('point de rupture : un nom écrit autrement reste lisible', async () => {
  const report = await redact(letter(NAME), [NAME]);
  assert.deepEqual([report.masked, report.missing, report.lookAt], [{ [NAME]: 1 }, [], []]);
  // L'autre ligne est restée dans l'image : la changer change l'image.
  const other = swap(letter(NAME), 'Mme Durand', 'Mme Durend');
  assert.equal(await samePicture(letter(NAME), other, [NAME], [NAME]), false);
  // Témoin : demander aussi « Durand » la noircit.
  assert.deepEqual((await redact(letter(NAME), [NAME, 'Durand'])).masked, { [NAME]: 1, Durand: 2 });
  assert.equal(await samePicture(letter(NAME), other, [NAME, 'Durand'], [NAME, 'Durend', 'Durand']), true);
});

test('point de rupture : un nom dans une image n’est pas lu, mais la page est signalée', async () => {
  const pages = [text(40, 150, NAME), text(40, 150, 'Signature :') + DRAW_IMAGE];
  const report = await redact(pdf(pages, { extra: [IMAGE] }), [NAME]);
  assert.deepEqual(report.masked, { [NAME]: 1 });
  assert.deepEqual(report.lookAt, [2]);
});

for (const [what, document] of [['un nom', OUTLINED], ['une signature', SIGNED]]) {
  test(`point de rupture : ${what} en tracés n’est pas lu, mais la page est signalée`, async () => {
    const report = await redact(document, [NAME]);
    assert.deepEqual([report.masked, report.missing, report.lookAt], [{ [NAME]: 1 }, [], [1]]);
  });
}

test('un titre en tracés reste dans l’image', async () => {
  const without = swap(OUTLINED, OUTLINES, ' '.repeat(OUTLINES.length));
  assert.equal(await samePicture(OUTLINED, without, [NAME], [NAME]), false);
});

// ---------------------------------------------------------------- ce que la fiche affirme

test('filets, cadres et traits droits séparés ne sont pas signalés', async () => {
  for (const [shape, expected] of [
    [`0 0 m 300 0 l S\n40 90 300 40 re S\n${box(40, 40, 80, 16)}`, []],
    ['50 50 m 60 90 l S\n60 90 m 70 50 l S\n70 50 m 90 80 l S\n', []],
    ['50 50 m 60 90 l 70 50 l 80 90 l 90 50 l 99 90 l S\n', []], // six points
    ['50 50 m 60 90 l 70 50 l 80 90 l 90 50 l 99 90 l 99 50 l S\n', [1]], // sept
    ['50 50 m 60 90 80 90 90 50 c S\n', [1]], // une seule courbe
  ]) assert.deepEqual((await redact(pdf([text(40, 150, NAME) + shape]), [NAME])).lookAt, expected);
});

test('un rectangle noir laisse le texte', async () => {
  const covered = pdf([text(40, 150, NAME) + box(38, 146, 80, 16)]);
  assert.equal(await read(covered), NAME);
  assert.equal(await read((await redact(covered, [NAME])).pdf), '');
});

test('relecture : plus aucun texte, ni dans les flux ni dans les métadonnées', async () => {
  const source = letter(NAME);
  assert.ok((await read(source)).includes(NAME) && holds(source, NAME));
  const result = (await redact(source, [NAME])).pdf;
  assert.equal(await read(result), '');
  assert.ok(!holds(result, NAME) && !holds(result, 'Durand'));
  assert.equal((await (await open(result)).getMetadata()).info.Title, undefined);
});

for (const [secret, twin] of [[NAME, TWIN], ['12 500,00', '98 743,61']]) {
  test(`deux documents qui ne diffèrent que par le secret donnent la même image : ${secret}`, async () => {
    const one = letter(NAME);
    const other = swap(one, secret, twin);
    assert.ok(!one.equals(other));
    assert.equal(await samePicture(one, other, [secret], [twin]), true);
    assert.equal(await samePicture(one, other, ['Salaire'], ['Salaire']), false); // témoin : sans masque, tout change
  });
}

test('en italique, le bord du cache suit la dernière lettre', async () => {
  for (const [font, same] of [['Helvetica', true], ['Helvetica-Oblique', false]]) {
    const [one, other] = [NAME, 'Marie Duranb'].map((name) => (
      swap(pdf([text(40, 150, name).replace('12 Tf', '24 Tf')]), 'Helvetica', font)));
    assert.equal(await samePicture(one, other, [NAME], ['Marie Duranb']), same);
  }
});

test('un commentaire et un champ de formulaire sont cherchés', async () => {
  for (const document of [comment, form]) {
    assert.deepEqual((await redact(document(NAME), [NAME])).masked, { [NAME]: 1 });
    assert.equal(await samePicture(document(NAME), document(TWIN), [NAME], [TWIN]), true);
  }
});

test('pièce jointe et version antérieure ne sont pas recopiées', async () => {
  const older = revised(pdf([text(40, 150, NAME)]), 6, text(40, 150, 'Contrat'));
  assert.equal(await read(older), 'Contrat');
  for (const source of [attachment(NAME), older]) {
    assert.ok(holds(source, NAME));
    const report = await redact(source, ['Contrat']);
    assert.deepEqual(report.masked, { Contrat: 1 });
    assert.ok(!holds(report.pdf, NAME));
  }
});

test('casse, accents, espaces et coupures ne cachent pas un nom', async () => {
  const lines = ['MARIE DURAND', 'M A R I E   D U R A N D', 'Marie\xa0Durand', 'marie.durand@exemple.fr', 'Lettre a Marie Du-'];
  const page = lines.map((line, n) => text(40, 180 - 15 * n, line)).join('') + text(40, 105, 'rand, et a Marie');
  assert.deepEqual((await redact(pdf([page + text(40, 90, 'Durand.')]), [NAME])).masked, { [NAME]: 6 });
  assert.deepEqual((await redact(pdf([text(40, 150, 'Hélène LEFÈVRE')]), ['helene lefevre'])).masked, { 'helene lefevre': 1 });
});

test('un nom court est aussi masqué à l’intérieur des mots', async () => {
  assert.deepEqual((await redact(pdf([text(40, 150, 'Eve suit le development.')]), ['Eve'])).masked, { Eve: 2 });
});

test('la largeur du cache laisse deviner la longueur', async () => {
  const [short, long] = [pdf([text(40, 150, 'Luc')]), pdf([text(40, 150, 'Alexandrine')])];
  assert.equal(await samePicture(short, long, ['Luc'], ['Alexandrine']), false);
});

test('un terme introuvable est rendu dans missing', async () => {
  const page = pdf([text(40, 150, '+33 6 12 34 56 78')]);
  assert.deepEqual((await redact(page, ['06 12 34 56 78'])).missing, ['06 12 34 56 78']);
  assert.deepEqual((await redact(page, ['6 12 34 56 78'])).missing, []);
});

test('une image rangée dans un groupe et une page sans texte sont signalées', async () => {
  assert.deepEqual((await redact(NESTED, [NAME])).lookAt, [1]);
  assert.deepEqual((await redact(pdf([text(40, 150, NAME), '']), [NAME])).lookAt, [2]);
});

for (const [pageKeys, x, y] of [
  ['/Rotate 90/MediaBox[0 0 400 200]', 40, 150],
  ['/MediaBox[0 0 400 200]/CropBox[100 100 300 180]', 140, 150],
  ['/MediaBox[100 -100 300 80]', 140, -50],
]) {
  test(`page tournée, rognée ou décalée : le cache tombe au bon endroit, ${pageKeys}`, async () => {
    const [one, other] = [NAME, TWIN].map((name) => pdf([text(x, y, name)], { pageKeys }));
    assert.equal(await samePicture(one, other, [NAME], [TWIN]), true);
    assert.equal(await samePicture(one, other, ['Zoe'], ['Zoe']), false);
  });
}

// ---------------------------------------------------------------- production

test('production : entrées refusées', async () => {
  for (const data of [Buffer.alloc(0), Buffer.from('pas un PDF'), LOCKED]) {
    await assert.rejects(redact(data, [NAME]), new RedactionError('not a PDF that opens without a password'));
  }
  for (const terms of [[], [''], [NAME, ' - ']]) {
    await assert.rejects(redact(letter(NAME), terms), new RedactionError('each term needs a letter or a digit'));
  }
});

test('production : au plafond de pages, puis une de plus', async () => {
  const pages = Array(MAX_PAGES).fill(text(40, 150, NAME));
  const start = Date.now();
  const report = await redact(pdf(pages), [NAME]);
  assert.deepEqual(report.masked, { [NAME]: MAX_PAGES });
  assert.equal(pictures(report.pdf).length, MAX_PAGES);
  assert.ok(Date.now() - start < 60_000);
  await assert.rejects(redact(pdf([...pages, pages[0]]), [NAME]),
    new RedactionError('more than 100 pages: split the document'));
});

test('production : une page géante est rendue avec moins de détail', async () => {
  const report = await redact(pdf([text(40, 150, NAME)], { pageKeys: '/MediaBox[0 0 14400 14400]' }), [NAME]);
  assert.deepEqual(report.masked, { [NAME]: 1 });
  const pixels = pictures(report.pdf)[0].length / 3;
  assert.ok(pixels > MAX_PIXELS * 0.99 && pixels < MAX_PIXELS * 1.01);
});

test('production : texte répétitif et terme long', async () => {
  const page = pdf([Array.from({ length: 400 }, (_, n) => text(5, 190 - (n % 180), 'a'.repeat(60))).join('')]);
  const term = `${'a'.repeat(40)}b`;
  const start = Date.now();
  assert.deepEqual((await redact(page, [term])).missing, [term]);
  assert.ok(Date.now() - start < 30_000);
});
