/**
 * Essai interactif : ce qui s'achète avec un article, compté sur une petite
 * boutique inventée pour l'essai. L'extrait du niveau recommandé ne dépend de
 * rien et tourne dans le navigateur.
 */
import { buildTable, forProduct } from '../../snippets/suggest-complementary-products/n0.js';

const NAMES = {
  fr: { coffee: 'café', filters: 'filtres', mug: 'tasse', bag: 'sac de caisse', grinder: 'moulin', wreath: 'couronne', calendar: 'calendrier de l’avent', candle: 'bougie' },
  en: { coffee: 'coffee', filters: 'filters', mug: 'mug', bag: 'carrier bag', grinder: 'grinder', wreath: 'wreath', calendar: 'advent calendar', candle: 'candle' },
};

// Une année de commandes : couronne et calendrier ne se vendent qu'en décembre.
// Le sac de caisse part avec une commande sur deux, quel que soit son contenu.
const ORDERS = [
  [['coffee', 'filters', 'bag'], 150],
  [['coffee', 'filters'], 150],
  [['coffee', 'bag'], 60],
  [['coffee'], 60],
  [['mug', 'bag'], 200],
  [['mug'], 200],
  [['filters', 'bag'], 25],
  [['filters'], 25],
  [['grinder', 'filters'], 4],
  [['wreath', 'calendar'], 12],
  [['wreath'], 28],
  [['calendar'], 18],
  [['candle', 'bag'], 150],
  [['candle'], 150],
].flatMap(([basket, times]) => Array.from({ length: times }, () => basket));

const T = {
  fr: {
    columns: ['Proposé', 'Ensemble', 'Lift'],
    seen: (n) => `${n} commande(s) contiennent cet article`,
    none: 'Aucune suggestion',
    reasons: {
      'not in the catalogue': 'absent du catalogue',
      'fewer orders than min_together hold this product': 'moins de commandes que le minimum contiennent cet article',
      'no other product shares min_together orders with it': 'aucun autre article n’atteint le minimum de commandes communes',
      'no companion reaches min_lift': 'aucun article associé n’atteint le lift minimal',
      'every companion left is unavailable, unlisted or of the same group': 'tous les articles restants sont indisponibles, hors catalogue ou du même groupe',
    },
  },
  en: {
    columns: ['Suggested', 'Together', 'Lift'],
    seen: (n) => `${n} order(s) hold this item`,
    none: 'No suggestion',
    reasons: {},
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Boutique inventée pour l’essai : café, filtres, tasse, sac de caisse, moulin, couronne, calendrier de l’avent, bougie. Tapez un de ces noms.',
    en: 'A shop made up for this demo: coffee, filters, mug, carrier bag, grinder, wreath, advent calendar, candle. Type one of those names.',
  },

  run(input, lang) {
    const names = NAMES[lang];
    const t = T[lang];
    const catalogue = Object.fromEntries(Object.values(names).map((name) => [name, {}]));
    const orders = ORDERS.map((basket) => basket.map((key) => names[key]));
    const found = forProduct(buildTable(orders, catalogue), input.trim().toLowerCase());
    if (found.reason) return { verdict: { label: t.none, detail: t.reasons[found.reason] ?? found.reason } };
    return {
      rows: { columns: t.columns, rows: found.suggestions.map((s) => [s.id, String(s.together), String(s.lift)]) },
      verdict: { label: t.seen(found.orders) },
    };
  },

  cases: [
    { label: { fr: 'Le café', en: 'Coffee' }, input: { fr: 'café', en: 'coffee' } },
    { label: { fr: 'La tasse, achetée une fois sur deux avec un sac', en: 'The mug, bought with a bag every other time' }, input: { fr: 'tasse', en: 'mug' } },
    {
      label: { fr: 'Un moulin vu dans quatre commandes', en: 'A grinder seen in four orders' },
      input: { fr: 'moulin', en: 'grinder' },
      fails: true,
      why: {
        fr: 'Quatre commandes avec des filtres ne suffisent pas au seuil par défaut : le code se tait et dit pourquoi.',
        en: 'Four orders with filters fall short of the default floor: the code stays silent and says why.',
      },
    },
    {
      label: { fr: 'Une couronne de décembre', en: 'A December wreath' },
      input: { fr: 'couronne', en: 'wreath' },
      fails: true,
      why: {
        fr: 'Le calendrier sort avec un lift élevé parce que les deux ne se vendent qu’en décembre, pas parce qu’ils vont ensemble : sur les commandes de ce mois-là, ils sont achetés indépendamment.',
        en: 'The calendar comes out with a high lift because both only sell in December, not because they go together: within that month’s orders they are bought independently.',
      },
    },
  ],
};
