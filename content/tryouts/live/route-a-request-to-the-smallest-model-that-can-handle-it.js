import { buildTable } from '../../snippets/route-a-request-to-the-smallest-model-that-can-handle-it/n0.js';

const PRIX = { small: 1, large: 20 };
const COUT_PAR_DEFAUT = 100;

const T = {
  fr: {
    colonnes: ['Tâche', 'Réussies par le petit', 'Réussies par le gros', 'Modèle retenu'],
    modele: { small: 'petit', large: 'gros' },
    note: (cout) => `Une mauvaise réponse coûte ici ${cout} appels au petit modèle ; un appel au gros en coûte ${PRIX.large}.`,
    erreur: 'Une ligne par tâche : nom | exemples | réussis par le petit | réussis par le gros. De 100 exemples en tout à 5000 par ligne.',
  },
  en: {
    colonnes: ['Task', 'Passed by the small one', 'Passed by the large one', 'Model chosen'],
    modele: { small: 'small', large: 'large' },
    note: (cout) => `Here one bad answer costs ${cout} calls to the small model; one call to the large one costs ${PRIX.large}.`,
    erreur: 'One line per task: name | examples | passed by the small one | passed by the large one. From 100 examples in all to 5000 a line.',
  },
};

/** « tâche | exemples | petit | gros », et une ligne facultative « erreur = 500 ». */
function lire(texte) {
  let cout = COUT_PAR_DEFAUT;
  const taches = [];
  for (const ligne of texte.split('\n').filter((l) => l.trim())) {
    const reglage = /^\s*(?:erreur|mistake)\s*=\s*(\d+)\s*$/i.exec(ligne);
    if (reglage) {
      cout = Number(reglage[1]);
      continue;
    }
    const [nom, ...nombres] = ligne.split('|').map((champ) => champ.trim());
    const [total, petit, gros] = nombres.map(Number);
    const entiers = nombres.length === 3 && [total, petit, gros].every(Number.isInteger);
    if (!nom || !entiers || total < 1 || total > 5000 || Math.min(petit, gros) < 0 || Math.max(petit, gros) > total) return null;
    taches.push({ nom, total, small: petit, large: gros });
  }
  return taches.length && cout > 0 ? { cout, taches } : null;
}

export default {
  level: 'N0',

  note: {
    fr: 'Une ligne par tâche : nom | exemples | réussis par le petit | réussis par le gros. La ligne « erreur = 500 » change le coût d’une mauvaise réponse. Une tâche qui a peu d’exemples est jugée surtout sur les autres. Aucun modèle n’est appelé. Les comptes des trois premiers cas sont inventés, ceux du dernier sont publics.',
    en: 'One line per task: name | examples | passed by the small one | passed by the large one. The line “mistake = 500” changes what a bad answer costs. A task with few examples is judged mostly on the others. No model is called. The counts in the first three cases are made up, those in the last one are public.',
  },

  run(input, lang) {
    const t = T[lang];
    const lu = lire(input);
    if (!lu || lu.taches.reduce((somme, tache) => somme + tache.total, 0) < 100) return { error: t.erreur };
    const trials = lu.taches.flatMap((tache, rang) => ['small', 'large'].flatMap((model) =>
      Array.from({ length: tache.total }, (_, i) => ({ task: rang, model, request: `${i}`, passed: i < tache[model] }))));
    const { tasks } = buildTable(trials, PRIX, lu.cout);
    return {
      rows: {
        columns: t.colonnes,
        rows: lu.taches.map((tache, rang) => {
          const { to } = tasks.get(rang);
          return [tache.nom, `${tache.small} / ${tache.total}`, `${tache.large} / ${tache.total}`, { v: t.modele[to], caught: to === 'small' }];
        }),
      },
      note: t.note(lu.cout),
    };
  },

  cases: [
    {
      label: { fr: 'Une tâche facile, une tâche difficile', en: 'An easy task, a hard one' },
      input: { fr: 'traduire une note | 120 | 114 | 119\ncomparer deux contrats | 120 | 71 | 112', en: 'translate a note | 120 | 114 | 119\ncompare two contracts | 120 | 71 | 112' },
    },
    {
      label: { fr: 'Sans un échec, mais sur cinq exemples', en: 'Not one failure, but on five examples' },
      input: { fr: 'erreur = 300\ntraduire une note | 120 | 114 | 119\ncomparer deux contrats | 120 | 71 | 112\nrépondre à un avis | 5 | 5 | 5', en: 'mistake = 300\ntranslate a note | 120 | 114 | 119\ncompare two contracts | 120 | 71 | 112\nanswer a review | 5 | 5 | 5' },
    },
    {
      label: { fr: 'La même tâche facile, mais une erreur coûte cher', en: 'The same easy task, but a mistake is dear' },
      input: { fr: 'erreur = 1000\ntraduire une note | 120 | 114 | 119', en: 'mistake = 1000\ntranslate a note | 120 | 114 | 119' },
    },
    {
      label: { fr: 'Une tâche qui mélange facile et difficile', en: 'One task mixing easy and hard' },
      input: { fr: 'questions de marketing | 234 | 216 | 217', en: 'marketing questions | 234 | 216 | 217' },
      fails: true,
      why: {
        fr: 'Résultats publics de l’examen MMLU. Le petit modèle reçoit toute la tâche, y compris les 18 questions qu’il rate : la table décide pour la tâche, jamais pour une question.',
        en: 'Public results on the MMLU exam. The small model gets the whole task, including the 18 questions it fails: the table decides for the task, never for one question.',
      },
    },
  ],
};
