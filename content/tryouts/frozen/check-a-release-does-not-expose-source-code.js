import { inspectRelease } from '../../snippets/check-a-release-does-not-expose-source-code/n0.js';

// One file per line: its path, then " | " and its content when it matters.
const MAP = '{"version":3,"sources":["../src/pricing.ts"],"sourcesContent":["// Do not publish."],"mappings":"AAAA"}';
const COLUMNS = { fr: ['Fichier', 'Raison'], en: ['File', 'Reason'] };
const TEXTES = {
  fr: { ok: 'Rien de la liste trouvé', ko: 'À retirer ou à confirmer' },
  en: { ok: 'Nothing on the list found', ko: 'To remove or confirm' },
};

export default {
  level: 'N0',

  note: {
    fr: 'Une ligne par fichier : le chemin, puis « | » et le contenu quand il compte. La raison affichée est celle que rend l’extrait, en anglais.',
    en: 'One file per line: the path, then “|” and the content when it matters.',
  },

  run(input, lang) {
    const files = input.split('\n').filter((line) => line.trim()).map((line) => {
      const [path, ...content] = line.split(' | ');
      return [path.trim(), new TextEncoder().encode(content.join(' | '))];
    });
    const { ok, checked, findings } = inspectRelease(files);
    const resultat = {
      verdict: { label: TEXTES[lang][ok ? 'ok' : 'ko'], detail: `${findings.length} / ${checked}` },
    };
    if (findings.length) {
      resultat.rows = { columns: COLUMNS[lang], rows: findings.map((f) => [f.path, { v: f.reason, caught: true }]) };
    }
    return resultat;
  },

  cases: [
    {
      label: { fr: 'Un paquet propre', en: 'A clean package' },
      input: 'package.json\nREADME.md\ndist/app.js | export const price = (c) => c * 1.4;',
    },
    {
      label: { fr: 'La carte de source part avec le code', en: 'The source map goes out with the code' },
      input: `package.json\ndist/app.js\ndist/app.js.map | ${MAP}`,
    },
    {
      label: { fr: 'Une carte sous un autre nom', en: 'A map under another name' },
      input: `dist/chunk.json | ${MAP}`,
    },
    {
      label: { fr: 'Le dossier copié tel quel sur le serveur', en: 'The folder copied as is to the server' },
      input: 'index.html\n.env\n.git/HEAD\n.git/config\nsrc/pricing.ts',
    },
    {
      label: { fr: 'L’original sous un nom ordinaire', en: 'The original under an ordinary name' },
      input: 'package.json\nlib/pricing.js | // Margin applied before the public price: do not publish.',
      fails: true,
      why: {
        fr: 'Rien ne distingue ce fichier d’une bibliothèque publiée exprès : seule une liste de ce qui devait partir le dirait.',
        en: 'Nothing sets this file apart from a library published on purpose: only a list of what was meant to go out would.',
      },
    },
  ],
};
