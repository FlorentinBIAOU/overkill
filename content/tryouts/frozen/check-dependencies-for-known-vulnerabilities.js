/**
 * Essai figé — savoir si une bibliothèque utilisée a une faille connue.
 *
 * Figé parce que le vrai contrôle interroge OSV.dev. La base est ici un double
 * local, qui rend des identifiants relevés sur OSV.dev le 22 décembre 2026,
 * deux au plus par version. Les sorties sont calculées par le vrai extrait.
 */
import { checkDependencies } from '../../snippets/check-dependencies-for-known-vulnerabilities/n0.js';

const OSV = {
  'Django 4.2.9': ['GHSA-2mcm-79hx-8fxw', 'GHSA-33mw-q7rj-mjwj'],
  'express 4.17.1': ['GHSA-qw6h-vgh9-j6wx', 'GHSA-rv95-896h-c2vc'],
  'pillow 9.0.0': ['GHSA-22hg-r758-rrw9', 'GHSA-254f-3936-288h'],
};

const base = async (queries) => ({
  results: queries.map((q) => ({ vulns: (OSV[`${q.package.name} ${q.version}`] ?? []).map((id) => ({ id })) })),
});
const panne = async () => { throw new Error('OSV ne répond pas'); };

const T = {
  fr: {
    decisions: { affected: 'Des avis concernent ces versions', incomplete: 'Contrôle incomplet', 'none-reported': 'Aucun avis rendu' },
    bilan: (r) => `versions vérifiées : ${r.checked} ; signalées : ${r.affected.length} ; non vérifiées : ${r.skipped.length}`,
  },
  en: {
    decisions: { affected: 'Advisories concern these versions', incomplete: 'Check incomplete', 'none-reported': 'No advisory returned' },
    bilan: (r) => `versions checked: ${r.checked}; flagged: ${r.affected.length}; not checked: ${r.skipped.length}`,
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'La base est un double local, qui rend des identifiants relevés sur OSV.dev le 22 décembre 2026, deux au plus par version.',
    en: 'The database is a local double that returns identifiers read from OSV.dev on 22 December 2026, two per version at most.',
  },

  async run(input, lang, cas) {
    const rapport = await checkDependencies(input, cas?.simulate?.outage ? panne : base);
    return {
      verdict: { label: T[lang].decisions[rapport.decision], detail: T[lang].bilan(rapport) },
      output: JSON.stringify(rapport, null, 2),
    };
  },

  cases: [
    {
      label: { fr: 'Un requirements.txt ordinaire', en: 'An ordinary requirements.txt' },
      input: 'Django==4.2.9\nasgiref==3.8.1',
    },
    {
      label: { fr: 'Un package-lock.json, avec une dépendance tirée de git', en: 'A package-lock.json, with one dependency from git' },
      input: JSON.stringify({ lockfileVersion: 3, packages: {
        '': { name: 'atelier' },
        'node_modules/express': { version: '4.17.1' },
        'node_modules/ma-lib': { version: '1.0.0', resolved: 'git+ssh://git@github.com/atelier/ma-lib.git' },
      } }, null, 2),
    },
    {
      label: { fr: 'Des versions non figées', en: 'Versions that are not pinned' },
      input: 'django>=4.2\nflask',
    },
    {
      label: { fr: 'Le service ne répond pas', en: 'The service does not answer' },
      input: 'Django==4.2.9',
      simulate: { outage: true },
    },
    {
      label: { fr: 'Une bibliothèque dérivée sous un autre nom', en: 'A derived library under another name' },
      input: 'pillow-simd==9.0.0.post1',
      fails: true,
      why: {
        fr: 'Pillow-SIMD est dérivé de Pillow, mais OSV ne rend aucun avis sous ce nom, alors qu’il en rend pour pillow 9.0.0. La réponse vide ressemble à celle d’une version saine.',
        en: 'Pillow-SIMD is derived from Pillow, yet OSV returns no advisory under that name, while it does for pillow 9.0.0. The empty answer looks like that of a sound version.',
      },
    },
  ],
};
