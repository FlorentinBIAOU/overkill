/**
 * Frozen tryout: a burst of calls under one cap.
 *
 * Frozen because the snippet keeps its ledger in `node:sqlite`, which a browser
 * does not have. Every output is computed at build time by the real snippet on an
 * in-memory ledger. No model is called: the billed amounts are given by the case.
 * Amounts are units made up for the demonstration, not prices.
 */
import { openLedger, reserve, settle, spentOrHeld } from '../../snippets/cap-what-a-user-can-cost-in-ai-calls/n0.js';

const T = {
  fr: {
    reason: {
      'the estimate is now held': 'réservé',
      'the estimate does not fit in what is left of the cap': 'ne tient plus sous le plafond',
      'this call id was already used, nothing more is held': 'identifiant déjà utilisé',
    },
    allowed: (n, total) => `${n} appel(s) sur ${total} autorisé(s)`,
    spent: (s, cap) => `Dépensé après les factures : ${s}, pour un plafond de ${cap}.`,
    columns: ['Appel', 'Décision', 'Reste'],
  },
  en: {
    reason: {
      'the estimate is now held': 'held',
      'the estimate does not fit in what is left of the cap': 'no longer fits under the cap',
      'this call id was already used, nothing more is held': 'call id already used',
    },
    allowed: (n, total) => `${n} of ${total} call(s) allowed`,
    spent: (s, cap) => `Spent once billed: ${s}, under a cap of ${cap}.`,
    columns: ['Call', 'Decision', 'Left'],
  },
};

function run(input, lang, cas) {
  const t = T[lang];
  const { cap, ids, hold, billed } = cas.burst;
  const db = openLedger(':memory:');
  // Every call asks before any bill arrives, as calls launched together do.
  const answers = ids.map((id) => reserve(db, 'u42', id, hold, cap));
  ids.forEach((id, i) => answers[i].allowed && settle(db, id, billed));
  const result = {
    rows: {
      columns: t.columns,
      rows: answers.map((a, i) => [ids[i], { v: t.reason[a.reason], caught: !a.allowed }, a.remaining]),
    },
    verdict: {
      label: t.allowed(answers.filter((a) => a.allowed).length, ids.length),
      detail: t.spent(spentOrHeld(db, 'u42'), cap),
    },
  };
  db.close();
  return result;
}

const five = ['a1', 'a2', 'a3', 'a4', 'a5'];

export default {
  level: 'N0',
  note: {
    fr: 'Aucun modèle n’est appelé : les montants facturés sont fixés par chaque cas, en unités inventées pour la démonstration.',
    en: 'No model is called: each case sets the billed amounts, in units made up for the demonstration.',
  },
  run,
  cases: [
    {
      label: { fr: 'Un appel, facturé moins que réservé', en: 'One call, billed less than held' },
      input: { fr: 'Plafond 100. Un appel : 40 réservés, 25 facturés.', en: 'Cap 100. One call: 40 held, 25 billed.' },
      burst: { cap: 100, ids: ['a1'], hold: 40, billed: 25 },
    },
    {
      label: { fr: 'Cinq appels lancés en même temps', en: 'Five calls launched together' },
      input: { fr: 'Plafond 100. Cinq appels : 40 réservés, 40 facturés.', en: 'Cap 100. Five calls: 40 held, 40 billed.' },
      burst: { cap: 100, ids: five, hold: 40, billed: 40 },
    },
    {
      label: { fr: 'Le même appel renvoyé trois fois', en: 'The same call sent three times' },
      input: { fr: 'Plafond 100. Le même identifiant trois fois : 40 réservés.', en: 'Cap 100. The same id three times: 40 held.' },
      burst: { cap: 100, ids: ['a1', 'a1', 'a1'], hold: 40, billed: 40 },
    },
    {
      label: { fr: 'Le plafond exactement atteint', en: 'The cap reached exactly' },
      input: { fr: 'Plafond 100. Cinq appels : 25 réservés, 25 facturés.', en: 'Cap 100. Five calls: 25 held, 25 billed.' },
      burst: { cap: 100, ids: five, hold: 25, billed: 25 },
    },
    {
      label: { fr: 'Une réservation plus basse que la facture', en: 'A hold lower than the bill' },
      input: { fr: 'Plafond 100. Cinq appels : 10 réservés, 40 facturés.', en: 'Cap 100. Five calls: 10 held, 40 billed.' },
      burst: { cap: 100, ids: five, hold: 10, billed: 40 },
      fails: true,
      why: {
        fr: 'Les cinq réservations tiennent sous le plafond, puis les factures arrivent quatre fois plus hautes : le plafond est dépassé. Il faut réserver le maximum que l’appel peut coûter, pas sa moyenne.',
        en: 'All five holds fit under the cap, then the bills come in four times higher: the cap is overrun. Hold the most a call can cost, not its average.',
      },
    },
  ],
};
