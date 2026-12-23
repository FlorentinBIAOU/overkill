import { readReview } from '../../snippets/gauge-the-sentiment-of-a-customer-review/n0.js';

const T = {
  fr: {
    positive: 'Positif', negative: 'Négatif', mixed: 'Mitigé', unknown: 'Inconnu',
    stars: 'D’après la note.', words: 'D’après les mots de la liste.', none: 'Aucun mot de la liste.',
    review: ' À relire par une personne.',
  },
  en: {
    positive: 'Positive', negative: 'Negative', mixed: 'Mixed', unknown: 'Unknown',
    stars: 'From the rating.', words: 'From the listed words.', none: 'No listed word.',
    review: ' A person should read it.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Commencez par une note, « 2/5 », pour la donner au code. Sans elle, seuls les mots de la liste comptent.',
    en: 'Start with a rating, “2/5”, to hand it to the code. Without one, only the listed words count.',
  },

  run(input, lang) {
    const t = T[lang];
    const rated = /^\s*([1-5])\s*\/\s*5\s*/.exec(input);
    const got = readReview(rated ? input.slice(rated[0].length) : input, rated ? Number(rated[1]) : null);
    const why = got.source === null ? t.none : t[got.source];
    return { verdict: { label: t[got.label], detail: why + (got.review ? t.review : '') } };
  },

  cases: [
    {
      label: { fr: 'Un avis sans note', en: 'A review without a rating' },
      input: { fr: 'Colis arrivé cassé, je suis très déçu.', en: 'Arrived broken, very disappointed.' },
    },
    {
      label: { fr: 'Une négation qui renverse le mot', en: 'A negation that flips the word' },
      input: { fr: 'Franchement pas terrible', en: 'Not good at all' },
    },
    {
      label: { fr: 'Une note qui contredit le texte', en: 'A rating that contradicts the text' },
      input: {
        fr: '1/5 Bravo, trois semaines pour recevoir un carton vide',
        en: '1/5 Great, three weeks to receive an empty box',
      },
    },
    {
      label: { fr: 'La même ironie sans la note', en: 'The same irony without the rating' },
      input: {
        fr: 'Bravo, trois semaines pour recevoir un carton vide',
        en: 'Great, three weeks to receive an empty box',
      },
      fails: true,
      why: {
        fr: 'Le seul mot de la liste est « bravo » : l’avis ressort positif, sans rien qui avertisse.',
        en: 'The only listed word is “great”: the review comes out positive, with nothing to warn you.',
      },
    },
  ],
};
