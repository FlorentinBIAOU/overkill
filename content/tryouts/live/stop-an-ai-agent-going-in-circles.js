import { check } from '../../snippets/stop-an-ai-agent-going-in-circles/n0.js';

const TEXTES = {
  fr: { continue: 'Le travail continue', stop: 'Arrêt', rang: (n) => `Arrêt à l’étape ${n}.`, lues: (n) => `Étapes lues : ${n}.` },
  en: { continue: 'The run continues', stop: 'Stop', rang: (n) => `Stopped at step ${n}.`, lues: (n) => `Steps read: ${n}.` },
};

// One step per line: tool | arguments | result.
const lire = (texte) =>
  texte
    .split('\n')
    .filter((ligne) => ligne.trim())
    .map((ligne) => {
      const [tool, args = '', ...reste] = ligne.split('|').map((champ) => champ.trim());
      return { tool, args, result: reste.join('|') };
    });

export default {
  level: 'N0',

  note: {
    fr: 'Une étape par ligne : outil | arguments | résultat. Aucun outil n’est lancé, et la raison affichée est celle de l’extrait, en anglais.',
    en: 'One step per line: tool | arguments | result. No tool is run.',
  },

  run(input, lang) {
    const etapes = lire(input);
    const textes = TEXTES[lang];
    let rang = 0;
    let rendu = check([]);
    while (rang < etapes.length && rendu.decision === 'continue') rendu = check(etapes.slice(0, ++rang));
    return {
      verdict: { label: textes[rendu.decision], detail: rendu.reason },
      note: rendu.decision === 'stop' ? textes.rang(rang) : textes.lues(etapes.length),
    };
  },

  cases: [
    {
      label: { fr: 'Le même test, le même échec', en: 'Same test, same failure' },
      input: 'edit | total.py | saved\nrun | pytest | 1 failed in 0.42s\nedit | total.py | saved\nrun | pytest | 1 failed in 0.39s\nedit | total.py | saved\nrun | pytest | 1 failed in 0.40s',
    },
    {
      label: { fr: 'Deux échecs, puis la réussite', en: 'Two failures, then success' },
      input: 'fetch | /orders | timeout\nfetch | /orders | timeout\nfetch | /orders | 200 OK',
    },
    {
      label: { fr: 'Une attente qui avance', en: 'A wait that moves forward' },
      input: 'job_status | 7 | running, 10%\njob_status | 7 | running, 40%\njob_status | 7 | running, 70%',
    },
    {
      label: { fr: 'La même recherche, reformulée', en: 'The same search, reworded' },
      input: 'search | refund policy | no result\nsearch | policy for refunds | no result\nsearch | refunds rules | no result\nsearch | how to refund | no result',
      fails: true,
      why: {
        fr: 'L’agent cherche la même chose sans rien trouver, mais chaque appel diffère du précédent : aucune boucle n’est vue, et seul le plafond arrêtera.',
        en: 'The agent keeps looking for the same thing and finding nothing, but each call differs from the last: no loop is seen, and only the cap will stop it.',
      },
    },
  ],
};
