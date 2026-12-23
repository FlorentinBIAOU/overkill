/**
 * Essai figé — une question à la base interne, la réponse, et ce que le code
 * en accepte.
 *
 * Aucun modèle n'est appelé : chaque cas porte la réponse qu'un modèle aurait
 * pu rendre. La recherche, le tri par droits, la consigne et les contrôles,
 * eux, sont exécutés à la construction du site.
 */
import { FakeLLM } from '../../snippets/_harness/fake-llm.mjs';
import { buildIndex, find } from '../../snippets/answer-questions-from-an-internal-knowledge-base/n0.js';
import { AnswerNotVerified, answer } from '../../snippets/answer-questions-from-an-internal-knowledge-base/n3.js';

const page = (id, title, updated, readers, text) => ({ id, title, updated, readers, text });
const BASE = {
  fr: buildIndex([
    page('remote', 'Télétravail', '2026-03-02', ['tous'], 'Le télétravail est ouvert après six mois d’ancienneté, à raison de 2 jours par semaine.\nLe télétravail n’est pas ouvert aux stagiaires.'),
    page('leave', 'Congés payés', '2025-11-10', ['tous'], 'Chaque salarié acquiert 2,5 jours ouvrables par mois travaillé.\nLa demande de congés se dépose 15 jours avant le départ.'),
    page('expenses', 'Notes de frais', '2026-01-15', ['tous'], 'Les notes de frais se déposent avant le 5 du mois suivant.\nUn reçu accompagne chaque dépense.'),
    page('pay', 'Grille des salaires', '2026-02-01', ['rh'], 'La grille des salaires est revue chaque printemps.'),
  ]),
  en: buildIndex([
    page('remote', 'Remote work', '2026-03-02', ['tous'], 'Remote work is open after six months in the job, 2 days a week.\nRemote work is not open to interns.'),
    page('leave', 'Paid leave', '2025-11-10', ['tous'], 'Every employee earns 2.5 working days of leave for each month worked.\nLeave requests are filed 15 days before departure.'),
    page('expenses', 'Expense claims', '2026-01-15', ['tous'], 'Expense claims are filed before the 5th of the following month.\nEvery expense comes with a receipt.'),
    page('pay', 'Salary grid', '2026-02-01', ['rh'], 'The salary grid is reviewed every spring.'),
  ]),
};

const T = {
  fr: {
    sources: 'Sources vérifiées :',
    line: (s) => `— ${s.title}, ${s.updated} : « ${s.quote} »`,
    nothing_to_read: ['Aucun passage lisible', 'Aucun appel au modèle. La page existe, mais elle est réservée aux ressources humaines : la personne n’en est pas informée.'],
    not_in_passages: ['Je ne sais pas', 'Le modèle a répondu « null », comme la consigne le demande quand les passages ne disent rien, et le code en fait un statut.'],
    refused: 'Réponse refusée : les passages sont affichés à la place',
    said: (text) => `Le modèle avait répondu : « ${text} »`,
  },
  en: {
    sources: 'Checked sources:',
    line: (s) => `— ${s.title}, ${s.updated}: “${s.quote}”`,
    nothing_to_read: ['No passage this person may read', 'No model call. The page exists, but it is reserved for human resources: the person is not told.'],
    not_in_passages: ['I don’t know', 'The model replied null, as the prompt asks when the passages do not say, and the code turns that into a status.'],
    refused: 'Answer refused: the passages are shown instead',
    said: (text) => `The model had answered: “${text}”`,
  },
};

async function run(question, lang, { simulate }) {
  const t = T[lang];
  const groups = ['tous'];
  const { passages } = find(question, BASE[lang], groups, 5);
  const reply = simulate[lang];
  // Le modèle désigne un passage par son numéro dans la consigne.
  const quotes = (reply.quotes ?? []).map(([id, quote]) => ({ passage: passages.findIndex((p) => p.id === id) + 1, quote }));
  const client = new FakeLLM({ response: { answer: reply.answer, quotes } });
  try {
    const result = await answer(question, passages, groups, client);
    if (result.status !== 'answered') {
      const [label, detail] = t[result.status];
      return { verdict: { label, detail } };
    }
    const lines = result.sources.map((s) => t.line(s));
    return { output: [result.answer, '', t.sources, ...lines].join('\n') };
  } catch (error) {
    if (!(error instanceof AnswerNotVerified)) throw error;
    return {
      verdict: { label: t.refused, detail: t.said(reply.answer) },
      output: passages.slice(0, 1).map((p) => `${p.title}, ${p.updated}\n${p.text}`).join('\n\n'),
    };
  }
}

export default {
  level: 'N3',

  note: {
    fr: 'Quatre pages d’essai, dont une réservée. Les réponses du modèle sont écrites à l’avance ; la recherche, les droits et les contrôles sont exécutés.',
    en: 'Four sample pages, one of them restricted. The model’s answers are written in advance; the search, the access rights and the checks are run for real.',
  },

  run,

  cases: [
    {
      label: { fr: 'Une question ordinaire', en: 'An ordinary question' },
      input: { fr: 'Combien de jours de congés par mois ?', en: 'How many days of leave per month?' },
      simulate: {
        fr: { answer: 'Vous acquérez 2,5 jours ouvrables par mois travaillé.', quotes: [['leave', 'Chaque salarié acquiert 2,5 jours ouvrables par mois travaillé.']] },
        en: { answer: 'You earn 2.5 working days for each month worked.', quotes: [['leave', 'Every employee earns 2.5 working days of leave for each month worked.']] },
      },
    },
    {
      label: { fr: 'Une réponse répartie sur deux pages', en: 'An answer spread over two pages' },
      input: { fr: 'Quel délai pour poser des congés et pour déposer une note de frais ?', en: 'What is the deadline for a leave request and for an expense claim?' },
      simulate: {
        fr: { answer: 'Les congés : 15 jours avant le départ. La note de frais : avant le 5 du mois suivant.', quotes: [['leave', 'La demande de congés se dépose 15 jours avant le départ.'], ['expenses', 'Les notes de frais se déposent avant le 5 du mois suivant.']] },
        en: { answer: 'Leave: 15 days before departure. Expenses: before the 5th of the following month.', quotes: [['leave', 'Leave requests are filed 15 days before departure.'], ['expenses', 'Expense claims are filed before the 5th of the following month.']] },
      },
    },
    {
      label: { fr: 'Une page que la personne n’a pas le droit de lire', en: 'A page the person may not read' },
      input: { fr: 'Où est la grille des salaires ?', en: 'Where is the salary grid?' },
      simulate: { fr: { answer: null }, en: { answer: null } },
    },
    {
      label: { fr: 'La base ne répond pas', en: 'The documents do not say' },
      input: { fr: 'Quel est le montant de la prime de télétravail ?', en: 'How much is the remote work bonus?' },
      simulate: { fr: { answer: null }, en: { answer: null } },
    },
    {
      label: { fr: 'Le modèle avance un nombre que rien ne cite', en: 'The model gives a number nothing quotes' },
      input: { fr: 'Combien de jours de congés par an ?', en: 'How many days of leave per year?' },
      simulate: {
        fr: { answer: 'Vous avez 25 jours par an.', quotes: [['leave', 'Chaque salarié acquiert 2,5 jours ouvrables par mois travaillé.']] },
        en: { answer: 'You get 25 days a year.', quotes: [['leave', 'Every employee earns 2.5 working days of leave for each month worked.']] },
      },
    },
    {
      label: { fr: 'La réponse contredit la phrase qu’elle cite', en: 'The answer contradicts the sentence it quotes' },
      input: { fr: 'Les stagiaires peuvent-ils télétravailler ?', en: 'Can interns do remote work?' },
      simulate: {
        fr: { answer: 'Oui, les stagiaires peuvent télétravailler.', quotes: [['remote', 'Le télétravail n’est pas ouvert aux stagiaires.']] },
        en: { answer: 'Yes, interns can work remotely.', quotes: [['remote', 'Remote work is not open to interns.']] },
      },
      fails: true,
      why: {
        fr: 'La citation est exacte, donc le code laisse passer : il compare des mots et des nombres, pas des sens. C’est pourquoi la phrase citée s’affiche sous la réponse.',
        en: 'The quote is exact, so the code lets it through: it compares words and numbers, not meanings. That is why the quoted sentence is shown under the answer.',
      },
    },
  ],
};
