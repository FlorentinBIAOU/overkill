/**
 * Essai interactif : comparer deux morceaux de code, aux noms près.
 *
 * Le vrai extrait du niveau recommandé, importé tel quel. La saisie contient les
 * deux côtés, séparés par une ligne de tirets.
 */
import { findReuse } from '../../snippets/check-whether-a-repository-reused-your-code/n0.js';

const MINE = `function shippingCost(basket, country) {
  let weight = 0;
  for (const item of basket.items) {
    if (item.virtual) continue;
    weight += item.grams * item.quantity;
  }
  const rate = country === 'FR' ? 0.004 : 0.011;
  return Math.max(490, Math.round(weight * rate));
}`;

const RENAMED = `function deliveryFee(cart, destination) {
  let mass = 0; // grams
  for (const line of cart.lines) {
    if (line.digital) continue;
    mass += line.weight * line.count;
  }
  const factor = destination === "France" ? 0.005 : 0.012;
  return Math.max(500, Math.round(mass * factor));
}`;

const UNRELATED = `function computeShipping(order, zone) {
  let price = zone === 'home' ? 500 : 900;
  const grams = order.products.map((p) => p.weight * p.qty).reduce((a, b) => a + b, 0);
  if (grams > 1000) {
    price += Math.ceil((grams - 1000) / 500) * 150;
  }
  return price;
}`;

const REWRITTEN = `function shippingCost(basket, country) {
  const weight = basket.items
    .filter((item) => !item.virtual)
    .reduce((sum, item) => sum + item.grams * item.quantity, 0);
  const rate = country === 'FR' ? 0.004 : 0.011;
  return Math.max(490, Math.round(weight * rate));
}`;

const both = (suspect) => MINE + '\n-----\n' + suspect;

const TEXTS = {
  fr: {
    columns: ['Votre code, lignes', 'Code soupçonné, lignes', 'Jetons d’affilée'],
    none: { label: 'Aucun passage commun', detail: 'Aucune suite de quarante jetons ne concorde.' },
    missing: 'Séparez les deux codes par une ligne de tirets : -----',
    note: 'Un passage commun se relit : il ne dit pas qui a copié, ni que quelqu’un a copié.',
  },
  en: {
    columns: ['Your code, lines', 'Suspected code, lines', 'Tokens in a row'],
    none: { label: 'No shared passage', detail: 'No run of forty tokens agrees.' },
    missing: 'Separate the two pieces of code with a line of dashes: -----',
    note: 'A shared passage is there to be read: it does not say who copied, or that anyone did.',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'Votre code, une ligne de tirets, puis le code soupçonné. Lu ici comme du JavaScript ; les lignes sont comptées de chaque côté.',
    en: 'Your code, a line of dashes, then the suspected code. Read here as JavaScript; lines are counted on each side.',
  },

  run(input, lang) {
    const texts = TEXTS[lang];
    const [mine, suspect] = input.split(/^-{3,}[ \t]*\r?\n/m);
    if (suspect === undefined) return { error: texts.missing };
    const { passages } = findReuse({ 'a.js': mine }, { 'b.js': suspect });
    if (passages.length === 0) return { verdict: texts.none };
    const lines = (place) => place.slice(place.lastIndexOf(':') + 1);
    return {
      rows: {
        columns: texts.columns,
        rows: passages.map((p) => [{ v: lines(p.mine), caught: true }, { v: lines(p.suspect), caught: true }, p.tokens]),
      },
      note: texts.note,
    };
  },

  cases: [
    {
      label: { fr: 'La même fonction, tous les noms changés', en: 'The same function, every name changed' },
      input: both(RENAMED),
    },
    {
      label: { fr: 'Une fonction écrite à part pour le même besoin', en: 'A function written separately for the same need' },
      input: both(UNRELATED),
    },
    {
      label: { fr: 'La même fonction, réécrite sans boucle', en: 'The same function, rewritten without a loop' },
      input: both(REWRITTEN),
      fails: true,
      why: {
        fr: 'La boucle est devenue « filter » puis « reduce » : même calcul, mêmes noms, mais une autre suite de jetons. Rien n’est signalé, comme pour une fonction sans aucun lien.',
        en: 'The loop became “filter” then “reduce”: same calculation, same names, but another sequence of tokens. Nothing is reported, just as for an unrelated function.',
      },
    },
  ],
};
