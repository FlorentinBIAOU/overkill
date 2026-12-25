/**
 * Essai interactif : repérer un texte copié d'un document à l'autre.
 *
 * Le vrai extrait du niveau recommandé, sur trois documents fictifs.
 */
import { sharedPassages } from '../../snippets/detect-copied-text-between-documents/n0.js';

const NOTICE = {
  fr: 'Ce document est fourni à titre d’information et ne remplace pas la notice du fabricant.',
  en: 'This document is provided for information only and does not replace the manufacturer’s manual.',
};
const FILTER = {
  fr: 'Rincez le filtre à l’eau claire une fois par semaine, puis laissez-le sécher à l’air libre avant de le remettre en place.',
  en: 'Rinse the filter under clear water once a week, then let it dry in the open air before putting it back in place.',
};
const DOCS = {
  fr: [
    { id: 'Guide d’entretien', text: `${FILTER.fr} Ne branchez jamais l’appareil tant que le filtre est humide. ${NOTICE.fr}` },
    { id: 'Bon de garantie', text: `La garantie couvre les pièces et la main-d’œuvre. ${NOTICE.fr}` },
    { id: 'Fiche pièces', text: `Le filtre et le joint se commandent séparément. ${NOTICE.fr}` },
  ],
  en: [
    { id: 'Care guide', text: `${FILTER.en} Never plug the device in while the filter is damp. ${NOTICE.en}` },
    { id: 'Warranty card', text: `The warranty covers parts and labour. ${NOTICE.en}` },
    { id: 'Parts sheet', text: `The filter and the seal are ordered separately. ${NOTICE.en}` },
  ],
};

const T = {
  fr: {
    columns: ['Document', 'Passage dans votre texte', 'Mots identiques', 'Vos mots → les siens', 'Entre guillemets chez vous', 'Documents qui l’ont'],
    none: 'Aucun passage commun à montrer',
    nothing: '(rien)',
    reason: {
      'the document has fewer words than min_words': 'Rien n’a été comparé : collez au moins dix mots.',
      'the document has more than 100,000 words': 'Rien n’a été comparé : le texte dépasse la taille admise.',
      'no other document was compared': 'Aucun autre document n’a été comparé.',
      'no shared passage of min_words words': 'Les trois documents ont été comparés. Aucun ne partage dix mots identiques avec votre texte, même par-dessus de petits changements.',
    },
  },
  en: {
    columns: ['Document', 'Passage in your text', 'Identical words', 'Your words → theirs', 'In quotation marks on your side', 'Documents that have it'],
    none: 'No shared passage to show',
    nothing: '(nothing)',
    reason: {
      'the document has fewer words than min_words': 'Nothing was compared: paste at least ten words.',
      'the document has more than 100,000 words': 'Nothing was compared: the text is over the size limit.',
      'no other document was compared': 'No other document was compared.',
      'no shared passage of min_words words': 'All three documents were compared. None shares ten identical words with your text, even across small changes.',
    },
  },
};

export default {
  level: 'N0',
  note: {
    fr: 'Trois documents fictifs autour d’un appareil ménager. Collez un texte à leur comparer.',
    en: 'Three made-up documents about a household device. Paste a text to compare with them.',
  },
  run(text, lang) {
    const t = T[lang];
    const { passages, reason } = sharedPassages(text, DOCS[lang]);
    if (!passages.length) return { verdict: { label: t.none, detail: t.reason[reason] } };
    const rows = passages.map((p) => [
      p.id,
      { v: p.here.text, caught: true },
      String(p.words),
      p.changes.map((c) => `${c.here || t.nothing} → ${c.there || t.nothing}`).join(' ; '),
      String(p.here.quoted),
      String(p.documents),
    ]);
    return { rows: { columns: t.columns, rows } };
  },
  cases: [
    {
      label: { fr: 'Quelques mots changés', en: 'A few words changed' },
      input: {
        fr: 'Conseil du jour : rincez le filtre à l’eau tiède une fois par semaine, puis laissez-le bien sécher à l’air libre avant de le remettre en place.',
        en: 'Tip of the day: rinse the filter under warm water once a week, then let it dry fully in the open air before putting it back in place.',
      },
    },
    {
      label: { fr: 'Une citation entre guillemets', en: 'A quotation in quotation marks' },
      input: { fr: `Le guide le dit : « ${FILTER.fr} » Nous l’avons suivi.`, en: `The guide says: “${FILTER.en}” We followed it.` },
    },
    {
      label: { fr: 'Une mention présente partout', en: 'A notice found everywhere' },
      input: { fr: `Voici notre devis pour la réparation. ${NOTICE.fr}`, en: `Here is our quote for the repair. ${NOTICE.en}` },
    },
    {
      label: { fr: 'Le conseil reformulé', en: 'The tip reworded' },
      input: {
        fr: 'Chaque semaine, passez le filtre sous le robinet et attendez qu’il soit sec pour le remonter.',
        en: 'Every week, hold the filter under the tap and wait until it is dry before you refit it.',
      },
      fails: true,
      why: {
        fr: 'C’est la même consigne que dans le guide, dite avec d’autres mots. Les suites de mots n’ont plus rien en commun, et le rapport ne montre rien.',
        en: 'It is the same instruction as in the guide, said in other words. The runs of words no longer have anything in common, and the report shows nothing.',
      },
    },
  ],
};
