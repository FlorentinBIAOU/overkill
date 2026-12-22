/**
 * Essai figé — masquer une information dans un PDF.
 *
 * Figé, et non interactif : l'entrée est un fichier, et l'extrait s'appuie sur
 * PDFium, un paquet installé. Les documents sont ceux des tests. Le texte est
 * relu, avant et après, par pdf.js, un autre lecteur que celui de l'extrait.
 */
import { getDocument, VerbosityLevel } from 'pdfjs-dist/legacy/build/pdf.mjs';

import {
  DRAW_IMAGE, IMAGE, SIGNED, box, comment, pdf, text,
} from '../../snippets/redact-a-pdf-so-it-cannot-be-read-back/fixtures.mjs';
import { redact } from '../../snippets/redact-a-pdf-so-it-cannot-be-read-back/n0.js';

const DOCUMENTS = {
  COVERED: pdf([text(40, 150, 'Salaire de Marie Durand') + box(100, 146, 82, 16)]),
  LETTER: pdf([text(40, 150, 'M A R I E   D U R A N D') + text(40, 130, 'marie.durand@exemple.fr')]),
  COMMENT: comment('Marie Durand'),
  SCAN: pdf([text(40, 150, 'Signature :') + DRAW_IMAGE], { extra: [IMAGE] }),
  SIGNED,
  VARIANT: pdf([text(40, 150, 'Salaire de Marie Durand') + text(40, 130, 'Mme Durand signe.')]),
};

const T = {
  fr: {
    columns: ['', 'Reçu', 'Rendu'],
    text: 'Texte qu’un lecteur de PDF y trouve',
    none: 'aucun',
    masked: (n) => `« Marie Durand » : ${n} occurrence(s) noircie(s)`,
    look: (pages) => `À regarder à l’œil : page ${pages.join(', ')}`,
    left: (n) => `« Durand » figure encore ${n} fois en clair dans l’image`,
    nothing: 'Rien d’autre à signaler dans le compte rendu',
  },
  en: {
    columns: ['', 'Received', 'Returned'],
    text: 'Text a PDF reader finds in it',
    none: 'none',
    masked: (n) => `“Marie Durand”: ${n} occurrence(s) blacked out`,
    look: (pages) => `To check by eye: page ${pages.join(', ')}`,
    left: (n) => `“Durand” still shows ${n} time(s) in clear in the picture`,
    nothing: 'Nothing else to flag in the report',
  },
};

async function read(data) {
  const document = await getDocument({ data: new Uint8Array(data), verbosity: VerbosityLevel.ERRORS }).promise;
  const page = await document.getPage(1);
  const [{ items }, comments] = [await page.getTextContent(), await page.getAnnotations()];
  return [...items.map((item) => item.str), ...comments.map((note) => note.contentsObj?.str ?? '')]
    .filter((words) => words.trim()).join(' / ');
}

export default {
  level: 'N0',

  note: {
    fr: 'Six petits PDF fabriqués pour cette page, où l’on demande de masquer « Marie Durand ». Les sorties sont calculées à la construction du site, et le texte est relu par un autre logiciel que celui qui a masqué.',
    en: 'Six small PDFs made for this page, with “Marie Durand” to be hidden. The outputs are computed when the site is built, and the text is read back by different software from the one that did the hiding.',
  },

  async run(input, lang, cas) {
    const t = T[lang];
    const source = DOCUMENTS[cas?.document ?? 'COVERED'];
    const report = await redact(source, ['Marie Durand']);
    const left = (await redact(source, ['Durand'])).masked.Durand - report.masked['Marie Durand'];
    return {
      rows: {
        columns: t.columns,
        rows: [[t.text, { v: (await read(source)) || t.none, caught: true }, (await read(report.pdf)) || t.none]],
      },
      verdict: {
        label: t.masked(report.masked['Marie Durand']),
        detail: report.lookAt.length ? t.look(report.lookAt) : t.nothing,
      },
      ...(left > 0 && { note: t.left(left) }),
    };
  },

  cases: [
    {
      label: { fr: 'Un nom déjà couvert d’un rectangle noir', en: 'A name already under a black rectangle' },
      input: { fr: 'Le rectangle cache le nom à l’œil, pas au lecteur de PDF.', en: 'The rectangle hides the name from the eye, not from a PDF reader.' },
      document: 'COVERED',
    },
    {
      label: { fr: 'Le nom en lettres espacées, et dans une adresse', en: 'The name in spaced letters, and in an address' },
      input: { fr: 'Seules les lettres comptent : espaces, points et majuscules ne le cachent pas.', en: 'Only letters count: spaces, dots and capitals do not hide it.' },
      document: 'LETTER',
    },
    {
      label: { fr: 'Le nom dans un commentaire ajouté à la page', en: 'The name in a comment added to the page' },
      input: { fr: 'Le commentaire est d’abord fondu dans la page, puis cherché comme le reste.', en: 'The comment is first merged into the page, then searched like the rest.' },
      document: 'COMMENT',
    },
    {
      label: { fr: 'Une page qui porte une image', en: 'A page that carries an image' },
      input: { fr: 'L’extrait ne lit pas les images : il dit quelle page regarder.', en: 'The snippet does not read images: it says which page to look at.' },
      document: 'SCAN',
    },
    {
      label: { fr: 'Une signature tracée à la main', en: 'A signature drawn by hand' },
      input: { fr: 'Ni texte ni image, seulement un trait : il reste sur l’image, et la page est à regarder.', en: 'Neither text nor image, only a stroke: it stays in the picture, and the page is one to look at.' },
      document: 'SIGNED',
    },
    {
      label: { fr: 'Le même nom, écrit autrement une ligne plus bas', en: 'The same name, written differently one line below' },
      input: { fr: '« Marie Durand », puis « Mme Durand ».', en: '“Marie Durand”, then “Mme Durand”.' },
      document: 'VARIANT',
      fails: true,
      why: {
        fr: 'On a demandé « Marie Durand », et rien d’autre n’est cherché : « Mme Durand » reste lisible à l’œil sur l’image, sans avertissement. Il faut lister chaque façon d’écrire le nom, puis relire la page.',
        en: 'Only “Marie Durand” was asked for, and nothing else is searched: “Mme Durand” stays readable to the eye in the picture, with no warning. List every way the name is written, then proofread the page.',
      },
    },
  ],
};
