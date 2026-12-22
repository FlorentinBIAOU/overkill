/**
 * The rules of N0, plus a self-hosted Presidio analyzer that reads the values looking for names.
 *
 * Every column whose header does not already announce a name is sent to the analyzer: its
 * distinct values that hold a letter, the first 200 of them, each as written and with capitals on
 * every word, because the model misses many names written all in capitals or all in lower case.
 * The report says so when some were left out (`skipped`), and when the service gave no usable
 * answer, in which case the findings of the rules are all you have for that column.
 *
 * The model is a statistical guess: it takes some products, cities or companies for people and
 * misses some names, in particular alone in a cell and out of any sentence. A name it reports
 * is a column to open, and a column without one is not cleared. Addresses, birth dates, identity
 * documents and health remarks are still only seen through the header.
 *
 * The values go over HTTP to the analyzer you run. Out of the box it loads one English model,
 * en_core_web_lg: another language needs its own model in the service configuration. The results
 * on this page were recorded with en_core_web_md and fr_core_news_md; another model may find other names.
 */

import { scanTable } from './n0.js';

const URL = 'http://localhost:5002/analyze';
const MAX_VALUES = 200;

/** One list of {entity_type, ...} per text, as POST /analyze returns it for a list. */
export async function presidioAnalyze(texts, language) {
  const response = await fetch(URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: texts, language, entities: ['PERSON'] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function valuesOf(rows, index) {
  const cells = rows.map((row) => String(row[index] ?? '').normalize('NFC').trim());
  return cells.filter((cell) => /\p{L}/u.test(cell));
}

const capitals = (text) => text.replace(/\p{L}+/gu, (word) => word[0].toUpperCase() + word.slice(1).toLowerCase());

/** The report of scanTable, with names found by the model and `skipped` on each column. */
export async function scanTableWithNames(headers, rows, analyze = presidioAnalyze, language = 'en') {
  const report = scanTable(headers, rows);
  for (const [index, column] of report.entries()) {
    column.skipped = null;
    const values = valuesOf(rows, index);
    if (!column.header_only.includes('name') || !values.length) continue;
    const sample = [...new Set(values)].slice(0, MAX_VALUES);
    const texts = [...new Set([...sample, ...sample.map(capitals)])];
    let named;
    try {
      const answers = await analyze(texts, language);
      if (answers.length !== texts.length) throw new Error('one answer per text expected');
      named = new Set(texts.filter((_, i) => answers[i].some((f) => f.entity_type === 'PERSON')));
    } catch {
      column.skipped = 'the name service gave no usable answer';
      continue;
    }
    column.header_only = column.header_only.filter((kind) => kind !== 'name');
    const count = values.filter((value) => named.has(value) || named.has(capitals(value))).length;
    if (count) column.findings.push({ kind: 'name', source: 'model', cells: count });
    if (new Set(values).size > MAX_VALUES) column.skipped = 'only the first 200 distinct values were read';
  }
  return report;
}
