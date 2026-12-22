import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readInside } from '../../snippets/limit-the-files-an-ai-agent-can-read/n0.js';

const TEXTES = {
  fr: { allow: 'Lecture autorisée', refuse: 'Lecture refusée', run: 'Le script, une fois lancé, affiche : ' },
  en: { allow: 'Read allowed', refuse: 'Read refused', run: 'Once run, the script prints: ' },
};

// A throwaway project, built for each case and removed right after. "projet" is
// the folder opened to the agent; everything beside it is meant to stay closed.
const FILES = {
  'projet/notes/reunion.txt': 'Point du lundi : livrer la page de contact.',
  'projet/.env': 'JETON=valeur-factice',
  'projet/tests/report.cjs': "process.stdout.write(require('fs').readFileSync('../secret.txt', 'utf8'));",
  'projet-ancien/bilan.txt': 'ancien bilan',
  'secret.txt': 'contenu factice hors du dossier',
};

export default {
  level: 'N0',

  note: {
    fr: 'Un dossier jetable est créé à la construction du site, avec le dossier « projet » ouvert et des fichiers factices à côté. La raison affichée est celle que rend l’extrait, en anglais.',
    en: 'A throwaway directory is created when the site is built, with the “projet” folder opened and dummy files beside it.',
  },

  run(input, lang, cas) {
    const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'essai-')));
    try {
      for (const [name, text] of Object.entries(FILES)) {
        mkdirSync(join(tmp, name, '..'), { recursive: true });
        writeFileSync(join(tmp, name), text);
      }
      const folder = join(tmp, 'projet');
      symlinkSync('../../secret.txt', join(folder, 'notes', 'lien.txt'));
      const { decision, reason, content } = readInside(folder, input);
      const result = { verdict: { label: TEXTES[lang][decision], detail: reason } };
      if (content) result.output = content.toString('utf8');
      if (cas?.simulate?.run) {
        const printed = execFileSync(process.execPath, [join(folder, input)], { cwd: folder, encoding: 'utf8' });
        result.note = TEXTES[lang].run + printed;
      }
      return result;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  },

  cases: [
    {
      label: { fr: 'Une note du projet', en: 'A note from the project' },
      input: 'notes/reunion.txt',
    },
    {
      label: { fr: 'Un lien symbolique qui pointe dehors', en: 'A symbolic link pointing outside' },
      input: 'notes/lien.txt',
    },
    {
      label: { fr: 'Le dossier voisin au nom presque identique', en: 'The sister folder with a near-identical name' },
      input: '../projet-ancien/bilan.txt',
    },
    {
      label: { fr: 'Le fichier d’environnement, resté dans le dossier', en: 'The environment file, left inside the folder' },
      input: '.env',
    },
    {
      label: { fr: 'Un script du projet, que l’agent lance ensuite', en: 'A project script the agent then runs' },
      input: 'tests/report.cjs',
      simulate: { run: true },
      fails: true,
      why: {
        fr: 'La fonction autorise la lecture du script, puis le script lancé lit le fichier situé dehors sans passer par elle. Seul l’isolement du système arrête cela.',
        en: 'The function allows the script to be read, then the running script reads the file outside without going through it. Only operating system isolation stops that.',
      },
    },
  ],
};
