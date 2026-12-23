import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readResume } from './n0.js';

const CP1252 = { '–': 0x96, '—': 0x97, '’': 0x92, '•': 0x95 };
const hex = (texte) => [...texte].map((c) => (CP1252[c] ?? c.codePointAt(0)).toString(16).padStart(2, '0')).join('');

/**
 * Un vrai PDF, écrit à la main. Chaque page est une liste de textes posés :
 * [x, y depuis le haut, corps, gras, texte]. Le test Python porte la même
 * fonction et les mêmes pages. Tous les CV d'ici sont inventés.
 */
function pdf(pages, lien) {
  const police = (graisse) => `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica${graisse} /Encoding /WinAnsiEncoding >>`;
  const objets = ['<< /Type /Catalog /Pages 2 0 R >>', '', police(''), police('-Bold')];
  const numeros = [];
  for (const page of pages) {
    const flux = page.map(([x, y, corps, gras, contenu]) => (
      `BT /F${gras ? 2 : 1} ${corps} Tf ${x} ${842 - y} Td <${hex(contenu)}> Tj ET\n`)).join('');
    objets.push(`<< /Length ${flux.length} >>\nstream\n${flux}endstream`);
    const annotation = lien ? ` /Annots [<< /Type /Annot /Subtype /Link /Rect [40 700 90 712] /A << /S /URI /URI (${lien}) >> >>]` : '';
    objets.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${objets.length} 0 R`
      + ` /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >>${annotation} >>`);
    numeros.push(objets.length);
  }
  objets[1] = `<< /Type /Pages /Count ${numeros.length} /Kids [${numeros.map((n) => `${n} 0 R`).join(' ')}] >>`;
  let sortie = '%PDF-1.4\n';
  let table = '';
  objets.forEach((objet, i) => {
    table += `${String(sortie.length).padStart(10, '0')} 00000 n \n`;
    sortie += `${i + 1} 0 obj\n${objet}\nendobj\n`;
  });
  return Buffer.from(`${sortie}xref\n0 ${objets.length + 1}\n0000000000 65535 f \n${table}`
    + `trailer << /Size ${objets.length + 1} /Root 1 0 R >>\nstartxref\n${sortie.length}\n%%EOF`, 'latin1');
}

const titre = (x, y, contenu) => [x, y, 14, true, contenu];
const texte = (x, y, contenu) => [x, y, 10, false, contenu];
const lire = (page, region = 'FR') => readResume(pdf([page]), region);
const rubriques = (cv) => cv.sections.map((s) => [s.kind, s.title, s.lines]);

const NOM = [40, 50, 24, true, 'Clémence Vasseur-Idrissou'];

// Une colonne, les dates poussées à droite.
const SIMPLE = [
  NOM, texte(40, 70, '06 12 34 56 78 – clemence.vasseur@example.com'),
  titre(40, 100, 'Expérience professionnelle'),
  texte(40, 120, 'Assistante de gestion, Ateliers Morel'), texte(480, 120, '2019 – 2024'),
  texte(40, 135, 'Suivi des factures de quarante fournisseurs, relances et préparation de la paie'),
  titre(40, 165, 'Formation'), texte(40, 185, 'BTS Comptabilité et gestion'), texte(480, 185, '2015'),
  titre(40, 215, 'Compétences'), texte(40, 235, 'Excel, Sage 100'),
];

// Une barre latérale sur toute la hauteur, sous un bandeau en pleine largeur.
const BARRE = [
  NOM, texte(40, 70, 'Assistante de gestion, dix ans en petite entreprise, à l’aise avec la paie et les fournisseurs'),
  titre(40, 110, 'Contact'), titre(220, 110, 'Expériences'),
  texte(40, 130, '06 12 34 56 78'), texte(220, 130, 'Assistante de gestion, Ateliers Morel'), texte(490, 130, '2019 – 2024'),
  texte(40, 145, 'clemence.vasseur@example.com'), texte(230, 145, '• Suivi des factures fournisseurs et relances'),
  titre(40, 175, 'Compétences'), texte(220, 175, 'Secrétaire comptable, Garage du Pont'), texte(490, 175, '2015 – 2019'),
  texte(40, 195, 'Excel avancé'), texte(230, 195, '• Saisie des écritures et rapprochements'),
  texte(40, 210, 'Sage 100'), titre(220, 220, 'Formation'),
  titre(40, 240, 'Langues'), texte(220, 240, 'BTS Comptabilité et gestion'),
  texte(40, 260, 'Anglais'),
];

// Deux colonnes qui ne commencent qu'en bas, sous une partie en pleine largeur.
const BAS_DE_PAGE = [
  NOM, titre(40, 100, 'Expérience'),
  texte(40, 120, 'Assistante de gestion, Ateliers Morel'), texte(480, 120, '2019 – 2024'),
  texte(40, 135, 'Suivi des factures de quarante fournisseurs, relances et préparation de la paie'),
  texte(40, 150, 'Accueil des visiteurs et tenue du standard pour les trois sites de la région'),
  titre(300, 180, 'Loisirs'), titre(40, 184, 'Langues'),
  texte(300, 200, 'Chorale'), texte(40, 204, 'Anglais'),
];

// ---------------------------------------------------------------------------
// Point de rupture
// ---------------------------------------------------------------------------

test('point de rupture : deux colonnes sous une partie en pleine largeur', async () => {
  // breaking_point : « Deux colonnes qui commencent sous une partie en pleine
  // largeur se mélangent sans alerte : « Chorale » sort sous « Langues » ».
  // Témoin : la barre latérale sur toute la hauteur est bien séparée.
  const cv = await lire(BAS_DE_PAGE);
  assert.deepEqual(rubriques(cv).slice(-2), [['other', 'Loisirs', []], ['other', 'Langues', ['Chorale', 'Anglais']]]);
  assert.deepEqual([cv.to_check, cv.reason], [[], null]);
  const temoin = rubriques(await lire(BARRE)).find(([, titreLu]) => titreLu === 'Langues');
  assert.deepEqual(temoin, ['other', 'Langues', ['Anglais']]);
});

test('point de rupture : un poste reste une ligne', async () => {
  // breaking_point : « « Harbour Foods — Data Assistant » reste une ligne, sans
  // dire lequel est l'employeur ».
  const page = [titre(40, 50, 'Work experience'), texte(40, 70, 'Harbour Foods — Data Assistant'),
    texte(40, 85, 'Operations Analyst, Northgate Logistics')];
  assert.deepEqual(rubriques(await lire(page, 'GB')).slice(1), [
    ['experience', 'Work experience', ['Harbour Foods — Data Assistant', 'Operations Analyst, Northgate Logistics']]]);
});

// ---------------------------------------------------------------------------
// Les autres affirmations du niveau
// ---------------------------------------------------------------------------

test('le cas ordinaire : une colonne et des dates à droite', async () => {
  assert.deepEqual(await lire(SIMPLE), {
    contacts: [
      { kind: 'email', value: 'clemence.vasseur@example.com', section: 'header', assumed_region: null },
      { kind: 'phone', value: '+33612345678', section: 'header', assumed_region: 'FR' }],
    sections: [
      { kind: 'header', title: 'header', lines: ['Clémence Vasseur-Idrissou', '06 12 34 56 78 – clemence.vasseur@example.com'] },
      { kind: 'experience',
        title: 'Expérience professionnelle',
        lines: ['Assistante de gestion, Ateliers Morel\t2019 – 2024',
          'Suivi des factures de quarante fournisseurs, relances et préparation de la paie'] },
      { kind: 'education', title: 'Formation', lines: ['BTS Comptabilité et gestion\t2015'] },
      { kind: 'skills', title: 'Compétences', lines: ['Excel, Sage 100'] }],
    to_check: [],
    reason: null,
    not_found: [],
  });
});

test('une barre latérale se lit à part', async () => {
  assert.deepEqual(rubriques(await lire(BARRE)), [
    ['header', 'header', ['Clémence Vasseur-Idrissou',
      'Assistante de gestion, dix ans en petite entreprise, à l’aise avec la paie et les fournisseurs']],
    ['other', 'Contact', ['06 12 34 56 78', 'clemence.vasseur@example.com']],
    ['skills', 'Compétences', ['Excel avancé', 'Sage 100']],
    ['other', 'Langues', ['Anglais']],
    ['experience', 'Expériences', ['Assistante de gestion, Ateliers Morel\t2019 – 2024',
      '• Suivi des factures fournisseurs et relances', 'Secrétaire comptable, Garage du Pont\t2015 – 2019',
      '• Saisie des écritures et rapprochements']],
    ['education', 'Formation', ['BTS Comptabilité et gestion']]]);
});

test('une rubrique continue à la page suivante', async () => {
  const droite = [titre(40, 50, 'Expérience'), titre(420, 50, 'Contact'),
    texte(40, 70, 'Assistante de gestion, Ateliers Morel'), texte(420, 70, '+33 6 12 34 56 78'),
    texte(40, 85, 'Suivi des factures fournisseurs et relances'), titre(420, 100, 'Langues'),
    texte(40, 100, 'Préparation de la paie'), texte(420, 120, 'Anglais'),
    texte(40, 135, 'Accueil téléphonique'), texte(40, 150, 'Classement du courrier')];
  const suite = [texte(40, 50, 'Vendeuse, Boulangerie Martin'), titre(40, 80, 'Formation'), texte(40, 100, 'BTS')];
  const lues = rubriques(await readResume(pdf([droite, suite]), 'FR'));
  assert.deepEqual(lues.find(([, t]) => t === 'Langues'), ['other', 'Langues', ['Anglais']]);
  assert.equal(lues.at(-2)[0], 'experience');
  assert.equal(lues.at(-2)[2].at(-1), 'Vendeuse, Boulangerie Martin');
  assert.deepEqual(lues.at(-1), ['education', 'Formation', ['BTS']]);
});

test('un titre centré n’ouvre pas de colonne', async () => {
  const page = [titre(230, 50, 'EXPÉRIENCE'), texte(40, 70, 'Assistante de gestion, Ateliers Morel, Nantes et environs, à plein temps'),
    texte(480, 70, '2019 – 2024'), texte(40, 85, 'Suivi des factures de quarante fournisseurs, relances et préparation de la paie'),
    titre(262, 110, 'LANGUES'), texte(40, 130, 'Anglais')];
  assert.deepEqual(rubriques(await lire(page)).slice(1), [
    ['experience', 'EXPÉRIENCE', ['Assistante de gestion, Ateliers Morel, Nantes et environs, à plein temps\t2019 – 2024',
      'Suivi des factures de quarante fournisseurs, relances et préparation de la paie']],
    ['other', 'LANGUES', ['Anglais']]]);
});

test('des titres côte à côte sont dits mélangés', async () => {
  const page = [...SIMPLE.slice(0, -2), titre(40, 215, 'Langues'), titre(220, 215, 'Compétences'),
    texte(40, 235, 'Anglais'), texte(220, 235, 'Excel')];
  const cv = await lire(page);
  assert.deepEqual(rubriques(cv).at(-1), ['mixed', 'Langues\tCompétences', ['Anglais\tExcel']]);
  assert.deepEqual(cv.not_found, ['skills']);
});

test('un titre maison se reconnaît à son style', async () => {
  const suite = texte(40, 280, 'Trésorière d’une chorale de quartier');
  const vu = rubriques(await lire([...SIMPLE, titre(40, 260, 'Mes engagements'), suite]));
  assert.deepEqual(vu.slice(-2), [['skills', 'Compétences', ['Excel, Sage 100']],
    ['other', 'Mes engagements', ['Trésorière d’une chorale de quartier']]]);
  const pasVu = rubriques(await lire([...SIMPLE, texte(40, 260, 'Mes engagements'), suite]));
  assert.deepEqual(pasVu.at(-1), ['skills', 'Compétences',
    ['Excel, Sage 100', 'Mes engagements', 'Trésorière d’une chorale de quartier']]);
});

test('des postes imprimés comme les titres ouvrent chacun une rubrique', async () => {
  const page = [titre(40, 50, 'Expérience'), titre(40, 70, 'Assistante de gestion'), texte(40, 85, 'Ateliers Morel'),
    titre(40, 110, 'Formation'), texte(40, 130, 'BTS')];
  assert.deepEqual(rubriques(await lire(page)).slice(1, 3), [
    ['experience', 'Expérience', []], ['other', 'Assistante de gestion', ['Ateliers Morel']]]);
});

test('un titre se reconnaît à ses mots entiers', async () => {
  for (const [ecrit, attendu] of [
    ['E X P É R I E N C E', 'experience'], ['Expériences :', 'experience'], ['Expérience professionnelle (12 ans)', 'experience'],
    ['Stages', 'experience'], ['Work history', 'experience'], ['Diplômes et formations', 'education'],
    ['Parcours scolaire', 'education'], ['Education & Training', 'education'], ['Soft skills', 'skills'],
    ['Compétences et outils', 'skills'], ['Centres d’intérêt', 'other'], ['Langues & loisirs', 'other'],
    ['Expérience en gestion de la paie', 'header'], ['Compétences : PHP, SQL', 'header'], ['Mes engagements', 'header']]) {
    const lues = rubriques(await lire([texte(40, 50, ecrit), texte(40, 70, 'suite')]));
    assert.equal(lues.at(-1)[0], attendu, ecrit);
  }
});

test('un numéro sans indicatif dit la région supposée', async () => {
  const page = [texte(40, 50, 'Tél : 01 97 00 12 34')];
  for (const [region, attendu] of [['FR', '+33197001234'], ['BJ', '+2290197001234']]) {
    const [contact] = (await lire(page, region)).contacts;
    assert.deepEqual([contact.value, contact.assumed_region], [attendu, region]);
  }
  for (const ecrit of ['+33 (0)6 12 34 56 78', '0033 6 12 34 56 78', '(+33) 6 12 34 56 78']) {
    const { contacts } = await lire([texte(40, 50, ecrit)]);
    assert.deepEqual(contacts.map((c) => [c.value, c.assumed_region]), [['+33612345678', null]], ecrit);
  }
});

test('un contact dit sa rubrique', async () => {
  const cv = await lire([...SIMPLE, titre(40, 260, 'Références'), texte(40, 280, 'Mme Exemple, r.exemple@example.net')]);
  assert.deepEqual(cv.contacts.filter((c) => c.kind === 'email').map((c) => [c.value, c.section]), [
    ['clemence.vasseur@example.com', 'header'], ['r.exemple@example.net', 'Références']]);
});

test('ce qui ressemble à un contact et ne se lit pas est signalé', async () => {
  const page = [texte(40, 50, 'clemence.vasseur@'), texte(40, 65, 'messagerie.example.com'), texte(40, 80, '06 12 34 56 78'),
    texte(40, 95, '01/09/2019 – 30/06/2022'), texte(40, 110, 'Promotion de 1234567 lecteurs')];
  const cv = await lire(page, 'BJ');
  assert.deepEqual([cv.contacts, cv.to_check], [[], ['clemence.vasseur@', '06 12 34 56 78']]);
  assert.deepEqual((await lire(page)).to_check, ['clemence.vasseur@']);
});

test('« rien trouvé » n’est pas « pas regardé »', async () => {
  const sansTitre = await lire([texte(40, 50, 'Assistante de gestion')]);
  assert.deepEqual([sansTitre.reason, sansTitre.not_found], [null, ['experience', 'education', 'skills']]);
  const scan = await lire([]);
  assert.deepEqual([scan.reason, scan.contacts, scan.to_check], ['no text in this file', [], []]);
  assert.deepEqual(scan.not_found, ['experience', 'education', 'skills']);
});

test('un lien derrière un mot n’est pas rendu', async () => {
  const cv = await readResume(pdf([[texte(40, 140, 'Mon profil')]], 'mailto:cache@example.com'), 'FR');
  assert.deepEqual(cv.contacts, []);
  assert.ok(!JSON.stringify(cv).includes('cache@example.com'));
});

test('rien n’est noté ni classé', async () => {
  const cv = await lire(SIMPLE);
  assert.deepEqual(Object.keys(cv).sort(), ['contacts', 'not_found', 'reason', 'sections', 'to_check']);
  assert.ok(cv.sections.every((s) => Object.keys(s).sort().join() === 'kind,lines,title'));
  assert.deepEqual(await lire(SIMPLE), cv); // deterministic
});

// ---------------------------------------------------------------------------
// Production
// ---------------------------------------------------------------------------

test('production : un fichier qui n’est pas un PDF lève', async () => {
  for (const octets of ['', 'Clemence Vasseur', 'PK un fichier Word']) {
    await assert.rejects(() => readResume(Buffer.from(octets), 'FR'));
  }
});

test('production : un dossier de cent pages', async () => {
  const debut = performance.now();
  const cv = await readResume(pdf(Array(100).fill(SIMPLE)), 'FR');
  assert.deepEqual([cv.contacts.length, cv.sections.length], [200, 301]);
  assert.ok(performance.now() - debut < 60_000);
});

test('production : une ligne hostile ne fait pas exploser les motifs', async () => {
  const debut = performance.now();
  for (const ligne of ['a'.repeat(100_000) + '@', 'a@' + 'a.'.repeat(50_000), '1 '.repeat(50_000) + 'x', 'a@a'.repeat(30_000)]) {
    await lire([texte(40, 50, ligne)]);
  }
  assert.ok(performance.now() - debut < 60_000);
});

test('production : accents et espaces insécables', async () => {
  const cv = await lire([texte(40, 50, 'Compétences\xa0:'), texte(40, 70, 'Français\xa0– niveau C2')]);
  assert.equal(cv.sections[1].kind, 'skills');
  const [ligne] = cv.sections[1].lines;
  assert.equal(ligne, ligne.normalize('NFC'));
  assert.ok(ligne.startsWith('Français'));
});

test('production : les seuils de mise en page', async () => {
  // Une entrée de chaque côté de `GAP` (12) et de `NEW_COLUMN` (60).
  for (const [x, attendu] of [[73, 'Excel Sage'], [78, 'Excel\tSage']]) {
    const cv = await lire([titre(40, 50, 'Compétences'), texte(40, 70, 'Excel'), texte(x, 70, 'Sage')]);
    assert.deepEqual(rubriques(cv)[1][2], [attendu]);
  }
  for (const [x, attendu] of [[99, ['Bac', 'Paie']], [110, ['Paie']]]) {
    const cv = await lire([titre(40, 50, 'Langues'), titre(x, 70, 'Compétences'), texte(40, 90, 'Bac'), texte(x, 110, 'Paie')]);
    assert.deepEqual(rubriques(cv).find(([, t]) => t === 'Compétences')[2], attendu);
  }
});
