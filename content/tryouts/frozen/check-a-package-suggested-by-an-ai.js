/**
 * Essai figé — vérifier un paquet conseillé par une IA.
 *
 * Figé parce que le vrai contrôle interroge npm ou PyPI. Les registres sont ici
 * un double local : dates, nombres de versions et retraits sont ceux que les
 * deux registres rendaient le 22 décembre 2026, et l'âge est compté à ce jour.
 * Les sorties sont calculées à la construction du site par le vrai extrait.
 */
import { checkPackage } from '../../snippets/check-a-package-suggested-by-an-ai/n0.js';

const JOUR = '2026-12-22';

/* Les paquets que le projet emploie déjà. */
const CONNUS = { npm: ['express', 'lodash', 'react'], pypi: ['requests', 'pyjwt'] };

/* Première version, nombre de versions, mention de dépréciation. */
const NPM = {
  express: ['2010-12-29', 290],
  'react-codeshift': ['2026-01-14', 1],
  loadsh: ['2018-09-13', 4, 'This is a typosquat on the popular Lodash package.'],
};
const PYPI = { jwt: ['2014-04-16', 18] };

async function fetchDocument(url) {
  const [registre, table] = url.includes('npmjs') ? ['npm', NPM] : ['pypi', PYPI];
  const nom = url.split('/').filter(Boolean).at(-1);
  if (!table[nom]) return null;
  const [premiere, nombre, deprecated] = table[nom];
  const versions = Array.from({ length: nombre }, (_, i) => `1.0.${i}`);
  if (registre === 'pypi') {
    return { name: nom, versions, files: versions.map(() => ({ 'upload-time': premiere, yanked: false })) };
  }
  return {
    name: nom,
    'dist-tags': { latest: versions.at(-1) },
    versions: Object.fromEntries(versions.map((v) => [v, { deprecated }])),
    time: Object.fromEntries(versions.map((v) => [v, premiere])),
  };
}

const T = {
  fr: {
    decisions: { missing: 'Rien à installer', unchecked: 'Non vérifié', review: 'À relire avant d’installer', 'no-objection': 'Sans objection' },
    raisons: {
      'not-in-registry': 'le registre ne connaît pas ce nom',
      'no-release-to-install': 'aucune version à installer',
      'not-a-bare-package-name': 'ce n’est pas un nom de paquet seul',
      'registry-not-read': 'le registre n’a pas pu être lu',
      'first-release-recent': 'première version récente',
      'few-releases': 'moins de trois versions',
      'deprecated-or-archived': 'déprécié ou archivé',
      'close-to-known-name': 'nom proche d’un paquet que vous employez',
    },
    depuis: (r) => `première version le ${r.firstRelease}, versions publiées : ${r.releases}`,
  },
  en: {
    decisions: { missing: 'Nothing to install', unchecked: 'Not checked', review: 'Look before installing', 'no-objection': 'No objection' },
    raisons: {
      'not-in-registry': 'the registry does not know this name',
      'no-release-to-install': 'no release to install',
      'not-a-bare-package-name': 'this is not a bare package name',
      'registry-not-read': 'the registry could not be read',
      'first-release-recent': 'first release is recent',
      'few-releases': 'fewer than three releases',
      'deprecated-or-archived': 'deprecated or archived',
      'close-to-known-name': 'close to a package you already use',
    },
    depuis: (r) => `first release on ${r.firstRelease}, releases published: ${r.releases}`,
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Les registres sont un double local, qui rend ce que npm et PyPI rendaient le 22 décembre 2026. Le projet fictif emploie déjà express, lodash, react, requests et PyJWT.',
    en: 'The registries are a local double that returns what npm and PyPI returned on 22 December 2026. The made-up project already uses express, lodash, react, requests and PyJWT.',
  },

  async run(input, lang) {
    const t = T[lang];
    const [registre, nom] = input.startsWith('pip install ') ? ['pypi', input.slice(12)] : ['npm', input.slice(12)];
    const rapport = await checkPackage(nom, registre, CONNUS[registre], { today: JOUR, fetchDocument });
    const details = rapport.reasons.map((r) => t.raisons[r]);
    if (rapport.firstRelease) details.push(t.depuis(rapport));
    return {
      verdict: { label: t.decisions[rapport.decision], detail: details.join(lang === 'fr' ? ' ; ' : '; ') },
      output: JSON.stringify(rapport, null, 2),
    };
  },

  cases: [
    {
      label: { fr: 'Un paquet installé tous les jours', en: 'A package installed every day' },
      input: 'npm install express',
    },
    {
      label: { fr: 'Un nom que le registre ne connaît pas', en: 'A name the registry does not know' },
      input: 'pip install huggingface-cli',
    },
    {
      label: { fr: 'Un nom qui existe, avec une seule version', en: 'A name that exists, with a single release' },
      input: 'npm install react-codeshift',
    },
    {
      label: { fr: 'Deux lettres inversées', en: 'Two letters swapped' },
      input: 'npm install loadsh',
    },
    {
      label: { fr: 'Un paquet ancien, mais pas celui qu’on voulait', en: 'An old package, but not the one you meant' },
      input: 'pip install jwt',
      fails: true,
      why: {
        fr: 'Le paquet jwt existe depuis 2014 et publie régulièrement : rien dans le registre ne le distingue d’un bon choix. Mais du code qui écrit « import jwt » attend souvent PyJWT, qui s’installe sous le nom pyjwt. Seule la documentation de la bibliothèque voulue donne le bon nom.',
        en: 'The jwt package has existed since 2014 and has a steady list of releases: nothing in the registry sets it apart from a good choice. But code that says “import jwt” often expects PyJWT, which installs under the name pyjwt. Only the documentation of the library you meant gives the right name.',
      },
    },
  ],
};
