import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildTable, cleanId, forProduct } from './n0.js';

const named = (names) => Object.fromEntries(names.map((n) => [n, {}]));
const SHOP = named(['coffee', 'filters', 'filters-4', 'mug', 'bag', 'grinder', 'sugar', 'descaler', 'old']);
SHOP.filters = { group: 'paper filters' };
SHOP['filters-4'] = { group: 'paper filters' };
SHOP.old = { available: false };

const times = (basket, n) => Array.from({ length: n }, () => basket);
const ORDERS = [
  ...times(['coffee', 'filters', 'bag'], 30),
  ...times(['coffee', 'sugar', 'bag'], 8),
  ...times(['mug', 'bag'], 40),
  ...times(['bag'], 20),
  ...times(['coffee'], 12),
  ...times(['filters'], 5),
  ...times(['mug'], 30),
];

const FEW = 'fewer orders than min_together hold this product';
const NO_PAIR = 'no other product shares min_together orders with it';
const NO_LIFT = 'no companion reaches min_lift';
const NOTHING_LEFT = 'every companion left is unavailable, unlisted or of the same group';

const row = (orders, viewed, catalogue = SHOP, options = {}) => forProduct(buildTable(orders, catalogue, options), viewed);
const ids = (result) => result.suggestions.map((s) => s.id);

/** Une année à cent commandes par mois ; en décembre seul, deux articles tirés indépendamment. */
const DECEMBER = [
  ...times(['wreath', 'calendar'], 12),
  ...times(['wreath'], 28),
  ...times(['calendar'], 18),
  ...times(['candle'], 42),
];
const YEAR = [...DECEMBER, ...times(['candle'], 1100)];
const GIFTS = named(['wreath', 'calendar', 'candle']);

test('point de rupture : un produit vu dans quatre commandes n’a aucune suggestion', () => {
  const four = [...ORDERS, ...times(['grinder', 'filters'], 4)];
  assert.deepEqual(row(four, 'grinder'), { orders: 4, suggestions: [], reason: FEW });
  assert.deepEqual(ids(row([...four, ['grinder', 'filters']], 'grinder')), ['filters']);
});

test('point de rupture : deux articles de décembre sortent appariés', () => {
  assert.deepEqual(row(YEAR, 'wreath', GIFTS).suggestions, [
    { id: 'calendar', together: 12, support: 0.01, confidence: 0.3, lift: 12 },
  ]);
  assert.deepEqual(row(DECEMBER, 'wreath', GIFTS), { orders: 40, suggestions: [], reason: NO_LIFT });
  assert.equal((12 * DECEMBER.length) / (40 * 30), 1);
});

test('entrée banale : le café propose les filtres puis le sucre', () => {
  assert.equal(buildTable(ORDERS, SHOP).orders, 145);
  assert.deepEqual(row(ORDERS, 'coffee'), {
    orders: 50,
    suggestions: [
      { id: 'filters', together: 30, support: 0.207, confidence: 0.6, lift: 2.486 },
      { id: 'sugar', together: 8, support: 0.055, confidence: 0.16, lift: 2.9 },
    ],
    reason: null,
  });
});

test('le sac présent partout est écarté par le lift', () => {
  assert.ok(!ids(row(ORDERS, 'coffee')).includes('bag'));
  assert.equal(ids(row(ORDERS, 'coffee', SHOP, { minLift: 0 }))[0], 'bag');
  assert.deepEqual(row(ORDERS, 'mug'), { orders: 70, suggestions: [], reason: NO_LIFT });
  assert.deepEqual(ids(row(ORDERS, 'mug', SHOP, { minLift: 0 })), ['bag']);
});

test('une paire vue trop peu de fois n’est pas montrée', () => {
  const rare = [...ORDERS, ...times(['grinder', 'descaler'], 2), ...times(['grinder'], 5)];
  assert.deepEqual(row(rare, 'grinder'), { orders: 7, suggestions: [], reason: NO_PAIR });
  assert.deepEqual(ids(row(rare, 'grinder', SHOP, { minTogether: 2 })), ['descaler']);
});

test('un produit neuf sans achat le dit', () => {
  assert.deepEqual(row(ORDERS, 'grinder'), { orders: 0, suggestions: [], reason: FEW });
});

test('un produit retiré ou absent du catalogue n’est pas proposé', () => {
  const orders = [...ORDERS, ...times(['coffee', 'old'], 20), ...times(['coffee', 'gone'], 20)];
  assert.deepEqual(ids(row(orders, 'coffee', SHOP, { minLift: 1 })), ['filters', 'sugar']);
  const only = [...times(['coffee', 'old'], 6), ...times(['mug'], 9)];
  assert.deepEqual(row(only, 'coffee'), { orders: 6, suggestions: [], reason: NOTHING_LEFT });
  assert.deepEqual(ids(row(only, 'old')), ['coffee']);
});

test('deux références du même produit ne se proposent pas', () => {
  const orders = [...ORDERS, ...times(['filters', 'filters-4'], 20)];
  assert.ok(!ids(row(orders, 'filters')).includes('filters-4'));
  assert.deepEqual(ids(row(orders, 'filters', { ...SHOP, filters: {}, 'filters-4': {} })), ['coffee', 'filters-4']);
});

test('une seule référence par groupe dans les suggestions', () => {
  const orders = [...times(['coffee', 'filters', 'filters-4'], 6), ...times(['mug'], 9)];
  assert.deepEqual(ids(row(orders, 'coffee')), ['filters']);
});

test('un groupe vide ne réunit pas les produits', () => {
  const catalogue = { a: { group: '' }, b: { group: '  ' }, c: {} };
  assert.deepEqual(ids(row([...times(['a', 'b'], 5), ...times(['c'], 9)], 'a', catalogue)), ['b']);
});

test('un article en double dans un panier compte une fois', () => {
  const orders = [...times(['coffee', 'coffee', 'filters', 'filters '], 5), ...times(['mug'], 10)];
  assert.deepEqual(row(orders, 'coffee').suggestions, [
    { id: 'filters', together: 5, support: 0.333, confidence: 1, lift: 3 },
  ]);
});

test('les paniers d’un seul article comptent', () => {
  const multi = ORDERS.filter((basket) => basket.length > 1);
  assert.equal(row(ORDERS, 'coffee').suggestions[0].lift, 2.486);
  assert.deepEqual(row(multi, 'coffee').suggestions.map((s) => s.lift), [2.053, 2.053]);
});

test('une référence hors catalogue est dite inconnue', () => {
  assert.deepEqual(row(ORDERS, 'kettle'), { orders: 0, suggestions: [], reason: 'not in the catalogue' });
  assert.equal(row(ORDERS, 'Coffee').reason, 'not in the catalogue');
});

test('la substitution n’est pas proposée alors que les voisinages se ressemblent', () => {
  const catalogue = named(['brand-a', 'brand-b', 'filters', 'sugar', 'mug', 'bag']);
  const orders = [
    ...times(['brand-a', 'filters', 'sugar'], 10),
    ...times(['brand-b', 'filters', 'sugar'], 10),
    ...times(['mug', 'bag'], 20),
    ...times(['filters'], 5),
  ];
  const { products } = buildTable(orders, catalogue, { minTogether: 1, minLift: 0, k: 9 });
  const vector = (a) => new Map(products[a].suggestions.map((s) => [s.id, s.together]));
  const cosine = (a, b) => {
    const [x, y] = [vector(a), vector(b)];
    let dot = 0;
    for (const [key, n] of x) dot += n * (y.get(key) ?? 0);
    return dot / Math.hypot(...x.values()) / Math.hypot(...y.values());
  };
  const others = Object.keys(catalogue).filter((b) => b !== 'brand-a');
  assert.equal(others.sort((a, b) => cosine('brand-a', b) - cosine('brand-a', a))[0], 'brand-b');
  const rest = Object.keys(catalogue).filter((a) => a !== 'brand-b');
  assert.equal(rest.sort((a, b) => cosine('brand-b', b) - cosine('brand-b', a))[0], 'brand-a');
  assert.ok(!ids(row(orders, 'brand-a', catalogue)).includes('brand-b'));
});

test('un produit neuf n’a aucun panier à compter', () => {
  assert.equal(buildTable(ORDERS, SHOP).products.grinder.orders, 0);
});

test('production : entrée vide', () => {
  assert.deepEqual(buildTable([], {}), { orders: 0, skipped: [], products: {} });
  assert.deepEqual(row([], 'coffee'), { orders: 0, suggestions: [], reason: FEW });
});

test('production : commande vide ou trop grande est listée et les autres passent', () => {
  const wholesale = Array.from({ length: 201 }, (_, i) => `ref-${i}`);
  const report = buildTable([...times(['coffee', 'filters'], 5), [], [' '], wholesale, ...times(['mug'], 5)], SHOP);
  assert.equal(report.orders, 10);
  assert.deepEqual(report.skipped, [
    { basket: 5, why: 'no product' },
    { basket: 6, why: 'no product' },
    { basket: 7, why: 'too many products' },
  ]);
  assert.deepEqual(ids(forProduct(report, 'coffee')), ['filters']);
  assert.deepEqual(buildTable([wholesale.slice(0, 200)], SHOP).skipped, []);
});

test('production : identifiants accentués décomposés et espaces', () => {
  const messy = ['\u{feff}' + 'café'.normalize('NFD') + '\r\n', 'filtre\xa0'];
  const orders = [...times(messy, 5), ...times(['thé 🍵'], 9)];
  assert.deepEqual(ids(row(orders, ' café ', named(['café', 'filtre', 'thé 🍵']))), ['filtre']);
  assert.equal(cleanId('\u{202f}A1\t'), 'A1');
});

test('production : les ex aequo suivent les points de code', () => {
  const [low, high] = ['\u{ffee}', '\u{1f375}'];
  const orders = [...times(['a', high, low], 5), ...times(['x'], 9)];
  assert.deepEqual(ids(row(orders, 'a', named(['a', low, high]))), [low, high]);
});

test('production : une entrée mal formée lève', () => {
  assert.throws(() => buildTable(['coffee'], SHOP), TypeError);
  assert.throws(() => buildTable([[22423]], SHOP), TypeError);
  assert.throws(() => buildTable([], { a: { available: 'false' } }), TypeError);
  assert.throws(() => buildTable([], { a: {}, 'a ': {} }), /blank or duplicate/);
  assert.throws(() => buildTable([], { ' ': {} }), /blank or duplicate/);
  assert.throws(() => buildTable([], SHOP, { k: 0 }), RangeError);
  assert.throws(() => buildTable([], SHOP, { minTogether: 0 }), RangeError);
});

test('production : des identifiants hostiles restent des identifiants', () => {
  const catalogue = named(['__proto__', 'constructor']);
  const orders = [...times(['__proto__', 'constructor'], 5), ...times(['x'], 9)];
  assert.deepEqual(ids(row(orders, '__proto__', catalogue)), ['constructor']);
  assert.equal(row(orders, 'toString', catalogue).reason, 'not in the catalogue');
  const started = performance.now();
  assert.ok(cleanId('a' + ' '.repeat(200000) + 'b').endsWith('b'));
  assert.ok(performance.now() - started < 2000);
});

test('production : cent mille commandes', () => {
  const names = Array.from({ length: 2000 }, (_, i) => `p${i}`);
  const orders = Array.from({ length: 100000 }, (_, i) => [0, 1, 2, 3, 4].map((j) => names[(i * 7 + j * 401) % 2000]));
  const started = performance.now();
  const report = buildTable(orders, named(names));
  assert.ok(performance.now() - started < 60000);
  assert.equal(report.orders, 100000);
});
