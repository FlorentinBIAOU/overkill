/**
 * Essai figé — repérer un nom de domaine qui imite le vôtre.
 *
 * Figé parce que l'extrait JavaScript décode le punycode avec « node:url ».
 * Aucun service n'est remplacé : les sorties sont calculées à la construction
 * du site par le vrai extrait. Tous les domaines sont fictifs.
 */
import { checkDomain } from '../../snippets/spot-a-domain-name-imitating-yours/n0.js';

const A_MOI = ['banque-dupont.example'];

const T = {
  fr: {
    decisions: { yours: 'C’est chez vous', suspect: 'À vérifier', 'no-signal': 'Aucun signal', unreadable: 'Illisible' },
    raisons: {
      'your-domain': 'votre domaine ou l’un de ses sous-domaines',
      'same-name': 'votre nom, ailleurs que sous votre domaine',
      'same-once-folded': 'votre nom, une fois les sosies et les traits d’union rabattus',
      'one-change-away': 'à une lettre de votre nom',
      'contains-your-name': 'votre nom à l’intérieur d’un autre',
      'nothing-matched': 'ces deux noms ne se ressemblent pas',
      'not-a-host-name': 'ce n’est pas un nom d’hôte',
    },
  },
  en: {
    decisions: { yours: 'This is yours', suspect: 'Check it', 'no-signal': 'No signal', unreadable: 'Unreadable' },
    raisons: {
      'your-domain': 'your domain or one of its subdomains',
      'same-name': 'your name, somewhere other than under your domain',
      'same-once-folded': 'your name, once lookalikes and hyphens are folded',
      'one-change-away': 'one letter away from your name',
      'contains-your-name': 'your name inside a longer one',
      'nothing-matched': 'these two names do not look alike',
      'not-a-host-name': 'this is not a host name',
    },
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Le domaine à protéger est banque-dupont.example. Tous les noms sont fictifs.',
    en: 'The domain to protect is banque-dupont.example. Every name is made up.',
  },

  run(input, lang) {
    const t = T[lang];
    const rendu = checkDomain(input, A_MOI);
    return {
      verdict: { label: t.decisions[rendu.decision], detail: t.raisons[rendu.reason] },
      output: JSON.stringify(rendu, null, 2),
    };
  },

  cases: [
    {
      label: { fr: 'Une adresse de chez vous', en: 'An address of your own' },
      input: 'https://www.banque-dupont.example/connexion',
    },
    {
      label: { fr: 'Une lettre changée', en: 'One letter changed' },
      input: 'service@banqve-dupont.test',
    },
    {
      // « bаnque » avec un a cyrillique, tel qu'il circule dans un journal.
      label: { fr: 'Un a cyrillique, en punycode', en: 'A Cyrillic a, in punycode' },
      input: 'http://xn--bnque-dupont-x9j.test/',
    },
    {
      label: { fr: 'Votre adresse placée devant une autre', en: 'Your address placed in front of another' },
      input: 'http://banque-dupont.example.compte-verif.test/',
    },
    {
      label: { fr: 'Un mot ajouté', en: 'A word added' },
      input: 'banque-dupont-securite.test',
    },
    {
      label: { fr: 'Le nom abrégé', en: 'The name abbreviated' },
      input: 'bq-dupont.test',
      fails: true,
      why: {
        fr: 'Un lecteur reconnaît « bq » pour « banque », la comparaison non : le nom n’y est ni entier ni à une lettre près, et aucun signal ne sort.',
        en: 'A reader takes “bq” for “banque”, the comparison does not: the name is neither there in full nor one letter away, so no signal comes out.',
      },
    },
  ],
};
