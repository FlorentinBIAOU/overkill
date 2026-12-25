import { checkMessage } from '../../snippets/detect-scam-links-in-messages/n0.js';

// A two-line stand-in for a real blocklist, under a reserved ending.
const BLOCKED = new Set(['colis-en-attente.test']);

const COLUMNS = { fr: ['Hôte', 'Décision', 'Raison'], en: ['Host', 'Decision', 'Reason'] };

export default {
  level: 'N0',
  note: {
    fr: 'La liste de blocage de l’essai ne contient qu’un nom inventé, « colis-en-attente.test ». Aucun lien n’est ouvert.',
    en: 'The blocklist used here holds a single made-up name, “colis-en-attente.test”. No link is opened.',
  },
  run(input, lang) {
    const found = checkMessage(input, BLOCKED);
    return {
      rows: {
        columns: COLUMNS[lang],
        rows: found.map((r) => [r.host ?? '—', { v: r.decision, caught: r.decision !== 'no-signal' }, r.reason]),
      },
    };
  },
  cases: [
    {
      label: { fr: 'Hôte listé', en: 'Listed host' },
      input: {
        fr: 'Votre colis attend : https://suivi.colis-en-attente.test/p/42',
        en: 'Your parcel is waiting: https://suivi.colis-en-attente.test/p/42',
      },
    },
    {
      label: { fr: 'Texte qui montre un autre site', en: 'Text showing another site' },
      input: {
        fr: '[www.banque.example](https://espace-client-verification.test/connexion)',
        en: '[www.banque.example](https://espace-client-verification.test/connexion)',
      },
    },
    {
      label: { fr: 'Page neuve, texte honnête', en: 'New page, honest text' },
      input: {
        fr: 'Votre compte est bloqué, confirmez ici : https://espace-client-verification.test/connexion',
        en: 'Your account is locked, confirm here: https://espace-client-verification.test/connexion',
      },
      fails: true,
      why: {
        fr: 'L’hôte n’est sur aucune liste et le lien n’a rien de particulier : le code ne voit rien.',
        en: 'The host is on no list and the link has nothing unusual: the code sees nothing.',
      },
    },
  ],
};
