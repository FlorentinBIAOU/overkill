/**
 * Essai figé — extraire les informations d'un CV.
 *
 * Figé parce que l'entrée est un fichier et que l'extrait s'appuie sur
 * `pdf.js`. Les sorties sont calculées à la construction du site en exécutant
 * le vrai extrait sur les PDF ci-dessous. Tous les CV sont inventés.
 */
import { readResume } from '../../snippets/extract-structured-data-from-a-resume/n0.js';

const CP1252 = { '–': 0x96, '—': 0x97, '’': 0x92, '•': 0x95 };
const hex = (texte) => [...texte].map((c) => (CP1252[c] ?? c.codePointAt(0)).toString(16).padStart(2, '0')).join('');

/**
 * Un vrai PDF, écrit à la main : une liste de textes posés sur une page,
 * [x, y depuis le haut, corps, gras, texte].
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

const DOCUMENTS = {
  SIMPLE,
  BARRE,
  BAS_DE_PAGE,
  MAISON: [...SIMPLE, titre(40, 260, 'Mes engagements'), texte(40, 280, 'Trésorière d’une chorale de quartier'),
    titre(40, 310, 'Références'), texte(40, 330, 'Mme Exemple, r.exemple@example.net')],
  SCAN: [],
};

const T = {
  fr: { colonnes: ['Genre', 'Titre lu', 'Lignes'], contacts: 'Coordonnées', aucune: 'aucune', absentes: 'Rubriques non trouvées', scan: 'Aucun texte dans ce fichier',
    genre: { header: 'en-tête', experience: 'expérience', education: 'formation', skills: 'compétences', other: 'autre', mixed: 'mélangé' } },
  en: { colonnes: ['Kind', 'Heading read', 'Lines'], contacts: 'Contact details', aucune: 'none', absentes: 'Sections not found', scan: 'No text in this file',
    genre: { header: 'header', experience: 'experience', education: 'education', skills: 'skills', other: 'other', mixed: 'mixed' } },
};

export default {
  level: 'N0',

  note: {
    fr: 'Cinq CV inventés pour cette page, aucune vraie personne. Les sorties sont celles de l’extrait, exécuté à la construction du site.',
    en: 'Five CVs made up for this page, no real person. The outputs are the snippet’s own, run when the site is built.',
  },

  async run(input, lang, cas) {
    const t = T[lang];
    const cv = await readResume(pdf([DOCUMENTS[cas?.document ?? 'SIMPLE']]), 'FR');
    const contacts = cv.contacts.map((c) => `${c.value} (${t.genre[c.section] ?? c.section})`).join(', ');
    const absentes = cv.not_found.map((genre) => t.genre[genre]).join(', ');
    return {
      verdict: {
        label: cv.reason ? t.scan : `${t.contacts} : ${contacts || t.aucune}`.replace(' :', lang === 'fr' ? ' :' : ':'),
        detail: absentes ? `${t.absentes}${lang === 'fr' ? ' ' : ''}: ${absentes}` : '',
      },
      rows: {
        columns: t.colonnes,
        rows: cv.sections.map((s) => [t.genre[s.kind], s.title === 'header' ? '' : s.title,
          { v: s.lines.join(' / ').replaceAll('\t', ' | '), caught: s.lines.length > 0 }]),
      },
    };
  },

  cases: [
    {
      label: { fr: 'Une colonne, les dates à droite', en: 'One column, dates on the right' },
      input: { fr: 'Chaque ligne va sous son titre, et la date reste avec le poste.', en: 'Each line goes under its heading, and the date stays with the job.' },
      document: 'SIMPLE',
    },
    {
      label: { fr: 'Une barre latérale', en: 'A sidebar' },
      input: { fr: 'Les langues de la barre latérale ne se mêlent pas aux emplois.', en: 'The languages in the sidebar do not mix with the jobs.' },
      document: 'BARRE',
    },
    {
      label: { fr: 'Un titre que personne n’a prévu', en: 'A heading nobody planned for' },
      input: { fr: '« Mes engagements » est reconnu à son style. L’adresse de la référence dit d’où elle vient.', en: '“Mes engagements” is recognised by its style. The referee’s address says where it comes from.' },
      document: 'MAISON',
    },
    {
      label: { fr: 'Un CV scanné', en: 'A scanned CV' },
      input: { fr: 'Une image, aucun caractère : le code le dit au lieu de rendre un CV vide.', en: 'An image, no character: the code says so instead of returning an empty CV.' },
      document: 'SCAN',
    },
    {
      label: { fr: 'Deux colonnes seulement en bas de page', en: 'Two columns only at the foot of the page' },
      input: { fr: '« Langues » à gauche avec « Anglais », « Loisirs » à droite avec « Chorale ».', en: '“Langues” on the left with “Anglais”, “Loisirs” on the right with “Chorale”.' },
      document: 'BAS_DE_PAGE',
      fails: true,
      why: {
        fr: '« Chorale » sort sous « Langues », et « Loisirs » reste vide. L’expérience occupe toute la largeur au-dessus : trop de texte traverse la ligne où commence la seconde colonne, et le code ne la sépare pas.',
        en: '“Chorale” comes out under “Langues”, and “Loisirs” stays empty. The jobs take the full width above: too much text crosses the line where the second column begins, and the code does not split it.',
      },
    },
  ],
};
