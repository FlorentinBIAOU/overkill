/**
 * Essai interactif — anticiper une rupture de stock.
 *
 * Le vrai extrait, importé tel quel. La saisie tient en quatre lignes : le
 * stock, les délais passés, la commande en route (quantité puis jours), et les
 * ventes d'un jour à l'autre, « x » marquant un jour où le rayon était vide.
 * Toutes les données sont inventées.
 */
import { checkStock } from '../../snippets/anticipate-a-stock-shortage/n0.js';

const T = {
  fr: {
    ok: 'Rien à commander au rythme passé',
    order_now: 'Commander maintenant',
    short_before_delivery: 'Rupture avant l’arrivée de la commande',
    out_of_stock: 'Rayon vide',
    check_shelf: 'Aller compter le rayon',
    not_enough_data: 'Pas assez de données',
    bad_data: 'Saisie à vérifier',
    detail: (r) => `${String(r.rate).replace('.', ',')} par jour, point de commande ${r.reorder_point}, ${String(r.cover_days).replace('.', ',')} jours de stock.`,
    illisible: 'Quatre lignes attendues : stock, délais, commande, ventes.',
  },
  en: {
    ok: 'Nothing to order at the past rate',
    order_now: 'Order now',
    short_before_delivery: 'Shortage before the open order arrives',
    out_of_stock: 'Empty shelf',
    check_shelf: 'Go and count the shelf',
    not_enough_data: 'Not enough data',
    bad_data: 'Check the input',
    detail: (r) => `${r.rate} a day, reorder point ${r.reorder_point}, ${r.cover_days} days of stock.`,
    illisible: 'Four lines expected: stock, lead times, order, sales.',
  },
};

const numbers = (line) => (line.match(/\d+/g) ?? []).map(Number);

const repeat = (pattern, days) => {
  const words = pattern.split(' ');
  return Array.from({ length: days }, (_, i) => words[i % words.length]).join(' ');
};
const input = (stock, lead, order, sales) => ({
  fr: `stock : ${stock}\ndélais : ${lead}\ncommande : ${order.fr}\nventes : ${sales}`,
  en: `stock: ${stock}\nlead times: ${lead}\norder: ${order.en}\nsales: ${sales}`,
});
const NONE = { fr: 'aucune', en: 'none' };

export default {
  level: 'N0',

  note: {
    fr: 'Une ligne de ventes par jour, « x » pour un jour rayon vide. La commande se saisit « quantité dans jours ».',
    en: 'One sales figure per day, “x” for a day with an empty shelf. Type the order as “quantity in days”.',
  },

  run(text, lang) {
    const t = T[lang];
    const lines = String(text).trim().split(/\r?\n/).map((l) => l.slice(l.indexOf(':') + 1).trim());
    if (lines.length !== 4) return { error: t.illisible };
    const [stock, lead, order, sales] = lines;
    const words = sales.split(/\s+/).filter(Boolean);
    const days = words.map((w, i) => ({
      day: new Date(Date.UTC(2026, 9, 1) + i * 864e5).toISOString().slice(0, 10),
      sold: /^\d+$/.test(w) ? Number(w) : w === 'x' ? 0 : null,
      left: w === 'x' ? 0 : 1,
    }));
    const [qty, due] = numbers(order);
    const onOrder = qty > 0 && due !== undefined ? [{ qty, due_in_days: due }] : [];
    let r;
    try {
      r = checkStock(days, /^\d+$/.test(stock) ? Number(stock) : null, numbers(lead), { onOrder });
    } catch {
      return { error: t.illisible };
    }
    return { verdict: { label: t[r.status], detail: r.rate === null ? '' : t.detail(r) } };
  },

  cases: [
    {
      label: { fr: 'Une boulangerie fermée un jour sur sept', en: 'A bakery closed one day in seven' },
      input: input(20, '3, 3, 4', NONE, repeat('4 5 3 6 4 7 0', 56)),
    },
    {
      label: { fr: 'Une commande qui arrivera trop tard', en: 'An order that will land too late' },
      input: input(12, '6', { fr: '100 dans 8', en: '100 in 8' }, repeat('5', 56)),
    },
    {
      label: { fr: 'Un produit lancé il y a dix jours', en: 'A product launched ten days ago' },
      input: input(30, '5', NONE, repeat('3', 10)),
    },
    {
      label: { fr: 'La veille d’une canicule', en: 'The day before a heat wave' },
      input: input(40, '7', NONE, repeat('3', 56)),
      fails: true,
      why: {
        fr: 'Les huit dernières semaines disent trois par jour, donc l’extrait ne commande rien. Si la demande passe à dix dès demain, les quarante unités sont parties le quatrième jour et la livraison en demande sept.',
        en: 'The last eight weeks say three a day, so the snippet orders nothing. If demand jumps to ten tomorrow, the forty units are gone on the fourth day and delivery takes seven.',
      },
    },
  ],
};
