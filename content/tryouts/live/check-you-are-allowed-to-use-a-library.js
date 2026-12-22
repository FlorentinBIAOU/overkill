/**
 * Live tryout: one library per line, "name: declared licence".
 */
import { checkLicences } from '../../snippets/check-you-are-allowed-to-use-a-library/n0.js';

const ACCEPTED = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MIT-CMU'];
const T = {
  fr: {
    reason: {
      'no-licence-found': 'aucune licence trouvée',
      'not-an-spdx-expression': 'pas une expression SPDX',
      'not-in-the-accepted-list': 'hors de la liste',
    },
    ok: 'acceptée',
    columns: ['Bibliothèque', 'Licence déclarée', 'Résultat'],
    decision: { 'all-accepted': 'Tout est dans la liste', 'to-review': 'À examiner', 'nothing-checked': 'Rien à vérifier' },
  },
  en: {
    reason: {
      'no-licence-found': 'no licence found',
      'not-an-spdx-expression': 'not an SPDX expression',
      'not-in-the-accepted-list': 'not in the list',
    },
    ok: 'accepted',
    columns: ['Library', 'Declared licence', 'Result'],
    decision: { 'all-accepted': 'Everything is in the list', 'to-review': 'To review', 'nothing-checked': 'Nothing to check' },
  },
};

function run(input, lang) {
  const t = T[lang];
  const packages = input.split('\n').filter((line) => line.trim()).map((line) => {
    const [name, ...rest] = line.split(':');
    return { name: name.trim(), licence: rest.join(':').trim() };
  });
  const rows = packages.map((p) => {
    const flag = checkLicences([p], ACCEPTED).flagged[0];
    return [p.name, p.licence, { v: flag ? t.reason[flag.reason] : t.ok, caught: Boolean(flag) }];
  });
  return {
    rows: { columns: t.columns, rows },
    verdict: { label: t.decision[checkLicences(packages, ACCEPTED).decision], detail: ACCEPTED.join(', ') },
  };
}

export default {
  level: 'N0',
  note: {
    fr: 'Une bibliothèque par ligne, « nom: licence ». La liste acceptée de la démonstration est affichée sous le résultat.',
    en: 'One library per line, “name: licence”. The accepted list used here is shown under the result.',
  },
  run,
  cases: [
    {
      label: { fr: 'Trois bibliothèques courantes', en: 'Three common libraries' },
      input: 'click: BSD-3-Clause\nattrs: MIT\ncryptography: Apache-2.0 OR BSD-3-Clause',
    },
    {
      label: { fr: '« ou » laisse le choix, « et » non', en: '“or” leaves a choice, “and” does not' },
      input: 'dompurify: (MPL-2.0 OR Apache-2.0)\nregex: Apache-2.0 AND CNRI-Python',
    },
    {
      label: { fr: 'Licence absente ou écrite en toutes lettres', en: 'Licence missing or written out in words' },
      input: 'jusText: The BSD 2-Clause License\ndateparser: BSD\nma-lib:',
    },
    {
      label: { fr: 'Du code embarqué sous d’autres termes', en: 'Code shipped inside under other terms' },
      input: 'pillow: MIT-CMU',
      fails: true,
      why: {
        fr: 'Pillow déclare « MIT-CMU » et passe. Son fichier LICENSE reprend aussi les termes de bibliothèques livrées avec elle, dont FreeType : le contrôle ne lit que la déclaration.',
        en: 'Pillow declares “MIT-CMU” and passes. Its LICENSE file also carries the terms of libraries shipped with it, FreeType among them: the check reads the declaration only.',
      },
    },
  ],
};
