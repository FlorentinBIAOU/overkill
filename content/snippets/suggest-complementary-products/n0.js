/**
 * Products bought together, counted from your own orders.
 *
 * Rung N0. No dependency, deterministic, built offline for the whole
 * catalogue: viewing a product is then a lookup, not a computation.
 *
 * For a viewed product A and a companion B:
 *   together    orders holding both
 *   support     together / all orders
 *   confidence  together / orders holding A
 *   lift        confidence / share of all orders holding B; 1 means chance
 * A companion needs `minTogether` orders and a lift of `minLift`, and is ranked
 * by `together`. The first rule drops pairs seen too few times, the second the
 * carrier bag that sits in every basket. Both defaults are starting points,
 * not constants of nature: read the reasons on your own catalogue.
 *
 * Pass every order, single-product ones included: they are the evidence that a
 * product is often bought alone. A product repeated in one order counts once.
 * Orders over `maxProducts` distinct products are left out and listed.
 *
 * `catalogue` maps each id to {group: parent product, available: boolean}, both
 * optional. Nothing outside it is suggested, nor anything unavailable, nor
 * another reference of the viewed product's group; one suggestion per group.
 * Ids are compared after NFC and trimming, case kept. Variants are counted
 * separately: their orders are not pooled under the parent product.
 *
 * What it cannot see: a purchase made in a later order, a season (the whole
 * period is the yardstick for lift), and whether two things work together.
 */

const BLANK = /[ \t\r\n\xa0\u{202f}\u{feff}]/u;

export function cleanId(value) {
  if (typeof value !== 'string') throw new TypeError('product ids must be strings');
  const text = value.normalize('NFC');
  let [start, end] = [0, text.length];
  // Two loops, not /blank+$/: that pattern is quadratic on a long run of blanks.
  while (start < end && BLANK.test(text[start])) start += 1;
  while (end > start && BLANK.test(text[end - 1])) end -= 1;
  return text.slice(start, end);
}

function readCatalogue(catalogue) {
  const products = new Map();
  for (const [raw, entry] of Object.entries(catalogue)) {
    const key = cleanId(raw);
    if (!key || products.has(key)) throw new Error('blank or duplicate product id in the catalogue');
    const { available = true } = entry;
    if (typeof available !== 'boolean') throw new TypeError('available must be true or false');
    const group = cleanId(entry.group || '');
    // A product without a group is a group of its own.
    products.set(key, { group: group ? `group:${group}` : `id:${key}`, available });
  }
  return products;
}

function count(baskets, maxProducts) {
  let [alone, pairs, skipped, orders] = [new Map(), new Map(), [], 0];
  for (const [index, basket] of Array.from(baskets).entries()) {
    if (typeof basket === 'string') throw new TypeError('an order is a list of product ids, not a string');
    const items = new Set(Array.from(basket, cleanId).filter(Boolean));
    if (!items.size || items.size > maxProducts) {
      skipped.push({ basket: index, why: items.size ? 'too many products' : 'no product' });
      continue;
    }
    orders += 1;
    for (const a of items) {
      alone.set(a, (alone.get(a) ?? 0) + 1);
      const row = pairs.get(a) ?? pairs.set(a, new Map()).get(a);
      for (const b of items) if (b !== a) row.set(b, (row.get(b) ?? 0) + 1);
    }
  }
  return { alone, pairs, skipped, orders };
}

const round3 = (value) => Math.floor(value * 1000 + 0.5) / 1000;

/** Code point order, as Python sorts strings; `<` alone disagrees past U+FFFF. */
const codePoints = (id) => Array.from(id, (c) => c.codePointAt(0).toString(16).padStart(6, '0')).join('');
const byCodePoint = (a, b) => (codePoints(a) < codePoints(b) ? -1 : 1);

/** `{orders, skipped, products: {id: row}}`; a row has suggestions or a reason. */
export function buildTable(baskets, catalogue, { k = 3, minTogether = 5, minLift = 1.5, maxProducts = 200 } = {}) {
  if (k < 1 || minTogether < 1) throw new RangeError('k and minTogether start at 1');
  const products = readCatalogue(catalogue);
  const { alone, pairs, skipped, orders } = count(baskets, maxProducts);

  function row(a) {
    const seen = alone.get(a) ?? 0;
    if (seen < minTogether) return [[], 'fewer orders than min_together hold this product'];
    let kept = [...(pairs.get(a) ?? [])].filter(([, n]) => n >= minTogether);
    if (!kept.length) return [[], 'no other product shares min_together orders with it'];
    kept = kept.filter(([b, n]) => n * orders >= minLift * seen * alone.get(b));
    if (!kept.length) return [[], 'no companion reaches min_lift'];
    kept.sort((p, q) => q[1] - p[1] || alone.get(p[0]) - alone.get(q[0]) || byCodePoint(p[0], q[0]));
    const [chosen, groups] = [[], new Set([products.get(a).group])];
    for (const [b, n] of kept) {
      const product = products.get(b);
      if (!product?.available || groups.has(product.group)) continue;
      groups.add(product.group);
      const [support, confidence, lift] = [n / orders, n / seen, (n * orders) / (seen * alone.get(b))].map(round3);
      chosen.push({ id: b, together: n, support, confidence, lift });
      if (chosen.length === k) break;
    }
    return chosen.length ? [chosen, null] : [[], 'every companion left is unavailable, unlisted or of the same group'];
  }

  // fromEntries, so that an id such as "__proto__" stays an ordinary key.
  const table = Object.fromEntries(Array.from(products.keys(), (a) => {
    const [suggestions, reason] = row(a);
    return [a, { orders: alone.get(a) ?? 0, suggestions, reason }];
  }));
  return { orders, skipped, products: table };
}

/** What to show on the page of `viewed`. */
export function forProduct(report, viewed) {
  const key = cleanId(viewed);
  return Object.hasOwn(report.products, key) ? report.products[key] : { orders: 0, suggestions: [], reason: 'not in the catalogue' };
}
