/**
 * Essai interactif : un fichier robots.txt, et ce qu'il demande à quelques robots.
 *
 * Le vrai extrait du niveau recommandé, importé tel quel.
 */
import { auditRobots } from '../../snippets/know-which-ai-bots-your-site-lets-in/n0.js';

const SHOWN = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'PerplexityBot', 'CCBot'];
const PATHS = ['/', '/blog/guide'];
const WORDS = {
  fr: { bot: 'Robot', open: 'ouvert', closed: 'fermé', ignore: 'fermé, mais peut passer outre', page: 'Ce texte est une page web, pas un fichier de règles.' },
  en: { bot: 'Bot', open: 'open', closed: 'closed', ignore: 'closed, but may not comply', page: 'This text is a web page, not a rules file.' },
};

export default {
  level: 'N0',

  note: {
    fr: 'Collez un fichier robots.txt : la réponse porte sur les pages « / » et « /blog/guide ».',
    en: 'Paste a robots.txt file: the answer is about the pages “/” and “/blog/guide”.',
  },

  run(input, lang) {
    const t = WORDS[lang];
    const { bots } = auditRobots(input, PATHS);
    if (!bots.length) return { error: t.page };
    const rows = bots.filter((b) => SHOWN.includes(b.bot)).map((b) => [
      b.bot,
      ...b.pages.map((p) => (p.allowed ? t.open : { v: b.may_ignore ? t.ignore : t.closed, caught: true })),
    ]);
    return { rows: { columns: [t.bot, ...PATHS], rows } };
  },

  cases: [
    {
      label: { fr: 'Refuser GPTBot seulement', en: 'Refuse GPTBot only' },
      input: 'User-agent: GPTBot\nDisallow: /',
    },
    {
      label: { fr: 'Tout fermer sauf le blog', en: 'Close all but the blog' },
      input: 'User-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\nAllow: /blog/',
    },
    {
      label: { fr: 'Demander à un robot qui peut passer outre', en: 'Ask a bot that may not comply' },
      input: 'User-agent: *\nDisallow: /',
      fails: true,
      why: {
        fr: 'Le fichier demande, il n’empêche pas : OpenAI écrit que ces règles peuvent ne pas s’appliquer à ChatGPT-User. Pour bloquer, il faut agir au serveur.',
        en: 'The file asks, it does not prevent: OpenAI writes that these rules may not apply to ChatGPT-User. Blocking has to happen at the server.',
      },
    },
  ],
};
