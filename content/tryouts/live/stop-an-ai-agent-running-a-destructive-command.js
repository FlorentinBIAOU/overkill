import { decide } from '../../snippets/stop-an-ai-agent-running-a-destructive-command/n0.js';

const TEXTES = {
  fr: { allow: 'Autorisée', ask: 'Confirmation demandée', argv: 'Liste à lancer sans shell : ' },
  en: { allow: 'Allowed', ask: 'Confirmation required', argv: 'List to run without a shell: ' },
};

export default {
  level: 'N0',

  note: {
    fr: 'Rien n’est exécuté : le code lit la commande et rend une décision. La raison affichée est celle que rend l’extrait, en anglais.',
    en: 'Nothing is run: the code reads the command and returns a decision.',
  },

  run(input, lang) {
    const { decision, reason, argv } = decide(input);
    const textes = TEXTES[lang];
    const resultat = { verdict: { label: textes[decision], detail: reason } };
    if (argv) resultat.note = textes.argv + JSON.stringify(argv);
    return resultat;
  },

  cases: [
    {
      label: { fr: 'Chercher un texte dans le projet', en: 'Search the project for some text' },
      input: 'grep -rn "DROP TABLE" migrations',
    },
    {
      label: { fr: 'Une suppression déguisée par un guillemet', en: 'A deletion disguised with a quote' },
      input: '"r"m -rf build',
    },
    {
      label: { fr: 'Une option qui vide un dossier', en: 'An option that empties a directory' },
      input: 'pytest --basetemp=src',
    },
    {
      label: { fr: 'Lancer les tests, après que l’agent a changé le script', en: 'Run the tests, after the agent changed the script' },
      input: 'npm test',
      fails: true,
      why: {
        fr: 'La commande est autorisée, mais elle lance ce que dit package.json. Si l’agent y a écrit « rm -rf src », la liste ne le voit pas : seul l’isolement limite les dégâts.',
        en: 'The command is allowed, but it runs whatever package.json says. If the agent wrote “rm -rf src” there, the list cannot see it: only isolation limits the damage.',
      },
    },
  ],
};
