import { readReview } from '../../snippets/gauge-the-sentiment-of-a-customer-review/n0.js';

const T = {
  fr: {
    positive: 'Positif', negative: 'Négatif', mixed: 'Mitigé', unknown: 'Inconnu',
    stars: 'D’après la note.', words: 'D’après les mots de la liste.', none: 'Aucun mot de la liste qui compte.', praise: 'Seulement des compliments de la liste, qui ne suffisent pas.',
    review: ' À relire par une personne.',
  },
  en: {
    positive: 'Positive', negative: 'Negative', mixed: 'Mixed', unknown: 'Unknown',
    stars: 'From the rating.', words: 'From the listed words.', none: 'No listed word that counts.', praise: 'Listed praise only, which is not enough.',
    review: ' A person should read it.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Commencez par une note, « 2/5 », « 4,5/5 » ou « 8/10 », pour la donner au code. Sans elle, il ne repère que quelques plaintes.',
    en: 'Start with a rating, “2/5”, “4.5/5” or “8/10”, to hand it to the code. Without one, it only spots a few complaints.',
  },

  run(input, lang) {
    const t = T[lang];
    const rated = /^\s*(\d+(?:[.,]\d+)?)\s*\/\s*(5|10|20)(?!\d)\s*/.exec(input);
    const got = rated
      ? readReview(input.slice(rated[0].length), Number(rated[1].replace(',', '.')), Number(rated[2]))
      : readReview(input);
    const why = got.source ? t[got.source] : got.words.length ? t.praise : t.none;
    return { verdict: { label: t[got.label], detail: why + (got.review ? t.review : '') } };
  },

  cases: [
    {
      label: { fr: 'Un avis sans note', en: 'A review without a rating' },
      input: { fr: 'Colis arrivé cassé, je suis très déçu.', en: 'Arrived broken, very disappointed.' },
    },
    {
      label: { fr: 'Un compliment sans note', en: 'Praise without a rating' },
      input: { fr: 'Très bon produit, je recommande', en: 'Very good product, I recommend it' },
    },
    {
      label: { fr: 'Une note qui contredit le texte', en: 'A rating that contradicts the text' },
      input: {
        fr: '1/5 Bravo, trois semaines pour recevoir un carton vide',
        en: '1/5 Great, three weeks to receive an empty box',
      },
    },
    {
      label: { fr: 'Un problème réglé, sans note', en: 'A solved problem, without a rating' },
      input: {
        fr: 'Problème réglé en une heure, merci',
        en: 'Problem solved within the hour, thank you',
      },
      fails: true,
      why: {
        fr: 'Le seul mot de la liste est « problème » : un client content ressort négatif, sans rien qui avertisse.',
        en: 'The only listed word is “problem”: a happy customer comes out negative, with nothing to warn you.',
      },
    },
  ],
};
