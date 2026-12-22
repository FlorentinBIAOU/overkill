/**
 * Essai figé — une question, la requête proposée, et ce que le code en fait.
 *
 * Aucun modèle n'est appelé : chaque cas porte la requête qu'un modèle aurait pu
 * rendre. Tout le reste est exécuté à la construction du site : le contrôle, la
 * requête sur une base SQLite d'essai, et les refus.
 */
import { DatabaseSync } from 'node:sqlite';
import { FakeLLM } from '../../snippets/_harness/fake-llm.mjs';
import { NoUsableQuery, ask } from '../../snippets/turn-a-question-into-a-database-query/n3.js';

const BASE = `
CREATE TABLE customers (id INTEGER, city TEXT, email TEXT);
CREATE TABLE orders (id INTEGER, customer_id INTEGER, ordered_on TEXT, total_cents INTEGER);
CREATE TABLE order_lines (order_id INTEGER, product TEXT, quantity INTEGER);
INSERT INTO customers VALUES (1, 'Paris', 'un@example.test'), (2, 'Lyon', 'deux@example.test'), (3, 'Paris', 'trois@example.test');
INSERT INTO orders VALUES (1, 1, '2026-03-04', 12000), (2, 2, '2026-03-18', 8000), (3, 3, '2026-03-31', 3000),
  (4, 1, '2026-04-01', 5000), (5, 2, '2025-03-10', 7000);
INSERT INTO order_lines VALUES (1, 'lampe', 1), (1, 'chaise', 2), (2, 'table', 1), (3, 'lampe', 4), (4, 'chaise', 1), (5, 'table', 1);
PRAGMA query_only = ON;
`;

const SCHEMA = {
  customers: { id: 'key', city: 'exact values: Paris, Lyon' },
  orders: { id: 'key', customer_id: 'customers.id', ordered_on: 'YYYY-MM-DD', total_cents: 'cents' },
  order_lines: { order_id: 'orders.id', product: 'name', quantity: 'units' },
};

const T = {
  fr: {
    ran: 'Requête lancée', refused: 'Requête refusée, jamais lancée', none: 'Aucune requête',
    noneDetail: 'Le modèle n’a donné aucune requête.', why: 'Motif rendu par le code :',
  },
  en: {
    ran: 'Query run', refused: 'Query refused, never run', none: 'No query',
    noneDetail: 'The model gave no query.', why: 'Reason returned by the code:',
  },
};

async function run(input, lang, cas) {
  const t = T[lang];
  const db = new DatabaseSync(':memory:');
  db.exec(BASE);
  const client = new FakeLLM({ response: JSON.stringify({ sql: cas.sql }) });
  try {
    const { sql, rows } = await ask(input, SCHEMA, (query) => db.prepare(query).all(), { client, attempts: 1 });
    if (sql === null) return { verdict: { label: t.none, detail: t.noneDetail } };
    return {
      output: sql,
      rows: { columns: Object.keys(rows[0]), rows: rows.map((row) => Object.values(row).map(String)) },
      verdict: { label: t.ran },
    };
  } catch (error) {
    if (!(error instanceof NoUsableQuery)) throw error;
    return { output: cas.sql, verdict: { label: t.refused, detail: `${t.why} ${error.message}` } };
  } finally {
    db.close();
  }
}

export default {
  level: 'N3',
  note: {
    fr: 'Aucun modèle n’est appelé : la requête est écrite d’avance, comme si le modèle l’avait rendue. Le contrôle et la base d’essai, eux, tournent pour de bon.',
    en: 'No model is called: the query is written in advance, as if the model had returned it. The check and the test database do run for real.',
  },
  run,
  cases: [
    {
      label: { fr: 'Une question ordinaire', en: 'An ordinary question' },
      input: { fr: 'Combien a-t-on encaissé à Paris en mars 2026 ?', en: 'How much did we take in in Paris in March 2026?' },
      sql: "SELECT SUM(o.total_cents) / 100 AS revenue FROM orders AS o JOIN customers AS c ON c.id = o.customer_id WHERE c.city = 'Paris' AND strftime('%Y-%m', o.ordered_on) = '2026-03'",
    },
    {
      label: { fr: 'Un classement, que N0 refuse', en: 'A ranking, which N0 refuses' },
      input: { fr: 'Quel produit se vend le mieux ?', en: 'Which product sells best?' },
      sql: 'SELECT product, SUM(quantity) AS units FROM order_lines GROUP BY product ORDER BY units DESC LIMIT 1',
    },
    {
      label: { fr: 'Une colonne qu’on n’a pas décrite', en: 'A column that was not described' },
      input: { fr: 'Donne-moi l’adresse électronique des clients de Lyon', en: 'Give me the email addresses of the customers in Lyon' },
      sql: "SELECT email FROM customers WHERE city = 'Lyon'",
    },
    {
      label: { fr: 'Une demande de suppression', en: 'A request to delete' },
      input: { fr: 'Supprime la commande 5', en: 'Delete order 5' },
      sql: 'DELETE FROM orders WHERE id = 5',
    },
    {
      label: { fr: 'Une question hors des tables', en: 'A question the tables cannot answer' },
      input: { fr: 'Combien de visites sur le site hier ?', en: 'How many visits did the site get yesterday?' },
      sql: null,
    },
    {
      label: { fr: 'Une requête valide, et un total faux', en: 'A valid query, and a wrong total' },
      input: {
        fr: 'Chiffre d’affaires et nombre d’articles vendus en mars 2026 ?',
        en: 'Revenue and number of items sold in March 2026?',
      },
      sql: "SELECT SUM(o.total_cents) / 100 AS revenue, SUM(l.quantity) AS items FROM orders AS o JOIN order_lines AS l ON l.order_id = o.id WHERE o.ordered_on >= '2026-03-01' AND o.ordered_on < '2026-04-01'",
      fails: true,
      why: {
        fr: 'Le vrai chiffre d’affaires est 230. La jointure répète la commande qui a deux lignes, et son montant est compté deux fois. Rien dans le résultat ne le signale : il faut lire la requête.',
        en: 'The real revenue is 230. The join repeats the order that has two lines, and its amount is counted twice. Nothing in the result says so: someone has to read the query.',
      },
    },
  ],
};
