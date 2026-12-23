/**
 * Essai interactif — rapprocher un relevé d'un journal.
 *
 * Le vrai extrait du niveau recommandé. Une ligne par opération (R) ou par
 * écriture (J) : côté ; date ; montant ; libellé ou référence.
 */
import { reconcile } from '../../snippets/reconcile-a-bank-statement-with-a-ledger/n0.js';

const T = {
  fr: {
    columns: ['Opération', 'Statut', 'Écritures', 'Disputée par'],
    open: 'Écritures restées ouvertes',
    rejected: 'Lignes illisibles',
    none: 'aucune',
  },
  en: {
    columns: ['Operation', 'Status', 'Entries', 'Rivals'],
    open: 'Entries left open',
    rejected: 'Unreadable rows',
    none: 'none',
  },
};

/** « R;date;montant;libellé » ou « J;date;montant;référence ». */
function lire(texte) {
  const releve = [];
  const journal = [];
  for (const ligne of texte.split('\n').filter((l) => l.trim() !== '')) {
    const [cote = '', date = '', amount = '', suite = ''] = ligne.split(';').map((c) => c.trim());
    if (cote.toUpperCase() === 'J') journal.push({ id: `J${journal.length + 1}`, date, amount, ref: suite });
    else releve.push({ id: `R${releve.length + 1}`, date, amount, label: suite });
  }
  return [releve, journal];
}

export default {
  level: 'N0',

  note: {
    fr: 'R pour le relevé, J pour le journal : côté ; date AAAA-MM-JJ ; montant ; libellé (R) ou référence (J). Données inventées.',
    en: 'R for the statement, J for the ledger: side ; date YYYY-MM-DD ; amount ; label (R) or reference (J). Made-up data.',
  },

  run(texte, lang) {
    const t = T[lang];
    const [releve, journal] = lire(texte);
    const { operations, open_entries: ouvertes, rejected } = reconcile(releve, journal);
    const note = `${t.open} : ${ouvertes.join(', ') || t.none}.` +
      (rejected.length ? ` ${t.rejected} : ${rejected.map((r) => `${r.side === 'ledger' ? 'J' : 'R'} ${r.row + 1}`).join(', ')}.` : '');
    return {
      rows: {
        columns: t.columns,
        rows: operations.map((o) => [
          o.id,
          { v: o.status, caught: o.status.startsWith('matched') },
          o.entries.map((g) => g.join(' + ')).join(' | '),
          o.rivals.join(', '),
        ]),
      },
      note,
    };
  },

  cases: [
    {
      label: { fr: 'Une référence, un montant seul, un paiement groupé', en: 'A reference, a bare amount, a grouped payment' },
      input:
        'R ; 2026-11-03 ; 1 200,00 ; VIR DUPONT F-2026-0142\n' +
        'R ; 2026-11-04 ; -89,90 ; PRLV ORANGE\n' +
        'R ; 2026-11-09 ; 780,00 ; REMISE CHEQUES\n' +
        'J ; 2026-11-02 ; 1200.00 ; F-2026-0142\n' +
        'J ; 2026-11-03 ; -89.90 ;\n' +
        'J ; 2026-11-09 ; 260.00 ; F-2026-0150\n' +
        'J ; 2026-11-09 ; 520.00 ; F-2026-0151',
    },
    {
      label: { fr: 'Deux factures du même montant : rien n’est tranché', en: 'Two invoices of the same amount: nothing is decided' },
      input:
        'R ; 2026-11-12 ; 300,00 ; VIR BOULANGERIE DU PARC\n' +
        'J ; 2026-11-11 ; 300,00 ; F-2026-0160\n' +
        'J ; 2026-11-12 ; 300,00 ; F-2026-0161',
    },
    {
      label: { fr: 'Une écriture que deux opérations réclament', en: 'One entry claimed by two operations' },
      input:
        'R ; 2026-11-10 ; 300,00 ; VIR MARTIN\n' +
        'R ; 2026-11-10 ; 500,00 ; VIR INCONNU\n' +
        'J ; 2026-11-10 ; 300,00 ; F-2026-0170\n' +
        'J ; 2026-11-10 ; 200,00 ; F-2026-0171',
    },
    {
      label: { fr: 'La facture du payeur n’est pas saisie', en: 'The payer’s invoice is not in the ledger' },
      input:
        'R ; 2026-11-10 ; 120,00 ; VIR DUPONT F-2026-0041\n' +
        'J ; 2026-11-08 ; 120,00 ; F-2026-0042',
      fails: true,
      why: {
        fr: 'Le virement est apparié à l’écriture F-2026-0042, seule à ce montant. La référence 0041 n’existe pas dans le journal : le code ne peut pas savoir qu’elle manque.',
        en: 'The transfer is paired with entry F-2026-0042, the only one at that amount. Reference 0041 is not in the ledger, so the code cannot know it is missing.',
      },
    },
  ],
};
