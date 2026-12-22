"""
Ask a general-purpose model to write the SQL, then check it before running it.

Level N3. It takes questions nobody listed in advance. The model receives the
question and the description of the tables, never the rows: results stay with
you.

The account behind `run` is the only real boundary, and it is your part:
read-only, limited to the views this feature may show, with a time limit
(`statement_timeout` in PostgreSQL). The code sets none of that.

What the code adds:
- `check` refuses a query containing any word that is neither in the schema you
  described nor in a short list of SQL words. It is not a parser: a hidden
  column with the same name as a listed one, or as an alias, gets past it;
- the number of rows is limited, around the query.

Neither says that the query answers the question. A query can be valid, allowed,
and count the same order twice. Show the SQL next to the result, and have
someone who reads SQL approve the questions that matter.

`truncated` only sees the limit set here: if the model writes its own LIMIT, the
result is cut and only the SQL shows it. A misspelt value ("paris" for "Paris")
gives an empty result, not an error: put the exact values in the notes.

One question makes one call, with no retry. A failure of the model or of the
database reaches you as it is. Do not send the database's message back to the
model: it can quote a value from your rows.
"""

import json
import re
from datetime import date

MODEL = "gpt-4.1-mini"  # an example id: any general-purpose model API works here
MAX_LENGTH = 500  # characters in a question
MAX_ANSWER = 10_000  # characters in the model's answer
MAX_ROWS = 200

SQL_WORDS = set("""
with select distinct from join inner left outer cross on as where and or not in is null like
between exists case when then else end group by having order asc desc nulls first last limit offset
union intersect except all over partition row_number rank count sum avg min max round abs floor
coalesce nullif iif cast integer numeric real text lower upper length substr replace instr trim
date strftime date_trunc extract year month day interval current_date
""".split())
# A name after AS, after a closing bracket or after a table, or before "AS (".
ALIAS = r"(?:\bas|\)|\b(?:from|join)\s+\w+)\s+(?=([^\W\d]\w*))|([^\W\d]\w*)\s+as\s*\("


class RefusedAnswer(Exception):
    """The model's answer was not run."""


class ProviderClient:
    """The one call this snippet makes, on top of the provider's SDK."""

    def __init__(self, sdk=None, model=MODEL):
        if sdk is None:  # pragma: no cover - needs a key and a network
            from openai import OpenAI

            sdk = OpenAI()
        self.sdk, self.model = sdk, model

    def complete(self, *, prompt, temperature):
        response = self.sdk.chat.completions.create(
            model=self.model,
            messages=[{"role": "user", "content": prompt}],
            temperature=temperature,
        )
        return response.choices[0].message.content


def build_prompt(question, schema, dialect, today):
    """`schema` maps each table to its columns, and each column to a note."""
    return "\n".join([
        f"Write one {dialect} SELECT query that answers the question, using only these tables:",
        json.dumps(schema, ensure_ascii=False),
        f"Today is {today}.",
        "No comment, no SELECT *, no double quotes, and only common SQL functions.",
        "Add LIMIT only if the question asks for a number of rows.",
        "Never sum a column after a join that repeats its rows.",
        "Answer with the SQL only, or with the word NONE if these tables cannot answer.",
        f"Question: {json.dumps(question, ensure_ascii=False)}",
    ])


def check(sql, schema):
    """Raise unless every word outside a text value is expected."""
    bare = re.sub(r"'(?:[^']|'')*'", " ", sql).lower()  # text values removed
    if re.search(r"--|/\*|[';:\"`\[\]{}$#@?]", bare.replace("::", " ")) or "\\" in sql:
        raise RefusedAnswer("a sign that is not allowed")
    if re.search(r"(?:\b(?:select|distinct|all)|[.,])\s*\*", bare):
        raise RefusedAnswer("a star instead of column names")
    found = re.findall(r"[^\W\d]\w*", bare)
    if found[:1] not in (["select"], ["with"]):
        raise RefusedAnswer("not a SELECT query")
    if not set(found) & {table.lower() for table in schema}:
        raise RefusedAnswer("no listed table is read")
    listed = {name.lower() for table, columns in schema.items() for name in (table, *columns)}
    aliases = {name for pair in re.findall(ALIAS, bare) for name in pair}
    unexpected = sorted(set(found) - SQL_WORDS - listed - aliases)
    if unexpected:
        raise RefusedAnswer("words not allowed: " + ", ".join(unexpected))


def ask(question, schema, run, *, client=None, dialect="SQLite", today=None):
    """Return the query and its rows. `run` takes a query and returns a list of rows."""
    if not question.strip() or len(question) > MAX_LENGTH:
        raise ValueError(f"a question has between 1 and {MAX_LENGTH} characters")
    prompt = build_prompt(question.strip(), schema, dialect, today or date.today().isoformat())
    answer = (client or ProviderClient()).complete(prompt=prompt, temperature=0)
    if not isinstance(answer, str) or len(answer) > MAX_ANSWER:
        raise RefusedAnswer("no text, or too much of it")
    fenced = re.fullmatch(r"```(?:sql)?\n(.*)```", answer.strip(), re.DOTALL)
    sql = (fenced[1] if fenced else answer).strip().removesuffix(";")
    if sql == "NONE":
        return {"sql": None, "rows": [], "truncated": False}
    check(sql, schema)
    rows = run(f"SELECT * FROM (\n{sql}\n) AS answer LIMIT {MAX_ROWS + 1}")
    return {"sql": sql, "rows": rows[:MAX_ROWS], "truncated": len(rows) > MAX_ROWS}
