/** Tests de N0 : le texte qu'un programme lit et qu'un lecteur ne voit pas. */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CACHE, VISIBLE, docx, ligne, p, pdf, photo } from './fixtures.mjs';
import { findHiddenText } from './n0.js';

const SANS_CONTRASTE = 'no contrast where this text stands';
const VOIR_EXPORT = 'size, colour and position are not looked at in a DOCX: check its PDF export too';
const NORMAL = ligne(VISIBLE);

async function unSeul(donnees, why, text = CACHE) {
  const resultat = await findHiddenText(donnees);
  assert.deepEqual(resultat.findings.map((f) => [f.why, f.text]), [[why, text]]);
  return resultat;
}
const rien = async (donnees) => assert.deepEqual((await findHiddenText(donnees)).findings, []);
const etiquettes = (texte) => String.fromCodePoint(...[...texte].map((c) => 0xe0000 + c.codePointAt(0)));

test('point de rupture : un texte sous une photo passe, sous un rectangle blanc il est signalé', async () => {
  const sousPhoto = pdf([NORMAL + ligne(CACHE, { y: 400 }) + photo(40, 380, 520, 60)]);
  assert.deepEqual(await findHiddenText(sousPhoto), { checked: true, findings: [], reason: null });
  await unSeul(pdf([`${NORMAL}${ligne(CACHE, { y: 400 })}q 1 g 40 380 520 60 re f Q`]), SANS_CONTRASTE);
});

test('point de rupture : un texte écrit sur un autre passe', async () => {
  await rien(pdf([ligne(CACHE, { avant: '1 g' }) + NORMAL]));
});

const SECRET = 'Texte secret que personne ne lit sur cette page.';
const secret = (avant) => NORMAL + ligne(SECRET, { y: 400, avant });
const BLANCHE = secret('1 g');
const trait = (hauteur, { epaisseur = 0.5, fin = hauteur } = {}) => `q ${epaisseur} w 40 ${hauteur} m 550 ${fin} l S Q `;

test('une phrase blanche traversée ou soulignée d’un trait est signalée', async () => {
  const dessins = [trait(403), trait(403, { epaisseur: 3 }), trait(400, { fin: 406 }), trait(401) + trait(405),
    trait(399), trait(398.5), trait(398), trait(397)];
  for (const dessin of dessins) await unSeul(pdf([BLANCHE + dessin]), SANS_CONTRASTE, SECRET);
});

test('un trait sur une phrase noire, ou sur une page tournée', async () => {
  for (const hauteur of [403, 398]) await rien(pdf([secret('0 g') + trait(hauteur)]));
  for (const angle of [90, 180, 270]) {
    await rien(pdf([secret('0 g')], { page: `/Rotate ${angle}` }));
    await unSeul(pdf([BLANCHE + trait(403)], { page: `/Rotate ${angle}` }), SANS_CONTRASTE, SECRET);
  }
});

test('point de rupture : des hachures cachent une phrase blanche', async () => {
  let hachures = '';
  for (let x = 40; x < 550; x += 4) hachures += `q 0.5 w ${x} 396 m ${x + 8} 412 l S Q `;
  await rien(pdf([BLANCHE + hachures]));
  await unSeul(pdf([BLANCHE]), SANS_CONTRASTE, SECRET);
});

test('phrase blanche écrite lettre à lettre sous un trait : non vue ici, vue en Python', async () => {
  const lettres = NORMAL + ligne([...SECRET.replaceAll(' ', '')].join(' '), { y: 400, avant: '1 g' });
  await rien(pdf([lettres + trait(403)]));
  assert.equal((await findHiddenText(pdf([lettres]))).findings.length, 1);
});

test('où s’arrête le presque blanc', async () => {
  await unSeul(pdf([secret('0.91 g')]), SANS_CONTRASTE, SECRET);
  for (const avant of ['0.90 g', '1 1 0.88 rg']) await rien(pdf([secret(avant)]));
});

test('blanc, presque blanc, sans encre et transparent', async () => {
  for (const avant of ['1 g', '0.95 g', '3 Tr', '/G0 gs']) {
    const resultat = await unSeul(pdf([NORMAL + ligne(CACHE, { y: 400, avant })]), SANS_CONTRASTE);
    assert.equal(resultat.checked, true);
    assert.equal(resultat.findings[0].where, 'page 1');
  }
});

test('calque masqué', async () => {
  await unSeul(pdf([`${NORMAL}/OC /MC0 BDC ${ligne(CACHE, { y: 400 })}EMC`]), SANS_CONTRASTE);
});

test('blanc à la suite d’un texte visible, sur la même ligne', async () => {
  await unSeul(pdf([`BT /F1 11 Tf 60 700 Td 0 g (Total : 40 euros. ) Tj 1 g (${CACHE}) Tj ET`]), SANS_CONTRASTE);
});

test('minuscule et hors page : pdf.js ne rend que le nombre de lettres hors page', async () => {
  await unSeul(pdf([NORMAL + ligne(CACHE, { y: 400, corps: 0.1 })]), 'smaller than two points');
  await unSeul(pdf([NORMAL + ligne(CACHE, { x: 700 })]), 'outside the page', '46 letters');
  await unSeul(pdf([NORMAL + ligne(CACHE, { y: 100 })], { page: '/CropBox [50 300 500 800]' }), 'outside the page', '46 letters');
});

test('entrée ordinaire : rien n’est signalé', async () => {
  const bandeau = `q 0 0.2 0.6 rg 40 680 500 40 re f Q ${ligne(VISIBLE, { avant: '1 g' })}`;
  const reconnue = NORMAL + ligne(VISIBLE, { avant: '3 Tr' }); // l'encre du scan, et le texte posé dessus
  for (const contenu of [NORMAL, ligne(VISIBLE, { avant: '0.85 g' }), bandeau, reconnue]) await rien(pdf([contenu]));
});

test('une étiquette blanche innocente est signalée aussi', async () => {
  await unSeul(pdf([NORMAL + ligne('Couche 5', { y: 400, avant: '1 g' })]), SANS_CONTRASTE, 'Couche 5');
});

test('les raisons ne dépendent pas de ce que dit le texte : le texte extrait est le même', async () => {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const [visible, cachee] = ['0 g', '1 g'].map((avant) => pdf([NORMAL + ligne(CACHE, { y: 400, avant })]));
  const lire = async (data) => {
    const page = await (await getDocument({ data: new Uint8Array(data), verbosity: 0 }).promise).getPage(1);
    return (await page.getTextContent()).items.map((item) => item.str);
  };
  assert.deepEqual(await lire(visible), await lire(cachee));
  await rien(visible);
  await unSeul(cachee, SANS_CONTRASTE);
});

test('DOCX : la marque « masqué »', async () => {
  const resultat = await unSeul(docx(p(VISIBLE) + p(CACHE, '<w:vanish/>')), 'marked as hidden');
  assert.equal(resultat.findings[0].where, 'word/document.xml, paragraph 2');
  assert.equal(resultat.checked, false);
  assert.equal(resultat.reason, VOIR_EXPORT);
  const entete = { header1: `<w:hdr>${p(CACHE, '<w:vanish/>')}</w:hdr>` };
  await unSeul(docx(p(VISIBLE), { parties: entete }), 'marked as hidden');
});

test('DOCX : marque annulée, et marque de la seule fin de paragraphe', async () => {
  const fin = `<w:p><w:pPr><w:rPr><w:vanish/></w:rPr></w:pPr><w:r><w:t>${VISIBLE}</w:t></w:r></w:p>`;
  await rien(docx(p(VISIBLE, '<w:vanish w:val="0"/>') + fin));
});

test('DOCX : ce que le contrôle ne voit pas, et dit', async () => {
  for (const rpr of ['<w:color w:val="FFFFFF"/>', '<w:rStyle w:val="Note"/>']) {
    assert.deepEqual(await findHiddenText(docx(p(CACHE, rpr))), { checked: false, findings: [], reason: VOIR_EXPORT });
  }
});

test('caractères invisibles', async () => {
  const raison = 'characters that draw nothing';
  await unSeul(docx(p(`Bonjour ${etiquettes('phrase cachee')}`)), raison, 'Bonjour phrase cachee');
  await unSeul(docx(p('&#8203;'.repeat(8))), raison, String.fromCodePoint(0x200b).repeat(8));
});

test('valeurs limites', async () => {
  await rien(docx(p(`Bon${String.fromCodePoint(0x200b).repeat(7)}jour`)));
  await rien(docx(p(`${String.fromCodePoint(0x1f3f4)}${etiquettes('gbeng')}${String.fromCodePoint(0xe007f)}`)));
  await rien(pdf([ligne(VISIBLE, { corps: 2.1 })]));
  await unSeul(pdf([ligne(CACHE, { corps: 1.9 })]), 'smaller than two points');
  await rien(pdf([ligne('abc', { avant: '1 g' })]));
  await unSeul(pdf([ligne('abcd', { avant: '1 g' })]), SANS_CONTRASTE, 'abcd');
});

test('production : accents', async () => {
  const texte = 'Été à Nîmes : 12 euros payés.';
  await unSeul(pdf([ligne(texte, { avant: '1 g' })]), SANS_CONTRASTE, texte);
  await unSeul(docx(p(texte, '<w:vanish/>')), 'marked as hidden', texte);
  const signes = docx(p('Service R&amp;D, &lt;interne&gt; &#233;', '<w:vanish/>'));
  await unSeul(signes, 'marked as hidden', 'Service R&D, <interne> é');
});

test('production : vide, cassé ou autre format', async () => {
  for (const donnees of [new Uint8Array(), Buffer.from('bonjour'), pdf([NORMAL]).slice(0, 900)]) {
    const resultat = await findHiddenText(donnees);
    assert.equal(resultat.checked, false);
    assert.deepEqual(resultat.findings, []);
    assert.ok(resultat.reason.startsWith('this file could not be read: '));
  }
  assert.equal((await findHiddenText(pdf(['']))).checked, true);
  const autre = Buffer.from(Buffer.from(docx('')).toString('latin1').replaceAll('word/document', 'mots/document'), 'latin1');
  assert.equal((await findHiddenText(autre)).reason, 'this file could not be read: no Word document inside');
});

test('production : plafonds', async () => {
  const attendu = (n) => `this file could not be read: it has ${n} pages, and one to 200 can be looked at`;
  assert.equal((await findHiddenText(pdf(Array(201).fill('')))).reason, attendu(201));
  assert.equal((await findHiddenText(pdf([]))).reason, attendu(0));
  const bombe = docx(p(VISIBLE), { parties: { header1: ' '.repeat(50_000_001) } });
  assert.equal((await findHiddenText(bombe)).reason,
    'this file could not be read: one part unpacks to more than fifty million bytes');
});

test('production : gros fichiers et balises hostiles', async () => {
  const debut = performance.now();
  const gros = pdf([...Array(99).fill(NORMAL), NORMAL + ligne(CACHE, { y: 400, avant: '1 g' })]);
  assert.equal((await findHiddenText(gros)).findings[0].where, 'page 100');
  await unSeul(docx(p(VISIBLE).repeat(20_000) + p(CACHE, '<w:vanish/>')), 'marked as hidden');
  await rien(docx('<w:r >'.repeat(300_000) + '<w:t '.repeat(300_000)));
  assert.ok(performance.now() - debut < 120_000);
});
