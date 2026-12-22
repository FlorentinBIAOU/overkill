"""
Turn a question into a database query, with a catalogue of known phrases.

Level N0, no dependency. You list the phrases your colleagues use: measures,
groupings, filter values, periods, and words that change nothing. The code reads
the question against that list, longest phrase first, and writes the SQL
itself. The question never becomes SQL: values go in as parameters.

The rule that keeps it honest: every word must be in the catalogue. "Orders
outside Paris" is refused because "outside" is unknown, instead of being answered
as "orders in Paris". The refusal lists the words, so you know what to add next.

Call `prepare` once with the catalogue, and again when its values change; then call
`translate` for each question. On a long list of values, `prepare` is the slow part.

The caller's part:
- point `source` at a view with one row per thing measured, or sums will count
  the same row several times;
- never put a word in `ignore` that changes the answer: "not", "except",
  "average", "since", "month", "city";
- build filters from the values in your database, and periods from a calendar:
  "march 2026" is a first day, and the first day after it. A phrase with two
  meanings is refused, so one dirty value does not block the others;
- show `reading` next to the result. No period named means every date;
- run the query with a read-only account.

Not handled: rankings ("the best customer"), comparisons, "since", several
values for one filter. They are refused as long as their words stay out of the
catalogue.
"""

import unicodedata

MAX_LENGTH = 300  # characters in a question
SEPARATORS = "?!.,:;'’‘()\"«»“”„…-–—\N{NON-BREAKING HYPHEN}\N{ZERO WIDTH NO-BREAK SPACE}"
KINDS = ("measures", "groups", "filters", "periods", "ignore")


def words(text):
    """Lower case, no accents, no punctuation. Signs such as < or % stay."""
    split = "".join(" " if c in SEPARATORS else c for c in text.lower())
    plain = unicodedata.normalize("NFKD", split)
    return "".join(c for c in plain if unicodedata.category(c) != "Mn").split()


def prepare(catalogue):
    """Index every phrase of the catalogue, as words, with its kind and its meaning."""
    index = {}
    for kind in KINDS:
        entries = catalogue.get(kind, {})
        for phrase in entries:
            key = " ".join(words(phrase))
            entry = (kind, None if kind == "ignore" else entries[phrase])
            if index.get(key, entry) != entry:
                entry = ("ambiguous", None)
            if key:
                index[key] = entry
    longest = max((len(key.split()) for key in index), default=0)
    return {"index": index, "longest": longest, "source": catalogue["source"], "date": catalogue["date"]}


def refuse(reason, listed=()):
    return {"sql": None, "reason": reason, "words": list(listed)}


def translate(question, prepared):
    """Return the SQL, its parameters and its reading, or a refusal. `prepared` comes from `prepare`."""
    if len(question) > MAX_LENGTH:
        return refuse("question too long")
    index, longest, asked = prepared["index"], prepared["longest"], words(question)
    found = {kind: {} for kind in (*KINDS, "ambiguous")}  # meaning -> phrase
    unknown, position = [], 0
    while position < len(asked):
        size = min(longest, len(asked) - position)
        while size > 0 and " ".join(asked[position : position + size]) not in index:
            size -= 1
        if size > 0:
            phrase = " ".join(asked[position : position + size])
            kind, meaning = index[phrase]
            found[kind].setdefault(meaning or phrase, phrase)
        else:
            unknown.append(asked[position])
        position += size or 1

    measures, groups, filters, periods = (found[kind] for kind in KINDS[:4])
    if unknown:
        return refuse("words outside the catalogue", unknown)
    if found["ambiguous"]:
        return refuse("phrases with two meanings", found["ambiguous"])
    if len(measures) != 1:
        return refuse("several measures named" if measures else "no measure named", measures.values())
    if len(periods) > 1:
        return refuse("several periods named", periods.values())
    if len({column for column, _ in filters}) < len(filters):
        return refuse("two values for the same filter", filters.values())

    tests = [f"{column} = ?" for column, _ in filters]
    params = [value for _, value in filters]
    for start, end in periods:
        tests.append(f"{prepared['date']} >= ? AND {prepared['date']} < ?")
        params += [start, end]
    numbers = ", ".join(str(n + 1) for n in range(len(groups)))
    sql = f"SELECT {', '.join([*groups, *measures])} FROM {prepared['source']}"
    sql += f" WHERE {' AND '.join(tests)}" if tests else ""
    sql += f" GROUP BY {numbers} ORDER BY {numbers}" if numbers else ""
    reading = {kind: list(found[kind].values()) for kind in KINDS[:4]}
    return {"sql": sql, "params": params, "reading": reading}
