/**
 * Essai figé — garder une preuve datée de son travail.
 *
 * Figé parce que l'extrait appelle la commande `openssl`, absente d'un navigateur.
 * Les preuves viennent d'une autorité fabriquée pour les tests ; les sorties sont
 * calculées par le vrai extrait à la construction du site.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { AUTRE_RACINE, NOTE, POEME, PREUVES, RACINE } from '../../snippets/keep-dated-proof-of-your-work/fixtures.mjs';
import { checkProof } from '../../snippets/keep-dated-proof-of-your-work/n0.js';

const T = {
  fr: {
    confirmed: ['Confirmé', (d) => `ce fichier existait le ${d}`],
    'confirmed-as-of-then': ['Confirmé à la date de la preuve', (d) => `signature valable le ${d}, plus aujourd’hui`],
    'other-content': ['Autre contenu', () => 'la preuve est valable, mais porte sur d’autres octets'],
    'not-verified': ['Non vérifié', () => 'aucune signature valable ne mène à la racine donnée'],
  },
  en: {
    confirmed: ['Confirmed', (d) => `this file existed on ${d}`],
    'confirmed-as-of-then': ['Confirmed at the date of the proof', (d) => `signature valid on ${d}, no longer today`],
    'other-content': ['Other content', () => 'the proof is valid, but about other bytes'],
    'not-verified': ['Not verified', () => 'no valid signature leads to the root given'],
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Les preuves ont été signées le 22 décembre 2026 par une autorité d’essai, qui remplace le vrai service. La vérification est celle de l’extrait, avec OpenSSL.',
    en: 'The proofs were signed on 22 December 2026 by a test authority standing in for the real service. The check is the snippet’s own, with OpenSSL.',
  },

  run(input, lang, cas) {
    const dossier = mkdtempSync(join(tmpdir(), 'essai-'));
    try {
      const chemins = ['travail.txt', 'preuve.tsr', 'racine.pem'].map((nom) => join(dossier, nom));
      const { preuve = 'note', autreRacine = false } = cas?.simulate ?? {};
      [input, PREUVES[preuve], autreRacine ? AUTRE_RACINE : RACINE].forEach((octets, i) => writeFileSync(chemins[i], octets));
      const rapport = checkProof(...chemins);
      const [label, detail] = T[lang][rapport.decision];
      return { verdict: { label, detail: detail(rapport.stampedAt) }, output: JSON.stringify(rapport, null, 2) };
    } finally {
      rmSync(dossier, { recursive: true });
    }
  },

  cases: [
    {
      label: { fr: 'Des notes de réunion, gardées telles quelles', en: 'Meeting notes, kept exactly as they were' },
      input: NOTE,
    },
    {
      label: { fr: 'Les mêmes notes, un chiffre changé après coup', en: 'The same notes, one digit changed afterwards' },
      input: NOTE.replace('version 3', 'version 4'),
    },
    {
      label: { fr: 'Le certificat de l’autorité a expiré depuis', en: 'The authority’s certificate has expired since' },
      input: NOTE,
      simulate: { preuve: 'expiree' },
    },
    {
      label: { fr: 'Une preuve signée par une autorité que vous n’avez pas choisie', en: 'A proof signed by an authority you did not choose' },
      input: NOTE,
      simulate: { autreRacine: true },
    },
    {
      label: { fr: 'Un poème de Verlaine, recopié puis horodaté', en: 'A poem by Verlaine, copied then timestamped' },
      input: POEME,
      simulate: { preuve: 'poeme' },
      fails: true,
      why: {
        fr: 'La preuve dit que ces octets existaient à cette heure, pas qui les a écrits. Celui qui recopie le texte d’un autre obtient la même réponse que son auteur.',
        en: 'The proof says these bytes existed at that time, not who wrote them. Whoever copies someone else’s text gets the same answer as its author.',
      },
    },
  ],
};
