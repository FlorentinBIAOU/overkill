/**
 * Essai interactif : retrouver l'origine d'un passage cité.
 *
 * Le vrai extrait du niveau recommandé, sur deux documents fictifs.
 */
import { findSource } from '../../snippets/find-where-a-quoted-passage-comes-from/n0.js';

const DOCS = {
  fr: [
    { id: 'Conditions de vente', text: 'Le client dispose d’un délai de rétractation de 14 jours à compter de la livraison. Le contrat n’est pas renouvelable par tacite reconduction.' },
    { id: 'Note produit', text: 'Rien ne montre que cette housse est étanche sous une pluie battante.' },
  ],
  en: [
    { id: 'Terms of sale', text: 'The customer has a withdrawal period of 14 days from the date of delivery. The contract is not renewed by tacit agreement.' },
    { id: 'Product note', text: 'Nothing shows that this cover is waterproof in heavy rain.' },
  ],
};

const T = {
  fr: {
    columns: ['Document', 'Résultat', 'Passage de la source', 'Cité → source'],
    status: { found: 'trouvé sans écart', altered: 'modifié' },
    none: 'Aucun passage à montrer',
    reason: {
      'the quote holds no word': 'Collez une citation : il n’y a encore aucun mot à chercher.',
      'the quote has an ellipsis inside: search each part on its own': 'Rien n’a été cherché : la citation contient des points de suspension. Collez chaque morceau à part.',
      'quote longer than 120 words: search it in parts': 'Rien n’a été cherché : la citation dépasse 120 mots. Collez-la par morceaux.',
      'a quote of fewer than four words is only searched word for word': 'Aucun des documents ne contient ces mots à la suite. Sous quatre mots, la recherche n’admet aucun écart.',
      'no passage within the tolerance': 'Aucun des documents ne contient ces mots, même à trois mots près sur dix.',
      'no document was searched': 'Aucun document n’a été cherché.',
    },
    nothing: '(rien)',
  },
  en: {
    columns: ['Document', 'Result', 'Source passage', 'Quoted → source'],
    status: { found: 'found, no difference', altered: 'altered' },
    none: 'No passage to show',
    reason: {
      'the quote holds no word': 'Paste a quote: there is no word to search for yet.',
      'the quote has an ellipsis inside: search each part on its own': 'Nothing was searched: the quote has an ellipsis inside. Paste each part on its own.',
      'quote longer than 120 words: search it in parts': 'Nothing was searched: the quote is over 120 words. Paste it in parts.',
      'a quote of fewer than four words is only searched word for word': 'No document holds these words in a row. Below four words, no difference is allowed.',
      'no passage within the tolerance': 'No document holds these words, even with three words in ten changed.',
      'no document was searched': 'No document was searched.',
    },
    nothing: '(nothing)',
  },
};

export default {
  level: 'N0',
  note: {
    fr: 'Deux documents fictifs. Collez une citation.',
    en: 'Two made-up documents. Paste a quote.',
  },
  run(quote, lang) {
    const t = T[lang];
    const { matches, reason } = findSource(quote, DOCS[lang]);
    if (!matches.length) return { verdict: { label: t.none, detail: t.reason[reason] } };
    const rows = matches.map((m) => [
      m.id,
      { v: t.status[m.status], caught: true },
      m.passage,
      m.differences.map((d) => `${d.quoted || t.nothing} → ${d.source || t.nothing}`).join(' ; '),
    ]);
    return { rows: { columns: t.columns, rows } };
  },
  cases: [
    {
      label: { fr: 'La phrase telle quelle', en: 'The sentence as it is' },
      input: { fr: 'délai de rétractation de 14 jours à compter de la livraison', en: 'withdrawal period of 14 days from the date of delivery' },
    },
    {
      label: { fr: 'Un chiffre changé', en: 'A changed figure' },
      input: { fr: 'Le client dispose d’un délai de rétractation de 30 jours à compter de la livraison', en: 'The customer has a withdrawal period of 30 days from the date of delivery' },
    },
    {
      label: { fr: 'Une négation retirée', en: 'A removed negation' },
      input: { fr: 'Le contrat est renouvelable par tacite reconduction', en: 'The contract is renewed by tacit agreement' },
    },
    {
      label: { fr: 'Le sens retourné', en: 'The meaning reversed' },
      input: { fr: 'cette housse est étanche sous une pluie battante', en: 'this cover is waterproof in heavy rain' },
      fails: true,
      why: {
        fr: 'Les mots sont bien dans la note, à la suite : le résultat dit « trouvé sans écart ». La note dit pourtant que rien ne le montre, et ces mots-là sont restés hors de la citation.',
        en: 'The words are in the note, one after the other, so the result says “found, no difference”. Yet the note says nothing shows it, and those words were left outside the quote.',
      },
    },
  ],
};
