/**
 * Essai figé — ce visiteur est-il le robot qu'il annonce ?
 *
 * Figé parce que l'extrait interroge le DNS. Le résolveur est ici un double
 * local ; les sorties sont calculées à la construction par le vrai extrait.
 */
import { verifyBot } from '../../snippets/check-a-bot-is-who-it-claims-to-be/n0.js';

const PTR = {
  '66.249.66.1': 'crawl-66-249-66-1.googlebot.com',
  '203.0.113.7': '7.113.0.203.bc.googleusercontent.com',
  '198.51.100.20': 'crawl-66-249-66-1.googlebot.com',
};
// The last entry is a forged reverse name: forward DNS does not point back.
const A = {
  'crawl-66-249-66-1.googlebot.com': ['66.249.66.1'],
  '7.113.0.203.bc.googleusercontent.com': ['203.0.113.7'],
};
const resolver = {
  reverse: async (ip) => (PTR[ip] ? [PTR[ip]] : []),
  forward: async (name) => A[name] ?? [],
};
const UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const T = {
  fr: { confirmed: 'Confirmé', not_confirmed: 'Non confirmé', undetermined: 'Indéterminé', no_claim: 'Aucune prétention' },
  en: { confirmed: 'Confirmed', not_confirmed: 'Not confirmed', undetermined: 'Undetermined', no_claim: 'No claim' },
};

export default {
  level: 'N0',

  note: {
    fr: 'Chaque saisie est une adresse de connexion ; le visiteur se présente comme Googlebot. Les réponses DNS viennent d’un double local.',
    en: 'Each input is a connecting address; the visitor says it is Googlebot. DNS answers come from a local double.',
  },

  async run(input, lang) {
    const { verdict, reason } = await verifyBot(UA, input, { resolver });
    return { verdict: { label: T[lang][verdict], detail: reason } };
  },

  cases: [
    { label: { fr: 'Le robot de Google', en: 'Google’s crawler' }, input: '66.249.66.1' },
    { label: { fr: 'Un nom inverse falsifié', en: 'A forged reverse name' }, input: '198.51.100.20' },
    { label: { fr: 'Une machine louée sur Google Cloud', en: 'A rented Google Cloud machine' }, input: '203.0.113.7' },
    { label: { fr: 'Une adresse sans nom', en: 'An address with no name' }, input: '198.51.100.44' },
    { label: { fr: 'Un relais interne', en: 'An internal proxy' }, input: '10.0.0.4' },
    {
      label: { fr: 'Le vrai robot, derrière un CDN', en: 'The real crawler, behind a CDN' },
      input: '203.0.113.10',
      fails: true,
      why: {
        fr: 'C’est l’adresse du relais, pas celle du robot : il n’est pas confirmé. Passez au contrôle l’adresse d’origine que votre relais a enregistrée.',
        en: 'This is the relay’s address, not the crawler’s: it is not confirmed. Give the check the original address your relay recorded.',
      },
    },
  ],
};
