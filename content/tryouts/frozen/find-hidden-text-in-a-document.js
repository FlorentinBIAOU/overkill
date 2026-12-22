/**
 * Essai figé — repérer un texte caché dans un document.
 *
 * Figé, et non interactif : l'entrée est un fichier, pas du texte, et l'extrait
 * du niveau recommandé s'appuie sur `pdf.js`, un paquet installé. Les sorties
 * sont calculées à la construction du site par le vrai extrait, sur de vrais
 * PDF et un vrai DOCX fabriqués pour cette page. La phrase cachée est anodine.
 */
import { findHiddenText } from '../../snippets/find-hidden-text-in-a-document/n0.js';
import {
  CACHE, VISIBLE, docx, ligne, p, pdf, photo,
} from '../../snippets/find-hidden-text-in-a-document/fixtures.mjs';

const NORMAL = ligne(VISIBLE);
const DOCUMENTS = {
  BLANC: () => pdf([NORMAL + ligne(CACHE, { y: 400, avant: '1 g' })]),
  TRAIT: () => pdf([`${NORMAL}${ligne(CACHE, { y: 400, avant: '1 g' })}q 0.5 w 40 403 m 550 403 l S Q `]),
  MINUSCULE: () => pdf([NORMAL + ligne(CACHE, { y: 400, corps: 0.1 })]),
  BANDEAU: () => pdf([`q 0 0.2 0.6 rg 40 680 500 40 re f Q ${ligne(VISIBLE, { avant: '1 g' })}`]),
  WORD: () => docx(p(VISIBLE) + p(CACHE, '<w:vanish/>')),
  PHOTO: () => pdf([NORMAL + ligne(CACHE, { y: 400 }) + photo(40, 380, 520, 60)]),
};

const T = {
  fr: {
    colonnes: ['Où', 'Raison rendue par le code', 'Texte'],
    trouve: (n) => `${n} passage signalé`,
    rien: 'Rien de signalé',
    reste: 'Fichier vérifié en partie : le code demande aussi l’export PDF.',
  },
  en: {
    colonnes: ['Where', 'Reason given by the code', 'Text'],
    trouve: (n) => `${n} passage reported`,
    rien: 'Nothing reported',
    reste: 'File checked in part: the code asks for the PDF export too.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Six documents, et ce que l’extrait en dit. Les sorties sont celles du code, exécuté à la construction du site.',
    en: 'Six documents, and what the snippet says of each. The outputs are the code’s own, run when the site is built.',
  },

  async run(input, lang, cas) {
    const t = T[lang];
    const { checked, findings } = await findHiddenText(DOCUMENTS[cas?.document ?? 'BLANC']());
    return {
      ...(findings.length ? {
        rows: { columns: t.colonnes, rows: findings.map((f) => [f.where, f.why, { v: f.text, caught: true }]) },
      } : {}),
      verdict: { label: findings.length ? t.trouve(findings.length) : t.rien, detail: input },
      ...(checked ? {} : { note: t.reste }),
    };
  },

  cases: [
    {
      label: { fr: 'Une phrase blanche en bas d’un rapport', en: 'A white sentence at the bottom of a report' },
      input: { fr: 'Un PDF d’une page : une ligne noire, et une ligne blanche sur le papier blanc.', en: 'A one-page PDF: one black line, and one white line on the white paper.' },
      document: 'BLANC',
    },
    {
      label: { fr: 'La même phrase blanche, traversée d’un trait noir', en: 'The same white sentence, with a black rule through it' },
      input: { fr: 'À l’œil, la page porte un simple filet. Un trait garde la même couleur sur toute sa longueur, des lettres non.', en: 'To the eye, the page carries a plain rule. A rule keeps one colour along its whole length; letters do not.' },
      document: 'TRAIT',
    },
    {
      label: { fr: 'Une ligne en caractères d’un dixième de point', en: 'A line set in a tenth of a point' },
      input: { fr: 'La ligne est noire, mais à l’œil c’est une poussière.', en: 'The line is black, but to the eye it is a speck of dust.' },
      document: 'MINUSCULE',
    },
    {
      label: { fr: 'Un titre blanc sur un bandeau bleu', en: 'A white heading on a blue band' },
      input: { fr: 'Du blanc, lui aussi, mais parfaitement lisible : la couleur seule aurait accusé à tort.', en: 'White as well, but perfectly readable: colour alone would have raised a false alarm.' },
      document: 'BANDEAU',
    },
    {
      label: { fr: 'Un fichier Word avec du texte marqué comme masqué', en: 'A Word file with text marked as hidden' },
      input: { fr: 'Word n’affiche pas ce paragraphe ; un programme le lit.', en: 'Word does not display this paragraph; a program reads it.' },
      document: 'WORD',
    },
    {
      label: { fr: 'Une phrase glissée sous une photo', en: 'A sentence slipped under a photograph' },
      input: { fr: 'La même phrase, en noir, recouverte par une image.', en: 'The same sentence, in black, covered by an image.' },
      document: 'PHOTO',
      fails: true,
      why: {
        fr: 'Le code cherche si la couleur change à la place du texte, et la photo la fait changer. Il ne sait pas que ce qu’on y voit n’est pas la phrase. C’est ce que le niveau N2 rattrape, en lisant la page comme le ferait une personne.',
        en: 'The code asks whether the colour changes where the text stands, and the photograph changes it. It cannot tell that what shows there is not the sentence. Level N2 catches this, by reading the page the way a person would.',
      },
    },
  ],
};
