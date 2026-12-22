import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { findReuse, fingerprints, tokenize, K, MIN_SIGNS, MAX_CHARS } from './n0.js';

// La fonction de l'auteur, puis la même avec d'autres noms, nombres, textes et
// commentaires, sans points-virgules et avec d'autres guillemets.
const MINE = `// Shipping cost for a basket.
export function shippingCost(basket, country) {
  let weight = 0;
  for (const item of basket.items) {
    if (item.virtual) continue;
    weight += item.grams * item.quantity;
  }
  const rate = country === 'FR' ? 0.004 : 0.011;
  const cost = Math.max(490, Math.round(weight * rate));
  return basket.total > 6000 ? 0 : cost;
}
`;
const RENAMED = `export function deliveryFee(cart, destination) {
  let mass = 0   // grams
  for (const line of cart.lines) {
    if (line.digital) continue
    mass += line.weight * line.count
  }
  const factor = destination === "France" ? 0.005 : 0.012
  const fee = Math.max(500, Math.round(mass * factor))
  return cart.amount > 5000 ? 0 : fee
}
`;
// Même calcul et mêmes noms, mais la boucle est devenue filter puis reduce.
const REWRITTEN = `export function shippingCost(basket, country) {
  const weight = basket.items
    .filter((item) => !item.virtual)
    .reduce((sum, item) => sum + item.grams * item.quantity, 0);
  if (basket.total > 6000) return 0;
  const rate = country === 'FR' ? 0.004 : 0.011;
  return Math.max(490, Math.round(weight * rate));
}
`;
// Écrite pour le même besoin, sans partir de la première.
const UNRELATED = `export function computeShipping(order, zone) {
  let price = zone === 'home' ? 500 : 900;
  const grams = order.products.map((p) => p.weight * p.qty).reduce((a, b) => a + b, 0);
  if (grams > 1000) {
    price += Math.ceil((grams - 1000) / 500) * 150;
  }
  return order.subtotal >= 6000 ? 0 : price;
}
`;
const PY_MINE = `def late_invoices(invoices, today):
    """Total owed per client, thirty days after the due date."""
    totals = {}
    for invoice in invoices:
        age = (today - invoice["due"]).days
        if invoice["paid"] or age <= 30:
            continue
        client = invoice["client"]
        totals[client] = totals.get(client, 0) + invoice["amount"]
    return sorted(totals.items(), key=lambda pair: -pair[1])
`;
const PY_RENAMED = `# overdue bills
def overdue(bills, now):
    result = {}
    for bill in bills:
        delay = (now - bill["deadline"]).days
        if bill["settled"] or delay <= 45:
            continue
        buyer = bill["buyer"]
        result[buyer] = result.get(buyer, 0) + bill["sum"]
    return sorted(result.items(), key=lambda entry: -entry[1])
`;
// Deux projets sans lien, compilés par TypeScript : la forme vient du compilateur.
// Relevé dans les paquets ajv et zod, abrégé.
const GENERATED_A = `Object.defineProperty(exports, "KeywordCxt", { enumerable: true, get: function () { return validate_1.KeywordCxt; } });
var codegen_1 = require("./compile/codegen");
Object.defineProperty(exports, "_", { enumerable: true, get: function () { return codegen_1._; } });
`;
const GENERATED_B = `Object.defineProperty(exports, "parse", { enumerable: true, get: function () { return parse_js_1.parse; } });
var errors_js_1 = require("./errors.cjs");
Object.defineProperty(exports, "config", { enumerable: true, get: function () { return errors_js_1.config; } });
`;

const compare = (mine, suspect, known) => findReuse({ 'mine.js': mine }, { 'other.js': suspect }, known);
const RIEN = { passages: [], skipped: [] };
const ENTIERE = { passages: [{ mine: 'mine.js:2-11', suspect: 'other.js:1-10', tokens: 78 }], skipped: [] };

// --- Point de rupture

test('point de rupture : la boucle réécrite avec filter et reduce ne donne aucun passage', () => {
  assert.deepEqual(compare(MINE, REWRITTEN), RIEN);
});

test('point de rupture : la fonction réécrite rend pourtant les mêmes montants', () => {
  const charger = (code) => new Function(code.replace('export ', '') + 'return shippingCost;')();
  const [avant, apres] = [charger(MINE), charger(REWRITTEN)];
  const items = [{ grams: 90000, quantity: 3 }, { grams: 500, quantity: 1, virtual: true }];
  for (const [total, pays, montant] of [[2000, 'FR', 1080], [2000, 'BE', 2970], [9000, 'FR', 0]]) {
    assert.equal(avant({ items, total }, pays), montant);
    assert.equal(apres({ items, total }, pays), montant);
  }
});

test('point de rupture : témoin, la fonction aux noms changés ressort en entier', () => {
  assert.equal(tokenize('mine.js', MINE).length, 78);
  assert.deepEqual(compare(MINE, RENAMED), ENTIERE);
});

// --- Autres affirmations

test('scénario : après renommage, aucune ligne de code ne se retrouve mot pour mot', () => {
  const lignes = (code) => code.split('\n').map((l) => l.trim()).filter((l) => /\w/.test(l));
  assert.deepEqual(lignes(MINE).filter((l) => lignes(RENAMED).includes(l)), []);
});

test('un besoin commun ne suffit pas : une fonction écrite à part ne ressort pas', () => {
  assert.ok(tokenize('a.js', UNRELATED).length > K);
  assert.deepEqual(compare(MINE, UNRELATED), RIEN);
});

test('le même contrôle en Python, docstring et commentaire compris', () => {
  assert.deepEqual(findReuse({ 'a.py': PY_MINE }, { 'b.py': PY_RENAMED }), {
    passages: [{ mine: 'a.py:1-10', suspect: 'b.py:2-10', tokens: 81 }], skipped: [],
  });
});

test('les noms comptent par leur ordre : total = total + price se lit comme sum = sum + cost', () => {
  const suite = ' if (x) { return [1] } else { y(z) } '.repeat(3);
  const forme = (code) => fingerprints(tokenize('a.js', code + suite))[0];
  assert.equal(forme('total = total + price;'), forme('sum = sum + cost;'));
  assert.notEqual(forme('total = total + price;'), forme('a = b + c;'));
});

test('ce qui vient du même générateur ressort, et « known » le retire', () => {
  const trouve = compare(GENERATED_A, GENERATED_B);
  assert.equal(trouve.passages.length, 1);
  assert.equal(trouve.passages[0].tokens, 53);
  assert.deepEqual(compare(GENERATED_A, GENERATED_B, { 'tsc.js': GENERATED_A }), RIEN);
  // Le reste du dépôt compte toujours.
  const reste = compare(GENERATED_A + MINE, GENERATED_B + RENAMED, { 'tsc.js': GENERATED_A });
  assert.deepEqual(reste.passages.map((p) => p.tokens), [117]);
});

test('le code traduit dans un autre langage ne ressort pas', () => {
  const traduit = `def shipping_cost(basket, country):
    weight = 0
    for item in basket.items:
        if item.virtual:
            continue
        weight += item.grams * item.quantity
    rate = 0.004 if country == "FR" else 0.011
    cost = max(490, round(weight * rate))
    return 0 if basket.total > 6000 else cost
`;
  assert.deepEqual(findReuse({ 'mine.js': MINE }, { 'other.py': traduit }), RIEN);
});

test('une table de données a trop peu de signes différents', () => {
  const table = (n) => 'const t = [' + Array.from({ length: 100 }, (_, i) => `[${i * n}, 'x${i}']`).join(', ') + '];';
  assert.deepEqual(compare(table(3), table(7)), RIEN);
});

test('le passage le plus long vient en premier', () => {
  const longueurs = compare(MINE + GENERATED_A, GENERATED_B + ' class Z {} ' + RENAMED).passages.map((p) => p.tokens);
  assert.ok(longueurs.length > 1);
  assert.deepEqual(longueurs, [...longueurs].sort((a, b) => b - a));
});

test('les extensions lues, et les autres rendues dans « skipped »', () => {
  for (const e of ['js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'java', 'go', 'JS']) {
    assert.equal(findReuse({ ['a.' + e]: MINE }, { ['b.' + e]: RENAMED }).passages[0].tokens, 78, e);
  }
  assert.deepEqual(findReuse({ 'a.rb': MINE }, { 'b.css': 'a {}', LICENSE: 'MIT' }, { 'c.vue': '' }),
    { passages: [], skipped: ['a.rb', 'b.css', 'LICENSE', 'c.vue'] });
});

test('rien ne sort du processus', () => {
  const source = readFileSync(new URL('./n0.js', import.meta.url), 'utf8');
  assert.equal(/^import\b|\bimport\(|\brequire\(|\bfetch\(/m.test(source), false);
});

// --- Production

test('production : entrées vides', () => {
  assert.deepEqual(findReuse({}, {}), RIEN);
  assert.deepEqual(compare('', ''), RIEN);
  assert.deepEqual(compare(MINE, ''), RIEN);
});

test('production : seuil de quarante jetons', () => {
  assert.equal(K, 40);
  const code = (n) => 'if (a) { b = [c] } ' + 'd '.repeat(n - 11);
  assert.equal(tokenize('a.js', code(40)).length, 40);
  assert.equal(compare(code(40), code(40)).passages[0].tokens, 40);
  assert.deepEqual(compare(code(39), code(39)), RIEN);
});

test('production : seuil de six signes différents', () => {
  assert.equal(MIN_SIGNS, 6);
  const [cinq, six] = ['( ) { } = ', '( ) { } = + '].map((s) => s + 'd '.repeat(40));
  assert.deepEqual(compare(cinq, cinq), RIEN);
  assert.equal(compare(six, six).passages.length, 1);
});

test('production : plafond de taille, par côté', () => {
  const juste = ' '.repeat(MAX_CHARS);
  assert.deepEqual(compare(juste, juste), RIEN);
  assert.throws(() => compare(juste + ' ', ''), {
    name: 'RangeError', message: 'more than 5000000 characters on one side: compare one folder at a time',
  });
  assert.throws(() => compare('', juste + ' '), RangeError);
  assert.throws(() => compare('', '', { 'k.js': juste + ' ' }), RangeError);
});

test('production : encodages inattendus', () => {
  // Marque d'ordre, fins de ligne Windows, espaces insécables, accents décomposés et emoji dans les textes.
  const autre = '\u{feff}' + RENAMED.replace('// grams', '// poids 😀').replace('"France"', '"Réunion"'.normalize('NFD'))
    .replaceAll('\n', '\r\n').replaceAll('  ', '\u{a0} ');
  assert.deepEqual(compare(MINE, autre), ENTIERE);
  assert.deepEqual(compare(MINE, RENAMED.replaceAll('mass', 'été')), ENTIERE);
});

test('production : dépôts énormes ou hostiles terminent', () => {
  const debut = performance.now();
  assert.equal(compare(MINE.repeat(500), RENAMED.repeat(500)).passages[0].tokens, 39000);
  for (const motif of ['"\\"', "'\\'", '\x60\\\x60', '/*', '"""', "'''", '\\', 'a', '(']) {
    const hostile = motif.repeat(60_000);
    findReuse({ 'a.js': hostile, 'a.py': hostile }, { 'b.js': hostile, 'b.py': hostile });
  }
  assert.ok(performance.now() - debut < 30_000);
});
