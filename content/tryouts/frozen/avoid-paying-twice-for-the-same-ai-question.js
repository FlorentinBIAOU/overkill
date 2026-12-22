/**
 * Frozen tryout: a few questions asked one after the other.
 *
 * Frozen because the snippet keeps its answers in `node:sqlite`, which a browser
 * does not have. Every row is computed at build time by the real snippet on an
 * in-memory store. No model is called: each step carries the answer a model
 * double would give if the question reached it.
 */
import { AnswerCache } from '../../snippets/avoid-paying-twice-for-the-same-ai-question/n0.js';

const T = {
  fr: {
    source: {
      'new call, answer stored': 'appel payé',
      'the same request was answered before': 'resservie, gratuite',
    },
    columns: ['Qui', 'Question', 'Réponse reçue', 'Origine'],
    label: (paid, total) => `${paid} appel(s) payé(s) pour ${total} question(s)`,
  },
  en: {
    source: {
      'new call, answer stored': 'paid call',
      'the same request was answered before': 'reused, free',
    },
    columns: ['Who', 'Question', 'Answer received', 'Origin'],
    label: (paid, total) => `${paid} paid call(s) for ${total} question(s)`,
  },
};

const DAY = 86400;

async function run(input, lang, cas) {
  const t = T[lang];
  let now = 0;
  const cache = new AnswerCache(':memory:', 7 * DAY, () => now);
  const rows = [];
  let paid = 0;
  for (const step of cas.steps[lang]) {
    now = (step.day ?? 0) * DAY;
    const got = await cache.ask(step.who, { model: 'demo', question: step.question }, async () => step.answer);
    paid += got.paid ? 1 : 0;
    rows.push([step.who, step.question, got.answer, { v: t.source[got.source], caught: !got.paid }]);
  }
  cache.db.close();
  return { rows: { columns: t.columns, rows }, verdict: { label: t.label(paid, rows.length) } };
}

export default {
  level: 'N0',
  note: {
    fr: 'Aucun modèle n’est appelé : chaque réponse est écrite d’avance, comme si le modèle l’avait donnée. Le délai est fixé à sept jours.',
    en: 'No model is called: each answer is written in advance, as if the model had given it. The delay is set to seven days.',
  },
  run,
  cases: [
    {
      label: { fr: 'La même question revient', en: 'The same question comes back' },
      input: { fr: 'Awa pose deux fois la même question.', en: 'Awa asks the same question twice.' },
      steps: {
        fr: [
          { who: 'Awa', question: 'Quels sont vos horaires ?', answer: 'De 9 h à 19 h.' },
          { who: 'Awa', question: 'Quels sont vos horaires ?', answer: 'De 9 h à 19 h.' },
        ],
        en: [
          { who: 'Awa', question: 'What are your opening hours?', answer: '9 am to 7 pm.' },
          { who: 'Awa', question: 'What are your opening hours?', answer: '9 am to 7 pm.' },
        ],
      },
    },
    {
      label: { fr: 'Deux personnes, la même question', en: 'Two people, the same question' },
      input: { fr: 'Awa puis Paul demandent leur solde.', en: 'Awa then Paul ask for their balance.' },
      steps: {
        fr: [
          { who: 'Awa', question: 'Quel est mon solde ?', answer: 'Le solde de Awa est de 12.' },
          { who: 'Paul', question: 'Quel est mon solde ?', answer: 'Le solde de Paul est de 80.' },
        ],
        en: [
          { who: 'Awa', question: 'What is my balance?', answer: 'Awa’s balance is 12.' },
          { who: 'Paul', question: 'What is my balance?', answer: 'Paul’s balance is 80.' },
        ],
      },
    },
    {
      label: { fr: 'Deux questions contraires', en: 'Two opposite questions' },
      input: { fr: 'Un seul mot change, la réponse aussi.', en: 'One word changes, and so does the answer.' },
      steps: {
        fr: [
          { who: 'Awa', question: 'Puis-je annuler avant l’expédition ?', answer: 'Oui.' },
          { who: 'Awa', question: 'Puis-je annuler après l’expédition ?', answer: 'Non, renvoyez le colis.' },
        ],
        en: [
          { who: 'Awa', question: 'Can I cancel before shipping?', answer: 'Yes.' },
          { who: 'Awa', question: 'Can I cancel after shipping?', answer: 'No, send the parcel back.' },
        ],
      },
    },
    {
      label: { fr: 'La même question, posée autrement', en: 'The same question, reworded' },
      input: { fr: 'La phrase change, le besoin non.', en: 'The sentence changes, the need does not.' },
      steps: {
        fr: [
          { who: 'Awa', question: 'Quels sont vos horaires ?', answer: 'De 9 h à 19 h.' },
          { who: 'Awa', question: 'Vous ouvrez à quelle heure ?', answer: 'À 9 h.' },
        ],
        en: [
          { who: 'Awa', question: 'What are your opening hours?', answer: '9 am to 7 pm.' },
          { who: 'Awa', question: 'When do you open?', answer: 'At 9 am.' },
        ],
      },
    },
    {
      label: { fr: 'La même question, un autre jour', en: 'The same question, another day' },
      input: { fr: 'Samedi le magasin est ouvert, dimanche il est fermé.', en: 'The shop is open on Saturday and closed on Sunday.' },
      steps: {
        fr: [
          { who: 'Awa', question: 'Êtes-vous ouverts aujourd’hui ?', answer: 'Oui, jusqu’à 19 h.' },
          { who: 'Awa', question: 'Êtes-vous ouverts aujourd’hui ?', answer: 'Non, nous sommes fermés.', day: 1 },
        ],
        en: [
          { who: 'Awa', question: 'Are you open today?', answer: 'Yes, until 7 pm.' },
          { who: 'Awa', question: 'Are you open today?', answer: 'No, we are closed.', day: 1 },
        ],
      },
      fails: true,
      why: {
        fr: 'Dimanche, la réponse de samedi est resservie : le texte est le même, la bonne réponse non. Il faut mettre la date dans la demande, ou choisir un délai plus court.',
        en: 'On Sunday, Saturday’s answer is served again: the text is the same, the right answer is not. Put the date in the request, or choose a shorter delay.',
      },
    },
  ],
};
