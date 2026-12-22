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
    none: 'Aucun passage trouvé',
    detail: 'Aucun des documents ne contient ces mots, même à quelques mots près.',
    nothing: '(rien)',
  },
  en: {
    columns: ['Document', 'Result', 'Source passage', 'Quoted → source'],
    status: { found: 'found, no difference', altered: 'altered' },
    none: 'No passage found',
    detail: 'No document holds these words, even allowing for a few changes.',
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
    const { matches } = findSource(quote, DOCS[lang]);
    if (!matches.length) return { verdict: { label: t.none, detail: t.detail } };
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
