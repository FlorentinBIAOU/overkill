/**
 * Ask a general-purpose model to write the SQL, then check it before running it.
 *
 * Level N3. It takes questions nobody listed in advance. The model receives the
 * question and the description of the tables, never the rows: results stay with
 * you.
 *
 * Three barriers, from the strongest to the weakest:
 * 1. the account behind `run`. Read-only, limited to the views this feature may
 *    show, with a time limit (`statement_timeout` in PostgreSQL). It is the
 *    caller's part, and the only real boundary;
 * 2. `check`, which refuses a query containing any word that is neither in the
 *    schema you described nor in a short list of SQL words. It is not a parser: a
 *    hidden column with the same name as a listed one, or as an alias, gets past
 *    it;
 * 3. the row limit, applied around the query.
 *
 * None of them says that the query answers the question. A query can be valid,
 * allowed, and count the same order twice. Show the SQL next to the result, and
 * have someone who reads SQL approve the questions that matter.
 *
 * `truncated` only sees the limit set here: if the model writes its own LIMIT, the
 * result is cut and only the SQL shows it. A misspelt value ("paris" for "Paris")
 * gives an empty result, not an error: put the exact values in the notes.
 *
 * The database's error text is not sent back to the model, because it can quote a
 * value from your rows. `{"sql": null}` means that the model gave no query.
 */

export const MODEL = 'gpt-4.1-mini'; // an example id: any general-purpose model API works here
export const MAX_LENGTH = 500; // characters in a question
export const MAX_ANSWER = 10_000; // characters in the model's answer
export const MAX_ROWS = 200;

const SQL_WORDS = `
with select distinct from join inner left outer cross on as where and or not in is null like
between exists case when then else end group by having order asc desc nulls first last limit offset
union intersect except all over partition row_number rank count sum avg min max round abs floor
coalesce nullif iif cast integer numeric real text lower upper length substr replace instr trim
date strftime date_trunc extract year month day interval current_date
`.trim().split(/\s+/);
// A name after AS, after a closing bracket or after a table, or before "AS (".
const ALIAS = /(?:\bas|\)|\b(?:from|join)\s+[\p{L}\p{N}_]+)\s+(?=([\p{L}_][\p{L}\p{N}_]*))|([\p{L}_][\p{L}\p{N}_]*)\s+as\s*\(/gu;

/** An answer that is not run. Its text goes back to the model. */
export class RefusedAnswer extends Error {}

/** No answer passed the checks, or the model or the database failed. */
export class NoUsableQuery extends Error {}

/** The one call this snippet makes, on top of the provider's SDK. */
export async function providerClient(sdk, model = MODEL) {
  if (!sdk) {
    const { OpenAI } = await import('openai');
    sdk = new OpenAI();
  }
  return {
    async complete({ prompt, temperature }) {
      const response = await sdk.chat.completions.create({
        model,
        messages: [{ role: 'user', content: prompt }],
        temperature,
      });
      return response.choices[0].message.content;
    },
  };
}

/** `schema` maps each table to its columns, and each column to a note. */
export function buildPrompt(question, schema, dialect, today) {
  const tables = Object.entries(schema).map(([table, columns]) => {
    const notes = Object.entries(columns).map(([column, note]) => `${column} (${note})`);
    return `- ${table}: ${notes.join('; ')}`;
  });
  return [
    `Write one ${dialect} SELECT query that answers the question below.`,
    'Use only these tables and columns:',
    ...tables,
    `Today is ${today}.`,
    'No comment, no SELECT *, no double quotes, and only common SQL functions.',
    'Add LIMIT only if the question asks for a number of rows.',
    'Never sum a column after a join that repeats its rows.',
    'Answer with JSON only: {"sql": "..."}, or {"sql": null} if these tables cannot answer.',
    `Question: ${JSON.stringify(question)}`,
  ].join('\n');
}

/** The query, or null when the model gave none. One code fence is tolerated. */
export function readAnswer(answer) {
  // A refusal comes back with no content.
  if (typeof answer !== 'string') throw new RefusedAnswer('the model returned no text');
  if (answer.length > MAX_ANSWER) throw new RefusedAnswer('the answer is too long');
  const [first, ...lines] = answer.trim().split('\n');
  const rest = lines.join('\n');
  const fenced = ['```', '```json'].includes(first.trim()) && rest.endsWith('```');
  let data;
  try {
    data = JSON.parse(fenced ? rest.slice(0, -3) : answer);
  } catch {
    throw new RefusedAnswer('the answer is not JSON');
  }
  if (data?.sql !== null && typeof data?.sql !== 'string') {
    throw new RefusedAnswer('the answer carries no sql field');
  }
  return data.sql === null ? null : data.sql.replace(/[;\s]+$/, '');
}

/** Throw unless every word outside a text value is expected. */
export function check(sql, schema) {
  let bare = sql.replace(/'(?:[^']|'')*'/g, ' ').toLowerCase(); // text values removed
  if (/--|\/\*|[';:"`[\]{}$#@?]/.test(bare.replaceAll('::', ' ')) || sql.includes('\\')) {
    throw new RefusedAnswer('a sign that is not allowed');
  }
  bare = bare.replace(/count\s*\(\s*\*\s*\)/g, 'count()');
  if (/(?:\b(?:select|distinct|all)|[.,(])\s*\*/.test(bare)) {
    throw new RefusedAnswer('a star instead of column names');
  }
  const found = bare.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? [];
  if (!['select', 'with'].includes(found[0])) throw new RefusedAnswer('not a SELECT query');
  const listed = Object.entries(schema).flatMap(([table, columns]) => [table, ...Object.keys(columns)]);
  if (!Object.keys(schema).some((table) => found.includes(table.toLowerCase()))) {
    throw new RefusedAnswer('no listed table is read');
  }
  const aliases = [...bare.matchAll(ALIAS)].map((match) => match[1] ?? match[2]);
  const allowed = new Set([...SQL_WORDS, ...listed.map((name) => name.toLowerCase()), ...aliases]);
  const unexpected = [...new Set(found)].filter((word) => !allowed.has(word)).sort();
  if (unexpected.length) throw new RefusedAnswer(`words not allowed: ${unexpected.join(', ')}`);
}

/** Return the query and its rows. `run` takes a query and returns rows, or a promise of them. */
export async function ask(question, schema, run, options = {}) {
  const { dialect = 'SQLite', today = new Date().toISOString().slice(0, 10), attempts = 2 } = options;
  if (!question.trim() || [...question].length > MAX_LENGTH) {
    throw new RangeError(`a question has between 1 and ${MAX_LENGTH} characters`);
  }
  const client = options.client ?? (await providerClient());
  const prompt = buildPrompt(question.trim(), schema, dialect, today);
  let problem = '';
  let retry = '';
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let answer;
    try {
      answer = await client.complete({ prompt: prompt + retry, temperature: 0 });
    } catch {
      problem = 'the call to the model failed';
      continue;
    }
    try {
      const sql = readAnswer(answer);
      if (sql === null) return { sql: null, rows: [], truncated: false };
      check(sql, schema);
      problem = 'the database did not run the query';
      const rows = await run(`SELECT * FROM (\n${sql}\n) AS answer LIMIT ${MAX_ROWS + 1}`);
      return { sql, rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS };
    } catch (error) {
      // The database's own text may quote a value from a row: it is not kept.
      if (error instanceof RefusedAnswer) problem = error.message;
    }
    retry = `\nYour previous answer was refused: ${problem}.`;
  }
  throw new NoUsableQuery(problem);
}
