/**
 * Ask a general-purpose model to write the SQL, then check it before running it.
 *
 * Level N3. It takes questions nobody listed in advance. The model receives the
 * question and the description of the tables, never the rows: results stay with
 * you.
 *
 * The account behind `run` is the only real boundary, and it is your part:
 * read-only, limited to the views this feature may show, with a time limit
 * (`statement_timeout` in PostgreSQL). The code sets none of that.
 *
 * What the code adds:
 * - `check` refuses a query containing any word that is neither in the schema you
 *   described nor in a short list of SQL words. It is not a parser: a hidden
 *   column with the same name as a listed one, or as an alias, gets past it;
 * - the number of rows is limited, around the query.
 *
 * Neither says that the query answers the question. A query can be valid, allowed,
 * and count the same order twice. Show the SQL next to the result, and have
 * someone who reads SQL approve the questions that matter.
 *
 * `truncated` only sees the limit set here: if the model writes its own LIMIT, the
 * result is cut and only the SQL shows it. A misspelt value ("paris" for "Paris")
 * gives an empty result, not an error: put the exact values in the notes.
 *
 * One question makes one call, with no retry. A failure of the model or of the
 * database reaches you as it is. Do not send the database's message back to the
 * model: it can quote a value from your rows.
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

/** The model's answer was not run. */
export class RefusedAnswer extends Error {}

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
  return [
    `Write one ${dialect} SELECT query that answers the question, using only these tables:`,
    JSON.stringify(schema),
    `Today is ${today}.`,
    'No comment, no SELECT *, no double quotes, and only common SQL functions.',
    'Add LIMIT only if the question asks for a number of rows.',
    'Never sum a column after a join that repeats its rows.',
    'Answer with the SQL only, or with the word NONE if these tables cannot answer.',
    `Question: ${JSON.stringify(question)}`,
  ].join('\n');
}

/** Throw unless every word outside a text value is expected. */
export function check(sql, schema) {
  const bare = sql.replace(/'(?:[^']|'')*'/g, ' ').toLowerCase(); // text values removed
  const signs = /--|\/\*|[';:"`[\]{}$#@?]/.test(bare.replaceAll('::', ' ')) || sql.includes('\\');
  if (signs) throw new RefusedAnswer('a sign that is not allowed');
  const star = /(?:\b(?:select|distinct|all)|[.,])\s*\*/.test(bare);
  if (star) throw new RefusedAnswer('a star instead of column names');
  const found = bare.match(/[\p{L}_][\p{L}\p{N}_]*/gu) ?? [];
  if (!['select', 'with'].includes(found[0])) throw new RefusedAnswer('not a SELECT query');
  const tables = Object.keys(schema).map((name) => name.toLowerCase());
  if (!tables.some((name) => found.includes(name))) throw new RefusedAnswer('no listed table is read');
  const columns = Object.values(schema).flatMap(Object.keys).map((name) => name.toLowerCase());
  const aliases = [...bare.matchAll(ALIAS)].map((match) => match[1] ?? match[2]);
  const allowed = new Set([...SQL_WORDS, ...tables, ...columns, ...aliases]);
  const unexpected = [...new Set(found)].filter((word) => !allowed.has(word)).sort();
  if (unexpected.length) throw new RefusedAnswer(`words not allowed: ${unexpected.join(', ')}`);
}

/** Return the query and its rows. `run` takes a query and returns rows, or a promise of them. */
export async function ask(question, schema, run, options = {}) {
  const { dialect = 'SQLite', today = new Date().toISOString().slice(0, 10) } = options;
  if (!question.trim() || [...question].length > MAX_LENGTH) {
    throw new RangeError(`a question has between 1 and ${MAX_LENGTH} characters`);
  }
  const client = options.client ?? (await providerClient());
  const prompt = buildPrompt(question.trim(), schema, dialect, today);
  const answer = await client.complete({ prompt, temperature: 0 });
  if (typeof answer !== 'string' || answer.length > MAX_ANSWER) {
    throw new RefusedAnswer('no text, or too much of it');
  }
  const fenced = /^```(?:sql)?\n([\s\S]*)```$/.exec(answer.trim());
  const sql = (fenced ? fenced[1] : answer).trim().replace(/;$/, '');
  if (sql === 'NONE') return { sql: null, rows: [], truncated: false };
  check(sql, schema);
  const rows = await run(`SELECT * FROM (\n${sql}\n) AS answer LIMIT ${MAX_ROWS + 1}`);
  return { sql, rows: rows.slice(0, MAX_ROWS), truncated: rows.length > MAX_ROWS };
}
