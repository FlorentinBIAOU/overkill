/**
 * Live tryout: one file per line, "path, lines added, lines removed". The lines
 * are turned into what git would print, then handed to the real snippet.
 */
import { decide } from '../../snippets/decide-whether-a-change-needs-human-review/n0.js';

const SKIP = ['docs/**', 'README.md'];
const T = {
  fr: {
    reason: {
      'guarded-name': 'nom toujours relu',
      'not-a-text-document': 'pas un document texte',
      'not-in-the-skip-list': 'hors de vos motifs',
      'over-the-line-limit': 'trop de lignes',
      'input-not-understood': 'entrée non comprise',
    },
    decision: { review: 'À relire', 'can-skip': 'Relecture non exigée', 'nothing-checked': 'Rien à examiner' },
    ok: 'peut passer', columns: ['Fichier', 'Résultat'], all: 'ensemble', motifs: 'Motifs',
  },
  en: {
    reason: {
      'guarded-name': 'name always reviewed',
      'not-a-text-document': 'not a text document',
      'not-in-the-skip-list': 'outside your patterns',
      'over-the-line-limit': 'too many lines',
      'input-not-understood': 'input not understood',
    },
    decision: { review: 'Review it', 'can-skip': 'Review not required', 'nothing-checked': 'Nothing to examine' },
    ok: 'may pass', columns: ['File', 'Result'], all: 'all together', motifs: 'Patterns',
  },
};

function run(input, lang) {
  const t = T[lang];
  const byPath = new Map();
  for (const line of input.split('\n').filter((l) => l.trim())) {
    const [path, added = '1', deleted = '0'] = line.split(',').map((part) => part.trim());
    byPath.set(path, { path, added: Number.parseInt(added, 10) || 0, deleted: Number.parseInt(deleted, 10) || 0 });
  }
  const files = [...byPath.values()];
  const diff = files.map((f) => `:100644 100644 1 2 M\0${f.path}\0`).join('')
    + files.map((f) => `${f.added}\t${f.deleted}\t${f.path}\0`).join('');
  const report = decide(diff, SKIP);
  const unread = report.reasons[0]?.reason === 'input-not-understood';
  const rows = unread ? [] : files.map((f) => {
    const found = report.reasons.find((r) => r.path === f.path);
    return [f.path, { v: found ? t.reason[found.reason] : t.ok, caught: Boolean(found) }];
  });
  for (const r of report.reasons) if (r.path === null) rows.push([t.all, { v: t.reason[r.reason], caught: true }]);
  return {
    rows: { columns: t.columns, rows },
    verdict: { label: t.decision[report.decision], detail: `${t.motifs} : ${SKIP.join(', ')}` },
  };
}

export default {
  level: 'N0',
  note: {
    fr: 'Une ligne par fichier : « chemin, lignes ajoutées, lignes retirées ». Les motifs de la démonstration sont affichés sous le résultat.',
    en: 'One line per file: “path, lines added, lines removed”. The patterns used here are shown under the result.',
  },
  run,
  cases: [
    {
      label: { fr: 'Une page de documentation corrigée', en: 'A documentation page fixed' },
      input: 'docs/guide.md, 12, 3\nREADME.md, 1, 1',
    },
    {
      label: { fr: 'Une seule ligne dans un contrôle d’accès', en: 'A single line in an access check' },
      input: 'src/auth.py, 1, 1',
    },
    {
      label: { fr: 'Des fichiers qui commandent quelque chose', en: 'Files that steer something' },
      input: 'requirements.txt, 1, 1\ndocs/AGENTS.md, 2, 0\ndocs/conf.py, 1, 0',
    },
    {
      label: { fr: 'Une commande d’installation remplacée', en: 'An install command swapped' },
      input: 'README.md, 1, 1',
      fails: true,
      why: {
        fr: 'Une seule ligne du README peut envoyer vos lecteurs vers un autre programme. Le code ne lit que le nom, le type et la taille : il la laisse passer.',
        en: 'A single README line can send your readers to another program. The code reads only the name, type and size: it lets it through.',
      },
    },
  ],
};
