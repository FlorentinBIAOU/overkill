/**
 * Essai interactif : repérer les identifiants oubliés dans du code.
 *
 * Le vrai extrait du niveau recommandé, importé tel quel. Les fausses clés sont
 * assemblées ici : aucune ne figure entière dans le dépôt.
 */
import { scan } from '../../snippets/detect-secrets-in-source-code/n0.js';

const TOKEN = 'gh' + 'p_' + 'a8Kd02LmQz7RtY4wBn6VcX1sHj3Fg5Pu9EoI';
const URL_LINE = 'DATABASE_URL = "postgres://app:' + 'Tr0ub4dor' + '@db.internal:5432/shop"';

const COLUMNS = {
  fr: ['Ligne', 'Règle', 'Commence par'],
  en: ['Line', 'Rule', 'Starts with'],
};

export default {
  level: 'N0',

  run(text, lang) {
    const hits = scan(text);
    if (hits.length === 0) {
      return { verdict: lang === 'fr'
        ? { label: 'Rien de signalé', detail: 'Ces règles n’ont rien vu, ce qui ne prouve pas qu’il n’y a rien.' }
        : { label: 'Nothing reported', detail: 'These rules saw nothing, which does not prove there is nothing.' } };
    }
    return { rows: { columns: COLUMNS[lang], rows: hits.map((h) => [h.line, h.rule, { v: h.startsWith + '…', caught: true }]) } };
  },

  cases: [
    {
      label: { fr: 'Un mot de passe dans un docker-compose', en: 'A password in a docker-compose file' },
      input: {
        fr: 'environment:\n  - DB_HOST=db\n  - DB_PASSWORD=Soleil2024!  # base de prod',
        en: 'environment:\n  - DB_HOST=db\n  - DB_PASSWORD=Soleil2024!  # production database',
      },
    },
    {
      label: { fr: 'Un jeton collé dans un commentaire', en: 'A token pasted into a comment' },
      input: { fr: '# pour tester : ' + TOKEN, en: '# to try it: ' + TOKEN },
    },
    {
      label: { fr: 'Un mot de passe dans une URL', en: 'A password inside a URL' },
      input: URL_LINE,
    },
    {
      label: { fr: 'Une clé passée sans nom', en: 'A key passed without a name' },
      fails: true,
      input: 'client = PaymentClient("shop-eu", "9f8a7c6b5d4e3f2a1b0c9d8e7f6a5b4c")',
      why: {
        fr: 'Rien n’est signalé : la valeur n’a pas de format connu et aucun nom ne dit ce qu’elle est.',
        en: 'Nothing is reported: the value has no known format and no name says what it is.',
      },
    },
  ],
};
