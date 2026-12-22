/**
 * Essai figé — qui a demandé la page leurre ?
 *
 * Figé parce que l'extrait lit les adresses avec un module de Node, absent du
 * navigateur. Les lignes de journal sont écrites pour l'essai ; les sorties sont
 * calculées à la construction du site par le vrai extrait.
 */
import { report } from '../../snippets/set-a-decoy-page-to-spot-rogue-bots/n0.js';

const REGLES = 'User-agent: *\nDisallow: /members-archive/\n';
const ligne = (adresse, chemin) =>
  `${adresse} - - [22/Dec/2026:10:00:00 +0100] "GET ${chemin} HTTP/1.1" 200 512 "-" "Mozilla/5.0"`;

const T = {
  fr: {
    colonnes: ['Adresse', 'Requêtes au leurre', 'A demandé robots.txt', 'Sort'],
    liste: 'au rapport', ecartee: 'écartée : adresse interne', oui: 'oui', non: 'non',
    vide: 'Rien au rapport', detail: 'Aucune requête vers le leurre dans ces lignes.',
  },
  en: {
    colonnes: ['Address', 'Requests to the decoy', 'Asked for robots.txt', 'Outcome'],
    liste: 'reported', ecartee: 'set aside: internal address', oui: 'yes', non: 'no',
    vide: 'Nothing to report', detail: 'No request to the decoy in these lines.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Le leurre est /members-archive/, interdit à tous dans robots.txt. Chaque ligne est une requête du journal d’accès.',
    en: 'The decoy is /members-archive/, forbidden to everyone in robots.txt. Each line is one request from the access log.',
  },

  run(input, lang) {
    const t = T[lang];
    const { visitors, skipped } = report(input.split('\n'), REGLES, '/members-archive/');
    if (!visitors.length && !skipped.length) return { verdict: { label: t.vide, detail: t.detail } };
    return {
      rows: {
        columns: t.colonnes,
        rows: [
          ...visitors.map((v) => [v.address, String(v.hits), v.read_rules ? t.oui : t.non, { v: t.liste, caught: true }]),
          ...skipped.map((v) => [v.address, String(v.hits), '—', t.ecartee]),
        ],
      },
    };
  },

  cases: [
    {
      label: { fr: 'Un robot qui suit tous les liens', en: 'A bot that follows every link' },
      input: [ligne('203.0.113.9', '/produits/lampe'), ligne('203.0.113.9', '/members-archive/')].join('\n'),
    },
    {
      label: { fr: 'Les règles lues, puis ignorées', en: 'Rules read, then ignored' },
      input: [ligne('198.51.100.4', '/robots.txt'), ligne('198.51.100.4', '/members-archive/?page=2')].join('\n'),
    },
    {
      label: { fr: 'Un visiteur ordinaire', en: 'An ordinary visitor' },
      input: [ligne('203.0.113.5', '/'), ligne('203.0.113.5', '/produits/lampe')].join('\n'),
    },
    {
      label: { fr: 'Un relais mal réglé', en: 'A misconfigured proxy' },
      input: ligne('127.0.0.1', '/members-archive/'),
    },
    {
      label: { fr: 'Un aspirateur qui suit le plan du site', en: 'A scraper following the sitemap' },
      input: [1, 2, 3].map((i) => ligne('203.0.113.66', `/produits/${i}`)).join('\n'),
      fails: true,
      why: {
        fr: 'Il ne demande que les pages qu’il veut et ne voit jamais le leurre. Une absence au rapport ne dit pas que le visiteur respecte vos règles.',
        en: 'It only asks for the pages it wants and never meets the decoy. Being absent from the report does not mean a visitor follows your rules.',
      },
    },
  ],
};
