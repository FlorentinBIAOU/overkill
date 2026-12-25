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

test('des titres centrés sur des lignes courtes n’ouvrent pas de colonne', async () => {
  const cv = await lire([titre(230, 50, 'Expérience'), texte(40, 70, 'Comptable'), texte(480, 70, '2019 – 2024'), titre(235, 100, 'Formation'), texte(40, 120, 'Licence'),
    titre(240, 150, 'Langues'), texte(40, 170, 'Français')]);
  assert.deepEqual(rubriques(cv).slice(1), [['experience', 'Expérience', ['Comptable\t2019 – 2024']], ['education', 'Formation', ['Licence']], ['other', 'Langues', ['Français']]]);
});

test('limite : des titres centrés dans deux colonnes les mélangent', async () => {
  const lues = async (gauche, droite) => rubriques(await lire([titre(gauche, 50, 'Expérience'),
    ...['Comptable, Ateliers Morel', 'Suivi des factures', 'Paie'].map((t, i) => texte(40, 70 + 15 * i, t)),
    titre(droite, 50, 'Langues'), ...['Français', 'Anglais'].map((t, i) => texte(400, 70 + 15 * i, t))])).slice(1);
  assert.deepEqual(await lues(40, 400), [['other', 'Langues', ['Français', 'Anglais']], ['experience', 'Expérience', ['Comptable, Ateliers Morel', 'Suivi des factures', 'Paie']]]);
  assert.deepEqual(await lues(130, 460), [['mixed', 'Expérience\tLangues', ['Comptable, Ateliers Morel\tFrançais', 'Suivi des factures\tAnglais', 'Paie']]]);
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
    texte(40, 95, 'Suivi des factures'), titre(40, 110, 'Formation'), texte(40, 130, 'BTS')];
  assert.deepEqual(rubriques(await lire(page)).slice(1, 3), [
    ['experience', 'Expérience', []], ['other', 'Assistante de gestion', ['Ateliers Morel', 'Suivi des factures']]]);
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

/** Une ligne sous l'autre, toutes du même style sauf celles qui portent le leur. */
const pile = (...lignes) => lignes.map((ligne, i) => [40, 50 + 15 * i, ...(Array.isArray(ligne) ? ligne : [10, false, ligne])]);

const PERIODES = [];
for (let debut = 2008; debut < 2026; debut += 1) {
  for (let duree = 1; duree < 7; duree += 1) if (debut + duree <= 2026) PERIODES.push(`${debut} – ${debut + duree}`);
}

test('une période n’est jamais un numéro', async () => {
  assert.equal(PERIODES.length, 93);
  const ecrites = ['2019-2022', '2019 2022', '2019/2020', '09/2019 – 06/2022', '09 2019 – 06 2022', '01/09/2019 – 30/06/2022',
    '01.09.2019 – 30.06.2022', '2019-09-01 – 2022-06-30', '2019–20', '2019 - 2021 - 2023', '2019, 2020, 2021',
    'Bac +2 2019 – 2022', 'Bac +3, 2016 – 2019', 'BTS 2015', 'Depuis 09/2021', 'Né le 12 03 1995', 'Né le 12/03/1995'];
  const poste = [titre(40, 50, 'Expérience'), texte(40, 70, 'Comptable, Ateliers Morel'), texte(480, 70, '2019 – 2022')];
  for (const region of ['TN', 'DZ', 'MR', 'LU', 'ML', 'NE', 'FR', 'BJ']) {
    const cv = await readResume(pdf([pile(...PERIODES.slice(0, 50)), pile(...PERIODES.slice(50)), pile(...ecrites)]), region);
    assert.deepEqual([cv.contacts, cv.to_check], [[], []], region);
    assert.deepEqual((await lire(poste, region)).contacts, [], region);
  }
});

test('un vrai numéro reste lu près d’une année', async () => {
  for (const [region, ecrit, attendu] of [
    ['TN', '20 192 022', '+21620192022'], ['TN', '20192022', '+21620192022'], ['US', '(212) 555-2019', '+12125552019'],
    ['GB', '020 7946 2019', '+442079462019'], ['DE', '+49 30 2019 4455', '+493020194455'], ['MX', '55 2019 4455', '+525520194455'],
    ['FR', '06 12 34 56 78 (2019 – 2022)', '+33612345678'], ['BJ', 'Né en 1995 – 01 97 00 12 34', '+2290197001234']]) {
    assert.deepEqual((await lire([texte(40, 50, ecrit)], region)).contacts.map((c) => c.value), [attendu], ecrit);
  }
});

test('limite : un autre nombre a la forme d’un numéro', async () => {
  const numeros = async (ecrit, region) => (await lire([texte(40, 50, ecrit)], region)).contacts.map((c) => c.value);
  assert.deepEqual([await numeros('ISO 9001 2015', 'TN'), await numeros('ISO 9001 2015', 'FR')], [['+21690012015'], []]);
  assert.deepEqual(await numeros('12 000 000', 'AT'), ['+4312000000']);
});

test('un numéro non lu est signalé, quoi que porte la ligne', async () => {
  for (const [region, ligne, attendus] of [
    ['BJ', 'Né le 12/03/1995 à Cotonou – Tél. : 97 00 12 34', []], ['BJ', 'Né en 1995 – Tél. 97 00 12 34', []],
    ['CI', 'Né le 12/03/1995 – Tél. : 07 12 34 56', []], ['BJ', 'Tél. : 97 00 12 34', []], ['BJ', '97/00/12/34', []],
    ['BJ', 'Tél. 01 97 00 12 34 / 97 00 12 34', ['+2290197001234']], ['BJ', 'kossi@example.com – 97 00 12 34', ['kossi@example.com']]]) {
    const cv = await lire([texte(40, 50, ligne)], region);
    assert.deepEqual([cv.contacts.map((c) => c.value), cv.to_check], [attendus, [ligne]]);
  }
});

test('un CV aux titres en capitales', async () => {
  const cv = await lire(pile(
    'Kossi Exemple', '06 12 34 56 78', 'kossi@example.com', 'EXPÉRIENCE', '2019 – 2024', 'Comptable, Ateliers Morel',
    '2016 – 2019', 'Caissier, Garage du Pont', 'FORMATION', '2016', 'Licence de gestion', 'COMPÉTENCES', 'Excel, Sage 100',
    'LANGUES', 'Français, anglais'));
  assert.deepEqual(cv.contacts.map((c) => c.value), ['+33612345678', 'kossi@example.com']);
  assert.deepEqual(rubriques(cv).slice(1), [
    ['experience', 'EXPÉRIENCE', ['2019 – 2024', 'Comptable, Ateliers Morel', '2016 – 2019', 'Caissier, Garage du Pont']],
    ['education', 'FORMATION', ['2016', 'Licence de gestion']], ['skills', 'COMPÉTENCES', ['Excel, Sage 100']],
    ['other', 'LANGUES', ['Français, anglais']]]);
});

test('des dates en gras comme les titres n’en sont pas', async () => {
  const gras = (mot) => [10, true, mot];
  const cv = await lire(pile('Kossi Exemple', gras('Expérience'), gras('2019 – 2024'), 'Comptable, Ateliers Morel', 'Suivi des factures',
    gras('Formation'), gras('2016'), 'Licence de gestion', gras('Compétences'), 'Excel'));
  assert.deepEqual(rubriques(cv).slice(1), [
    ['experience', 'Expérience', ['2019 – 2024', 'Comptable, Ateliers Morel', 'Suivi des factures']],
    ['education', 'Formation', ['2016', 'Licence de gestion']], ['skills', 'Compétences', ['Excel']]]);
});

test('un CV court d’une seule police', async () => {
  const cv = await lire(pile(
    'Kossi Exemple', '06 12 34 56 78', 'Expérience', 'Comptable, Ateliers Morel, 2019 – 2024',
    'Caissier, Garage du Pont, 2016 – 2019', 'Formation', 'Licence de gestion, 2016', 'Compétences', 'Excel, Sage 100',
    'Langues', 'Français, anglais'));
  assert.deepEqual(cv.contacts.map((c) => c.value), ['+33612345678']);
  assert.deepEqual(rubriques(cv), [
    ['header', 'header', ['Kossi Exemple', '06 12 34 56 78']],
    ['experience', 'Expérience', ['Comptable, Ateliers Morel, 2019 – 2024', 'Caissier, Garage du Pont, 2016 – 2019']],
    ['education', 'Formation', ['Licence de gestion, 2016']], ['skills', 'Compétences', ['Excel, Sage 100']],
    ['other', 'Langues', ['Français, anglais']]]);
});

test('un mot d’une liste n’ouvre pas de rubrique', async () => {
  const t = (mot) => [14, true, mot];
  const garde = (cv, attendu) => assert.deepEqual(rubriques(cv).find(([genre]) => genre === 'skills'), attendu);
  const puces = ['• Recrutement', '• Formation', '• Paie', '• Droit du travail'];
  const cv = await lire(pile(t('Expérience'), 'Assistant RH', t('Compétences'), ...puces, t('Langues'), 'Français'));
  garde(cv, ['skills', 'Compétences', puces]);
  assert.deepEqual(cv.not_found, ['education']);
  const anglais = ['Recruitment', 'Projects', 'Payroll', 'Excel'];
  garde(await lire(pile(t('Work experience'), 'HR assistant', t('Skills'), ...anglais, t('Languages'), 'French'), 'GB'), ['skills', 'Skills', anglais]);
  // Une seule police : la puce suffit encore, le mot nu ne suffit plus.
  garde(await lire(pile('Kossi Exemple', 'Expérience', 'Assistant RH', 'Compétences', ...puces, 'Langues', 'Français')), ['skills', 'Compétences', puces]);
  const nu = await lire(pile('Kossi Exemple', 'Expérience', 'Assistant RH', 'Compétences', 'Recrutement', 'Formation', 'Paie'));
  assert.deepEqual(rubriques(nu).slice(-2), [['skills', 'Compétences', ['Recrutement']], ['education', 'Formation', ['Paie']]]);
});

const MOTS = ['CONTACT', 'LANGUES', 'COMPÉTENCES', 'EXPÉRIENCE', 'FORMATION'];
const EMPLOYEURS = ['ATELIERS MOREL', 'GARAGE DU PONT', 'HARBOUR FOODS', 'HÔTEL DU LAC', 'TRANSPORTS EXEMPLE', 'LIBRAIRIE DU PORT'];

/** Une barre latérale sur toute la hauteur, et des employeurs imprimés comme les titres de droite. */
function barre(postes, gauche = 10, droite = 11, mots = MOTS) {
  const bas = 80 + 35 * postes.length;
  return [[40, 50, gauche, true, mots[0]], texte(40, 65, '06 12 34 56 78'), texte(40, 80, 'kossi@example.com'),
    [40, 110, gauche, true, mots[1]], texte(40, 125, 'Français'), texte(40, 140, 'Anglais'),
    [40, 170, gauche, true, mots[2]], texte(40, 185, 'Excel'), texte(40, 200, 'Sage 100'), [220, 50, droite, true, mots[3]],
    ...postes.flatMap((poste, i) => [[220, 70 + 35 * i, droite, true, poste], texte(220, 85 + 35 * i, `Comptable, ${2019 - 3 * i} – ${2022 - 3 * i}`)]),
    [220, bas, droite, true, mots[4]], texte(220, bas + 15, 'Licence de gestion, 2016')];
}

test('une barre latérale tient quel que soit le nombre d’employeurs', async () => {
  for (const mots of [MOTS, ['Contact', 'Languages', 'Skills', 'Work experience', 'Education']]) {
    for (const [gauche, droite] of [[10, 11], [10, 10], [12, 11], [14, 11]]) {
      for (let combien = 2; combien <= 6; combien += 1) {
        const postes = EMPLOYEURS.slice(0, combien).map((nom) => (mots === MOTS ? nom : nom[0] + nom.slice(1).toLowerCase()));
        const cv = await lire(barre(postes, gauche, droite, mots));
        const lues = rubriques(cv);
        assert.deepEqual(lues.slice(1, 4), [['other', mots[0], ['06 12 34 56 78', 'kossi@example.com']], ['other', mots[1], ['Français', 'Anglais']],
          ['skills', mots[2], ['Excel', 'Sage 100']]]);
        assert.deepEqual(lues.at(-1), ['education', mots[4], ['Licence de gestion, 2016']]);
        // Une rubrique par employeur, quel qu'en soit le nombre.
        assert.deepEqual(lues.slice(4, -1), [['experience', mots[3], []],
          ...postes.map((poste, i) => ['other', poste, [`Comptable, ${2019 - 3 * i} – ${2022 - 3 * i}`]])]);
        assert.deepEqual(cv.not_found, []);
      }
    }
  }
});

test('des titres de deux corps dans une seule colonne', async () => {
  const gros = (mot) => [12, true, mot];
  for (const [combien, langues] of [[3, 10], [4, 10], [6, 10], [4, 12]]) {
    const postes = ['Comptable', 'Caissier', 'Vendeur', 'Magasinier', 'Serveur', 'Livreur'].slice(0, combien);
    const lues = rubriques(await lire(pile('Kossi Exemple', gros('Expérience'), ...postes.flatMap((poste) => [gros(poste), 'Suivi des factures fournisseurs']),
      gros('Formation'), 'Licence de gestion, 2016', gros('Compétences'), 'Excel, Sage 100', [langues, true, 'Langues'], 'Français, anglais')));
    assert.deepEqual(lues[0], ['header', 'header', ['Kossi Exemple']]);
    assert.deepEqual(lues[1].slice(0, 2), ['experience', 'Expérience']);
    assert.deepEqual(lues.slice(-3), [['education', 'Formation', ['Licence de gestion, 2016']], ['skills', 'Compétences', ['Excel, Sage 100']],
      ['other', 'Langues', ['Français, anglais']]]);
  }
});

test('un mot d’une barre latérale au texte plus petit reste dans sa liste', async () => {
  const liste = ['Recrutement', 'Formation', 'Paie', 'Excel'];
  const cv = await lire([titre(40, 50, 'Compétences'), ...liste.map((mot, i) => [40, 70 + 15 * i, 9, false, mot]), titre(220, 50, 'Expérience'),
    ...Array.from({ length: 8 }, (_, i) => texte(220, 70 + 15 * i, `Suivi des dossiers de paie, tâche ${i}`))]);
  assert.deepEqual(rubriques(cv).find(([genre]) => genre === 'skills'), ['skills', 'Compétences', liste]);
});

test('un titre maison après six employeurs imprimés comme les titres', async () => {
  const suite = [[220, 340, 11, true, 'MES ENGAGEMENTS'], texte(220, 355, 'Trésorière d’une chorale de quartier')];
  assert.deepEqual(rubriques(await lire([...barre(EMPLOYEURS), ...suite])).at(-1), ['other', 'MES ENGAGEMENTS', ['Trésorière d’une chorale de quartier']]);
  const cv = await lire(pile([14, true, 'Expérience'], 'Comptable, Ateliers Morel', 'Suivi des factures', [10, true, 'Projets'], 'Nouveau logiciel de paie'));
  assert.deepEqual(rubriques(cv).slice(1), [
    ['experience', 'Expérience', ['Comptable, Ateliers Morel', 'Suivi des factures']], ['other', 'Projets', ['Nouveau logiciel de paie']]]);
});

test('un sigle en capitales dans un CV aux titres en capitales', async () => {
  const fin = async (...lignes) => rubriques(await lire(pile('Kossi Exemple', 'EXPÉRIENCE', 'Comptable, Ateliers Morel', 'Suivi des factures',
    'Préparation de la paie', 'FORMATION', 'Licence de gestion', 'COMPÉTENCES', 'Excel', ...lignes))).slice(3).map((r) => r.slice(1));
  assert.deepEqual(await fin('SAP', 'Sage 100', '• POWER BI'), [['COMPÉTENCES', ['Excel', 'SAP', 'Sage 100', '• POWER BI']]]);
  assert.deepEqual(await fin('POWER BI', 'Sage 100'), [['COMPÉTENCES', ['Excel']], ['POWER BI', ['Sage 100']]]);
});

test('limite : un titre isolé à l’allure des postes est manqué', async () => {
  const postes = EMPLOYEURS.slice(0, 3).flatMap((poste) => [[11, true, poste], 'Suivi des factures fournisseurs', 'Préparation de la paie']);
  const cv = await lire(pile([12, true, 'EXPÉRIENCE'], ...postes, [12, true, 'COMPÉTENCES'], 'Excel', [11, true, 'LOISIRS'], 'Chorale'));
  assert.deepEqual(rubriques(cv).at(-1), ['skills', 'COMPÉTENCES', ['Excel', 'LOISIRS', 'Chorale']]);
});

test('limite : sans allure qui se détache, seuls les mots comptent', async () => {
  const gras = (mot) => [12, true, mot];
  const lues = rubriques(await lire(pile(gras('Expérience'), ...EMPLOYEURS.flatMap((poste) => [gras(poste[0] + poste.slice(1).toLowerCase()), 'Comptable']),
    gras('Compétences'), 'Excel', gras('Mes engagements'), 'Chorale')));
  assert.deepEqual(lues.map((r) => r[1]), ['header', 'Expérience', 'Compétences']);
  assert.deepEqual(lues.at(-1)[2], ['Excel', 'Mes engagements', 'Chorale']);
});

const INTITULES = [['Développeuse web', '2021 – 2024'], ['Intégratrice', '2018 – 2021'], ['Technicienne support', '2016 – 2018']];

/** Trois postes sous un titre en corps 14, et sous chacun, s'il y en a une, une étiquette en gras au corps du texte. */
function etiquettes(mots, titres, gras, ordre) {
  const [page, autre] = [[], (y) => [titre(40, y, titres[1]), texte(40, y + 20, 'Licence d’informatique, 2016')]];
  let y = 50;
  if (ordre < 0) { page.push(...autre(y)); y += 50; }
  page.push(titre(40, y, titres[0]));
  INTITULES.forEach(([intitule, dates], i) => {
    page.push([40, y + 20, 10, gras, intitule], texte(480, y + 20, dates), texte(40, y + 35, 'Suivi des clients de l’agence'), texte(40, y + 50, 'Tenue du planning de l’équipe'),
      ...(mots[i] ? [[40, y + 65, 10, true, mots[i]], texte(40, y + 80, 'PHP, JavaScript')] : []));
    y += 80;
  });
  return ordre > 0 ? [...page, ...autre(y + 30)] : page;
}

test('une étiquette en gras sous un poste reste dans l’expérience', async () => {
  const cas = [[['Compétences :', 'Compétences :', null], ['Expérience professionnelle', 'Formation']], [['Projets :', 'Projets :', 'Projets :'], ['Expérience professionnelle', 'Formation']],
    [['Projets :', 'Compétences :', null], ['Expérience professionnelle', 'Formation']], [['Projets :', null, null], ['EXPÉRIENCE', 'FORMATION']],
    [['Compétences', 'Compétences', null], ['Expérience', 'Formation']], [['Formation :', 'Langues :', 'Projets :'], ['Expérience', 'Diplômes']],
    [['Skills:', 'Skills:', null], ['Work experience', 'Education']], [['Projects:', 'Skills:', null], ['Work experience', 'Education']]];
  for (const [mots, titres] of cas) for (const ordre of [1, -1]) for (const gras of [true, false]) {
    const attendu = INTITULES.flatMap(([intitule, dates], i) => [`${intitule}\t${dates}`, 'Suivi des clients de l’agence', 'Tenue du planning de l’équipe', ...(mots[i] ? [mots[i], 'PHP, JavaScript'] : [])]);
    const lues = [['experience', titres[0], attendu], ['education', titres[1], ['Licence d’informatique, 2016']]];
    assert.deepEqual(rubriques(await lire(etiquettes(mots, titres, gras, ordre))).slice(1), ordre > 0 ? lues : lues.reverse(), `${mots} ${ordre} ${gras}`);
  }
});

test('limite : une étiquette prise pour un titre emporte les postes suivants', async () => {
  const titres = ['Expérience professionnelle', 'Formation'];
  const genres = (cv) => Object.fromEntries(cv.sections.flatMap((s) => s.lines.map((ligne) => [ligne.split('\t')[0], s.kind])).filter(([ligne]) => INTITULES.some(([t]) => t === ligne)));
  // Sans deux-points, une seule fois, sans titre plus grand plus bas. Témoin : la même avec deux-points.
  for (const [mot, genre] of [['Compétences', 'skills'], ['Projets', 'other'], ['Compétences :', 'experience']]) {
    const cv = await lire(etiquettes([mot, null, null], titres, false, -1));
    assert.deepEqual(genres(cv), { 'Développeuse web': 'experience', 'Intégratrice': genre, 'Technicienne support': genre });
    assert.deepEqual([cv.to_check, cv.not_found], [[], genre === 'skills' ? [] : ['skills']]);
  }
  // Imprimée comme les titres, gras corps 10. Témoin : deux fois, avec un deux-points que les titres n'ont pas.
  for (const [mots, genre] of [[['Compétences :', null, null], 'skills'], [['Compétences :', 'Compétences :', null], 'experience']]) {
    const cv = await lire(etiquettes(mots, titres, false, 1).map(([x, y, , gras, t]) => [x, y, 10, gras, t]));
    assert.deepEqual(genres(cv), { 'Développeuse web': 'experience', 'Intégratrice': genre, 'Technicienne support': genre });
  }
});

test('une date un peu plus haute que son poste ne suit pas la barre', async () => {
  const cv = await lire([titre(40, 50, 'Compétences'), texte(40, 68, 'Excel'), texte(40, 95, 'Sage 100'), titre(220, 50, 'Expérience'),
    texte(480, 70, '2019 – 2022'), texte(220, 72.5, 'Comptable, Ateliers Morel'), texte(220, 90, 'Suivi des factures fournisseurs')]);
  assert.deepEqual(rubriques(cv).slice(1), [['skills', 'Compétences', ['Excel', 'Sage 100']],
    ['experience', 'Expérience', ['Comptable, Ateliers Morel\t2019 – 2022', 'Suivi des factures fournisseurs']]]);
});

test('limite : une date décalée sort sur sa ligne', async () => {
  for (const [haut, attendu] of [[68, ['Comptable\t2019 – 2022']], [66, ['2019 – 2022', 'Comptable']]]) {
    const cv = await lire([titre(40, 50, 'Expérience'), texte(40, 70, 'Comptable'), texte(480, haut, '2019 – 2022')]);
    assert.deepEqual(rubriques(cv)[1][2], attendu);
  }
});

test('limite : deux mots connus dans une liste d’un corps à part', async () => {
  const liste = async (...mots) => rubriques(await lire([titre(40, 50, 'Compétences'), ...mots.map((mot, i) => [40, 70 + 15 * i, 11, false, mot]),
    titre(220, 50, 'Expérience'), ...Array.from({ length: 8 }, (_, i) => texte(220, 70 + 15 * i, `Suivi des dossiers de paie, tâche ${i}`))]))
    .slice(1, -1).map((r) => r.slice(1));
  assert.deepEqual(await liste('Recrutement', 'Formation', 'Paie'), [['Compétences', ['Recrutement', 'Formation', 'Paie']]]);
  assert.deepEqual(await liste('Recrutement', 'Formation', 'Projets', 'Paie'),
    [['Compétences', ['Recrutement']], ['Formation', []], ['Projets', ['Paie']]]);
});

test('limite : un vrai titre imprimé comme le texte est manqué', async () => {
  const cv = await lire([...SIMPLE.slice(0, -2), texte(40, 215, 'Compétences'), texte(40, 235, 'Excel, Sage 100')]);
  assert.deepEqual(rubriques(cv).at(-1), ['education', 'Formation', ['BTS Comptabilité et gestion\t2015', 'Compétences', 'Excel, Sage 100']]);
  assert.deepEqual(cv.not_found, ['skills']);
});

test('un contact imprimé comme un titre est lu', async () => {
  const { contacts } = await lire([titre(40, 40, 'kossi@example.com'), ...SIMPLE.slice(2)]);
  assert.deepEqual(contacts.map((c) => [c.value, c.section]), [['kossi@example.com', 'kossi@example.com']]);
});

test('un titre en marge reste sur la ligne de son texte', async () => {
  const cv = await lire([titre(40, 101, 'Expérience'), texte(180, 100, 'Comptable, Ateliers Morel'), texte(180, 115, 'Suivi des factures'),
    titre(40, 141, 'Formation'), texte(180, 140, 'Licence de gestion'), titre(40, 171, 'Langues'), texte(180, 170, 'Français')]);
  assert.deepEqual(rubriques(cv).slice(1), [
    ['experience', 'Expérience', ['Comptable, Ateliers Morel', 'Suivi des factures']],
    ['education', 'Formation', ['Licence de gestion']], ['other', 'Langues', ['Français']]]);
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
  for (const ligne of ['a'.repeat(100_000) + '@', 'a@' + 'a.'.repeat(50_000), '1 '.repeat(50_000) + 'x', 'a@a'.repeat(30_000), '2019 – '.repeat(15_000)]) {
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

test('production : fins de ligne Windows', async () => {
  const cv = await lire([titre(40, 50, 'Expérience\r\n'), texte(40, 70, 'Comptable\r\n'), texte(40, 85, '\r\n'),
    titre(40, 110, 'Compétences\r'), texte(40, 130, 'Excel\r\nSage'), texte(40, 145, '06 12 34 56 78\r\n')]);
  assert.deepEqual(rubriques(cv).slice(1), [
    ['experience', 'Expérience', ['Comptable']], ['skills', 'Compétences', ['Excel Sage', '06 12 34 56 78']]]);
  assert.deepEqual(cv.contacts.map((c) => c.value), ['+33612345678']);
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
