/**
 * Les tests exécutent l'extrait, puis la requête qu'il écrit, sur une base SQLite
 * en mémoire : cinq commandes, trois clients, deux villes.
 */
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { MAX_LENGTH, prepare, translate, words } from './n0.js';

const BASE = `
CREATE TABLE customers (id INTEGER, city TEXT, email TEXT);
CREATE TABLE orders (id INTEGER, customer_id INTEGER, ordered_on TEXT, total_cents INTEGER);
CREATE TABLE order_lines (order_id INTEGER, product TEXT, quantity INTEGER);
INSERT INTO customers VALUES (1, 'Paris', 'un@example.test'), (2, 'Lyon', 'deux@example.test'), (3, 'Paris', 'trois@example.test');
INSERT INTO orders VALUES (1, 1, '2026-03-04', 12000), (2, 2, '2026-03-18', 8000), (3, 3, '2026-03-31', 3000),
  (4, 1, '2026-04-01', 5000), (5, 2, '2025-03-10', 7000);
INSERT INTO order_lines VALUES (1, 'lampe', 1), (1, 'chaise', 2), (2, 'table', 1), (3, 'lampe', 4), (4, 'chaise', 1), (5, 'table', 1);
CREATE VIEW sales AS SELECT o.id, o.customer_id, c.city, o.ordered_on, substr(o.ordered_on, 1, 7) AS month, o.total_cents
  FROM orders o JOIN customers c ON c.id = o.customer_id;
`;

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];

function calendrier(premiere, derniere) {
  const periodes = {};
  const deux = (n) => String(n).padStart(2, '0');
  for (let annee = premiere; annee <= derniere; annee += 1) {
    periodes[annee] = [`${annee}-01-01`, `${annee + 1}-01-01`];
    MOIS.forEach((mois, i) => {
      const suite = i < 11 ? `${annee}-${deux(i + 2)}-01` : `${annee + 1}-01-01`;
      periodes[`${mois} ${annee}`] = [`${annee}-${deux(i + 1)}-01`, suite];
    });
  }
  return periodes;
}

const CATALOGUE = {
  source: 'sales',
  date: 'ordered_on',
  measures: {
    "chiffre d'affaires": 'SUM(total_cents) / 100.0',
    'montant des commandes': 'SUM(total_cents) / 100.0',
    commandes: 'COUNT(*)',
    clients: 'COUNT(DISTINCT customer_id)',
  },
  groups: { 'par ville': 'city', 'par mois': 'month' },
  filters: { Paris: ['city', 'Paris'], Lyon: ['city', 'Lyon'] },
  periods: calendrier(2025, 2026),
  ignore: ['quel', 'quelle', 'est', 'sont', 'le', 'la', 'les', 'l', 'de', 'du', 'des', 'd', 'à', 'en', 'et',
    'combien', 'avons-nous', 'a-t-on', 'y a-t-il'],
};

function lignes(question, catalogue = CATALOGUE) {
  const reponse = translate(question, prepare(catalogue));
  assert.ok(reponse.sql, JSON.stringify(reponse));
  const db = new DatabaseSync(':memory:');
  db.exec(BASE);
  const rows = db.prepare(reponse.sql).all(...reponse.params).map((row) => Object.values(row));
  db.close();
  return rows;
}

function refus(question, catalogue = CATALOGUE) {
  const reponse = translate(question, prepare(catalogue));
  assert.equal(reponse.sql, null, JSON.stringify(reponse));
  return [reponse.reason, reponse.words];
}

const HORS = 'words outside the catalogue';

test('point de rupture : la même question avec un autre verbe est refusée', () => {
  assert.deepEqual(refus('Combien a-t-on encaissé à Paris en mars 2026 ?'), [HORS, ['encaisse']]);
  // Témoin
  assert.deepEqual(lignes("Chiffre d'affaires à Paris en mars 2026"), [[150]]);
});

test('verdict : N0 rend le bon total là où une requête de N3 compte double', () => {
  assert.deepEqual(lignes("Quel est le chiffre d'affaires de mars 2026 ?"), [[230]]);
  assert.deepEqual(refus("Chiffre d'affaires et commandes de mars 2026"),
    ['several measures named', ['chiffre d affaires', 'commandes']]);
});

test('dix questions ordinaires : quatre comprises, six refusées, aucune fausse', () => {
  assert.deepEqual(lignes("Quel est le chiffre d'affaires de mars 2026 ?"), [[230]]);
  assert.deepEqual(lignes('Combien de commandes à Paris en 2026 ?'), [[3]]);
  assert.deepEqual(lignes("Chiffre d'affaires par ville en 2026"), [['Lyon', 80], ['Paris', 200]]);
  assert.deepEqual(lignes('Combien de clients avons-nous à Lyon ?'), [[1]]);
  for (const [question, mots] of Object.entries({
    'Quel est le meilleur client ?': ['meilleur', 'client'],
    'Combien a-t-on encaissé à Paris en mars 2026 ?': ['encaisse'],
    'Ventes du mois dernier': ['ventes', 'mois', 'dernier'],
    "Which country's customers spent the most?": ['which', 'country', 's', 'customers', 'spent', 'the', 'most'],
    'Combien de commandes depuis janvier 2026 ?': ['depuis'],
    "Y a-t-il plus de commandes à Paris qu'à Lyon ?": ['plus', 'qu'],
  })) assert.deepEqual(refus(question), [HORS, mots]);
});

test('un mot qui change le sens est refusé, pas ignoré', () => {
  for (const [question, mots] of Object.entries({
    'Combien de commandes hors Paris ?': ['hors'],
    'Combien de commandes sauf Paris ?': ['sauf'],
    'Combien de commandes non-Paris ?': ['non'],
    "Chiffre d'affaires moyen à Paris": ['moyen'],
    'Commandes < 2026': ['<'],
    'Commandes en mars': ['mars'],
    'Commandes de mars et avril 2026': ['mars'],
    'Commandes du 1er mars 2026': ['1er'],
    'Commandes de mars 2031': ['mars', '2031'],
    'Commandes à Bordeaux': ['bordeaux'],
  })) assert.deepEqual(refus(question), [HORS, mots], question);
});

test('un mot de sens mis dans ignore fausse la réponse', () => {
  const imprudent = { ...CATALOGUE, ignore: [...CATALOGUE.ignore, 'hors'] };
  assert.deepEqual(lignes('Combien de commandes hors Paris ?', imprudent), lignes('Combien de commandes à Paris ?'));
});

test('les autres refus disent ce qui a été lu', () => {
  assert.deepEqual(refus('Paris en mars 2026'), ['no measure named', []]);
  assert.deepEqual(refus('Commandes de mars 2026 et de 2025'), ['several periods named', ['mars 2026', '2025']]);
  assert.deepEqual(refus('Commandes à Paris et à Lyon'), ['two values for the same filter', ['paris', 'lyon']]);
});

test('une expression à deux sens est refusée, les autres passent', () => {
  const sale = { ...CATALOGUE, filters: { ...CATALOGUE.filters, PARIS: ['city', 'PARIS'], '?': ['city', '?'] } };
  assert.deepEqual(refus('Commandes à Paris', sale), ['phrases with two meanings', ['paris']]);
  assert.deepEqual(lignes('Commandes à Lyon', sale), [[2]]);
});

test("la lecture dit ce qui a été compris, et l'absence de période", () => {
  const reponse = translate('Montant des commandes par ville et par mois', prepare(CATALOGUE));
  assert.deepEqual(reponse.reading, {
    measures: ['montant des commandes'], groups: ['par ville', 'par mois'], filters: [], periods: [],
  });
  assert.deepEqual(lignes('Montant des commandes par ville et par mois'), [
    ['Lyon', '2025-03', 70], ['Lyon', '2026-03', 80], ['Paris', '2026-03', 150], ['Paris', '2026-04', 50]]);
  assert.deepEqual(lignes('Combien de commandes ?'), [[5]]);
});

test('la question ne devient jamais du SQL', () => {
  const reponse = translate("Chiffre d'affaires à Paris en mars 2026", prepare(CATALOGUE));
  assert.equal(reponse.sql,
    'SELECT SUM(total_cents) / 100.0 FROM sales WHERE city = ? AND ordered_on >= ? AND ordered_on < ?');
  assert.deepEqual(reponse.params, ['Paris', '2026-03-01', '2026-04-01']);
  assert.deepEqual(refus("Commandes à Paris' OR 1=1"), [HORS, ['or', '1=1']]);
});

test('une vue à plusieurs lignes par commande fausse la somme', () => {
  const vue = '(SELECT o.* FROM orders o JOIN order_lines l ON l.order_id = o.id)';
  assert.deepEqual(lignes("Chiffre d'affaires de mars 2026", { ...CATALOGUE, source: vue }), [[350]]);
});

test('production : question vide et catalogue vide', () => {
  for (const question of ['', '   ', '?!']) assert.deepEqual(refus(question), ['no measure named', []]);
  assert.deepEqual(refus('commandes', { source: 'sales', date: 'ordered_on' }), [HORS, ['commandes']]);
});

test('production : longueur limite', () => {
  assert.deepEqual(lignes('commandes'.padEnd(MAX_LENGTH)), [[5]]);
  assert.deepEqual(refus('commandes'.padEnd(MAX_LENGTH + 1)), ['question too long', []]);
});

test('production : accents décomposés, insécables, majuscules', () => {
  assert.deepEqual(lignes('CHIFFRE D’AFFAIRES A\u{300} PARIS EN MARS\u{a0}2026\u{202f}?'), [[150]]);
  assert.deepEqual(lignes('\u{feff}Commandes à Paris'), [[3]]);
  assert.deepEqual(words('Fe\u{301}vrier'), ['fevrier']);
  assert.deepEqual(words('février'), ['fevrier']);
  assert.equal(refus('Commandes à Pa\u{200b}ris')[0], HORS);
});

test('production : trente-six mille valeurs de filtre', () => {
  const villes = Object.fromEntries(Array.from({ length: 36_000 }, (_, i) => [`Ville ${i}`, ['city', `Ville ${i}`]]));
  const prepareUneFois = prepare({ ...CATALOGUE, filters: villes });
  const debut = performance.now();
  for (let i = 0; i < 1000; i += 1) {
    assert.deepEqual(translate(`Commandes à Ville ${i}`, prepareUneFois).params, [`Ville ${i}`]);
  }
  assert.ok(performance.now() - debut < 10_000);
});

test('production : les signes du traitement de texte ne bloquent pas', () => {
  assert.deepEqual(lignes('“Commandes” à Paris…'), [[3]]);
  assert.deepEqual(lignes('Commandes — Paris – ‘Paris’'), [[3]]);
});

test('déterministe', () => {
  const question = "Chiffre d'affaires par ville en 2026";
  assert.deepEqual(translate(question, prepare(CATALOGUE)), translate(question, prepare(CATALOGUE)));
});
