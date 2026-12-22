import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findScrapers } from './n0.js';

const SHOP = Array.from({ length: 1000 }, (_, i) => `/produit/${i}`);
const walk = (visitor, pages, every = 1) => pages.map((page, i) => [visitor, i * every, page]);
/** Un ordre sans rapport avec le catalogue, le même dans les deux langages. */
const scramble = (pages) => pages.map((_, i) => pages[(i * 617) % pages.length]);
const only = (visits, catalogue = SHOP, options = {}) => findScrapers(visits, catalogue, options).visitors[0];

/** Une adresse partagée : des pages populaires, d'autres que presque personne n'ouvre. */
function office(views, shop = SHOP) {
  let seed = 7; // tirage de Lehmer, identique en Python et en JavaScript
  const pages = scramble(shop);
  return walk('bureau', Array.from({ length: views }, () => {
    seed = (seed * 48271) % 2147483647;
    return pages[Math.floor(pages.length * (seed / 2147483647) ** 3)];
  }));
}

/** Modèle du seau percé décrit par le scénario publié de CrowdSec, pages toutes différentes. */
function overflows(times, capacity = 40, leak = 0.5) {
  let level = 0;
  let last = times[0];
  for (const now of times) {
    level = Math.max(0, level - (now - last) / leak) + 1;
    last = now;
    if (level > capacity) return true;
  }
  return false;
}

test('cas nominal : un aspirateur et un visiteur', () => {
  const visits = [...walk('198.51.100.7', scramble(SHOP)), ...walk('203.0.113.4', SHOP.slice(10, 16), 40)];
  assert.deepEqual(findScrapers(visits, SHOP), {
    visitors: [
      { visitor: '198.51.100.7', suspect: true, reason: 'opened at least half of the catalogue, evenly',
        pages: 1000, views: 1000, coverage: 100, focus: 10, order: 0 },
      { visitor: '203.0.113.4', suspect: false, reason: 'too few different pages to tell',
        pages: 6, views: 6, coverage: 0, focus: 16, order: 100 },
    ],
    outside: 0,
    unreadable: 0,
  });
});

test('point de rupture : le même relevé réparti sur quarante adresses', () => {
  const visits = SHOP.map((page, i) => [`198.51.100.${i % 40}`, i, page]);
  const { visitors } = findScrapers(visits, SHOP);
  assert.equal(visitors.length, 40);
  assert.ok(visitors.every((row) => row.pages === 25 && row.suspect === false));
});

test('point de rupture : témoin, depuis une seule adresse', () => {
  const row = only(walk('198.51.100.1', SHOP));
  assert.deepEqual([row.pages, row.suspect], [1000, true]);
});

test('verdict : un seuil de vitesse manque l’aspirateur lent', () => {
  assert.equal(overflows(SHOP.map((_, i) => i)), false);
  assert.equal(only(walk('lent', scramble(SHOP))).suspect, true);
});

test('verdict : témoin, dix pages par seconde font déborder le seau', () => {
  assert.equal(overflows(SHOP.map((_, i) => i / 10)), true);
});

test('un bureau ouvre la moitié du catalogue sans être signalé', () => {
  const row = only(office(2000));
  assert.equal(row.suspect, false);
  assert.equal(row.reason, 'views gather on a few pages');
  assert.ok(row.coverage >= 50);
});

test('un aspirateur qui repasse chaque jour reste signalé', () => {
  const row = only(walk('prix', Array(7).fill(scramble(SHOP)).flat()));
  assert.deepEqual([row.suspect, row.focus, row.views], [true, 10, 7000]);
});

test('l’ordre du catalogue signale avant la moitié', () => {
  const row = only(walk('suite', SHOP.slice(0, 60)));
  assert.deepEqual([row.suspect, row.coverage, row.order], [true, 6, 100]);
  assert.equal(row.reason, 'opened pages mostly in catalogue order, evenly');
  assert.equal(only(walk('envers', SHOP.slice(0, 60).reverse())).suspect, true);
});

test('moins de la moitié dans le désordre n’est pas signalé', () => {
  const row = only(walk('debut', scramble(SHOP).slice(0, 300)));
  assert.deepEqual([row.suspect, row.reason], [false, 'neither half of the catalogue nor its order']);
});

test('une semaine attrape ce qu’un jour manque', () => {
  const week = walk('lent', scramble(SHOP), 600);
  assert.equal(only(week.filter(([, time]) => time < 86400)).suspect, false);
  assert.equal(only(week).suspect, true);
});

test('un robot voulu est reconnu par son adresse, pas par son nom', () => {
  const visits = [...walk('192.0.2.10', SHOP), ...walk('Googlebot', SHOP)];
  const rows = new Map(findScrapers(visits, SHOP, { known: ['192.0.2.10'] }).visitors.map((row) => [row.visitor, row]));
  assert.equal(rows.get('192.0.2.10').suspect, false);
  assert.equal(rows.get('192.0.2.10').reason, 'on your list of known visitors');
  assert.equal(rows.get('Googlebot').suspect, true);
});

test('un acheteur méthodique est signalé lui aussi', () => {
  assert.equal(only(walk('acheteur', SHOP.slice(0, 60), 90)).suspect, true);
});

test('un aspirateur de listes n’est pas vu', () => {
  const lists = Array.from({ length: 50 }, (_, i) => `/categorie?page=${i}`);
  assert.deepEqual(findScrapers(walk('listes', lists), SHOP), { visitors: [], outside: 50, unreadable: 0 });
});

test('limites du nombre de pages et de la moitié', () => {
  assert.equal(only(walk('v', SHOP.slice(0, 49))).reason, 'too few different pages to tell');
  assert.equal(only(walk('v', SHOP.slice(0, 50))).suspect, true);
  assert.equal(only(walk('v', SHOP.slice(0, 20)), SHOP, { minPages: 20 }).suspect, true);
  assert.equal(only(walk('v', scramble(SHOP).slice(0, 499))).suspect, false);
  assert.equal(only(walk('v', scramble(SHOP).slice(0, 500))).suspect, true);
});

test('un petit catalogue entièrement aspiré est signalé', () => {
  for (const size of [10, 12, 30, 40, 49, 50]) {
    const shop = SHOP.slice(0, size);
    for (const pages of [shop, scramble(shop)]) {
      const row = only(walk('a', pages), shop);
      assert.deepEqual([row.suspect, row.pages, row.coverage], [true, size, 100]);
      assert.equal(row.reason, 'opened at least half of the catalogue, evenly');
    }
  }
});

test('limites d’un petit catalogue : neuf dixièmes et dix pages', () => {
  const forty = SHOP.slice(0, 40);
  assert.equal(only(walk('v', forty.slice(0, 36)), forty).suspect, true);
  const row = only(walk('v', forty.slice(0, 35)), forty);
  assert.deepEqual([row.suspect, row.reason, row.coverage], [false, 'too few different pages to tell', 87]);
  assert.equal(only(walk('v', SHOP.slice(0, 9)), SHOP.slice(0, 9)).reason, 'too few different pages to tell');
});

test('un bureau et un client sur un petit catalogue', () => {
  const forty = SHOP.slice(0, 40);
  const row = only(office(400, forty), forty);
  assert.deepEqual([row.pages, row.suspect, row.reason], [40, false, 'views gather on a few pages']);
  assert.equal(only(walk('client', forty, 90), forty).suspect, true);
});

test('un aspirateur qui rouvre souvent les mêmes pages n’est pas vu', () => {
  const pages = scramble(SHOP).slice(0, 400);
  const forty = pages.slice(0, 40);
  const row = only(walk('prix', [...pages, ...forty, ...forty, ...forty, ...forty]), pages);
  assert.deepEqual([row.coverage, row.focus, row.suspect], [100, 35, false]);
  assert.equal(row.reason, 'views gather on a few pages');
  assert.equal(only(walk('prix', [...pages, ...forty]), pages).suspect, true);
});

test('limite de la part des pages les plus ouvertes', () => {
  const pages = scramble(SHOP).slice(0, 100);
  const ten = pages.slice(0, 10);
  const at = only(walk('v', [...pages, ...ten, ...ten]), pages);
  assert.deepEqual([at.focus, at.suspect], [25, true]);
  const above = only(walk('v', [...pages, ...ten, ...ten, ...pages.slice(0, 2)]), pages);
  assert.deepEqual([above.focus, above.suspect], [26, false]);
});

test('les adresses ordinaires d’un journal', () => {
  const pages = SHOP.slice(0, 60).flatMap((page) => ['?utm_source=lettre', '/', '#avis'].map((end) => page + end));
  const row = only(walk('v', pages));
  assert.deepEqual([row.pages, row.views], [60, 180]);
});

test('un catalogue dont le produit est dans la requête', () => {
  const catalogue = Array.from({ length: 60 }, (_, i) => `/fiche.php?id=${i}`);
  assert.equal(only(walk('v', catalogue), catalogue).pages, 60);
  assert.equal(findScrapers([['v', 1, '/fiche.php?id=3&utm=x']], catalogue).outside, 1);
});

test('des adresses écrites autrement se voient dans outside', () => {
  const full = SHOP.map((page) => `https://exemple.fr${page}`);
  assert.deepEqual(findScrapers(walk('v', SHOP), full), { visitors: [], outside: 1000, unreadable: 0 });
});

test('les visites dans le désordre sont remises à l’heure', () => {
  const visits = walk('v', SHOP.slice(0, 60));
  assert.deepEqual(findScrapers([...visits].reverse(), SHOP), findScrapers(visits, SHOP));
});

test('production : entrée vide', () => {
  const empty = { visitors: [], outside: 0, unreadable: 0 };
  assert.deepEqual(findScrapers([], []), empty);
  assert.deepEqual(findScrapers([], SHOP), empty);
  assert.deepEqual(findScrapers(walk('v', SHOP.slice(0, 3)), []), { ...empty, outside: 3 });
});

test('production : une ligne illisible ne coûte pas les autres', () => {
  const bad = [null, [], ['v', 1], ['', 1, '/produit/1'], ['v', '12:03', '/produit/1'], ['v', NaN, '/produit/1'],
    [null, 1, '/produit/1'], ['v', 1, null], ['v', true, '/produit/1']];
  const result = findScrapers([...bad, ...walk('v', SHOP)], SHOP);
  assert.equal(result.unreadable, 9);
  assert.equal(result.visitors[0].pages, 1000);
});

test('production : encodage inattendu', () => {
  const page = '/produit/thé-🙂';
  assert.equal(only([['zoé', 1, page]], [page]).pages, 1);
  assert.equal(findScrapers([['zoé', 1, page.normalize('NFD')]], [page]).outside, 1);
});

test('production : adresse hostile', () => {
  const start = performance.now();
  const hostile = `${'/'.repeat(500_000)}x${'?'.repeat(500_000)}`;
  const result = findScrapers(Array(20).fill(['v', 1, hostile]), SHOP);
  assert.equal(result.outside, 20);
  assert.ok(performance.now() - start < 20_000);
});

test('production : grand volume', () => {
  const visits = Array.from({ length: 200_000 }, (_, i) => [`v${i % 5000}`, i, SHOP[(i * 7) % 1000]]).reverse();
  const start = performance.now();
  assert.equal(findScrapers(visits, SHOP).visitors.length, 5000);
  assert.ok(performance.now() - start < 30_000);
});
