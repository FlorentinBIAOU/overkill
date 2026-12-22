/**
 * Essai interactif — écarter les adresses jetables.
 *
 * L'extrait du niveau recommandé tourne dans le navigateur, sur un court
 * extrait de la liste publique : la note le dit.
 */
import { checkDisposable } from '../../snippets/block-disposable-email-addresses/n0.js';

const EXTRAIT = new Set(['yopmail.com', 'yopmail.fr', 'mailinator.com', 'jetable.org', 'guerrillamail.com']);

const T = {
  fr: { disposable: 'Jetable : à refuser', not_listed: 'Pas refusée', not_checked: 'Non contrôlée' },
  en: { disposable: 'Disposable: refuse', not_listed: 'Not refused', not_checked: 'Not checked' },
};

export default {
  level: 'N0',

  note: {
    fr: 'La liste chargée ici n’est qu’un court extrait de la liste publique, datée du 15 décembre 2026. N’y tapez pas l’adresse d’une autre personne.',
    en: 'The list loaded here is only a short excerpt of the public one, dated 15 December 2026. Do not type somebody else’s address.',
  },

  run(input, lang) {
    const rapport = checkDisposable(input, EXTRAIT, '2026-12-15', '2026-12-22');
    return {
      verdict: { label: T[lang][rapport.verdict], detail: rapport.reason },
      output: JSON.stringify(rapport, null, 2),
    };
  },

  cases: [
    { label: { fr: 'Un service jetable répertorié', en: 'A listed throwaway service' }, input: 'essai@yopmail.com' },
    { label: { fr: 'Un sous-domaine du même service', en: 'A subdomain of the same service' }, input: 'essai@boite.yopmail.com' },
    { label: { fr: 'Un alias Firefox Relay', en: 'A Firefox Relay alias' }, input: 'alias-exemple@mozmail.com' },
    {
      label: { fr: 'Un service que la liste ignore', en: 'A service the list does not know' },
      input: 'essai@boite-neuve.example',
      fails: true,
      why: {
        fr: 'Le domaine n’est pas dans la liste, donc l’adresse n’est pas refusée. Rien dans son écriture ne dit ce que fait le service derrière.',
        en: 'The domain is not on the list, so the address is not refused. Nothing in its spelling says what the service behind it does.',
      },
    },
  ],
};
