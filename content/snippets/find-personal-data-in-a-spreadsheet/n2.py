"""The rules of N0, plus a self-hosted Presidio analyzer that reads the values looking for names.

Every column whose header does not already announce a name is sent to the analyzer: its
distinct values that hold a letter, the first 200 of them, each as written and with capitals on
every word, because the model misses many names written all in capitals or all in lower case.
The report says so when some were left out ("skipped"), and when the service gave no usable
answer, in which case the findings of the rules are all you have for that column.

The model is a statistical guess: it takes some products, cities or companies for people and
misses some names, in particular alone in a cell and out of any sentence. A name it reports
is a column to open, and a column without one is not cleared. Addresses, birth dates, identity
documents and health remarks are still only seen through the header.

The values go over HTTP to the analyzer you run. Out of the box it loads one English model,
en_core_web_lg: another language needs its own model in the service configuration. The results
on this page were recorded with en_core_web_md and fr_core_news_md; another model may find other names.
"""

import json
import re
import unicodedata
import urllib.request

from n0 import scan_table

URL = "http://localhost:5002/analyze"
MAX_VALUES = 200


def presidio_analyze(texts, language):
    """One list of {"entity_type", ...} per text, as POST /analyze returns it for a list."""
    body = json.dumps({"text": texts, "language": language, "entities": ["PERSON"]}).encode()
    request = urllib.request.Request(URL, data=body, headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return json.load(response)


def _values(rows, index):
    cells = (row[index] for row in rows if index < len(row))
    cells = [unicodedata.normalize("NFC", str(cell)).strip() for cell in cells if cell is not None]
    return [cell for cell in cells if re.search(r"[^\W\d_]", cell)]


def _capitals(text):
    return re.sub(r"[^\W\d_]+", lambda word: word[0].capitalize(), text)


def scan_table_with_names(headers, rows, analyze=presidio_analyze, language="en"):
    """The report of scan_table, with names found by the model and "skipped" on each column."""
    report = scan_table(headers, rows)
    for index, column in enumerate(report):
        column["skipped"] = None
        values = _values(rows, index)
        if "name" not in column["header_only"] or not values:
            continue
        sample = list(dict.fromkeys(values))[:MAX_VALUES]
        texts = list(dict.fromkeys(sample + [_capitals(value) for value in sample]))
        try:
            answers = analyze(texts, language)
            if len(answers) != len(texts):
                raise ValueError("one answer per text expected")
            named = {text for text, found in zip(texts, answers) if any(f["entity_type"] == "PERSON" for f in found)}
        except (OSError, ValueError, KeyError, TypeError):
            column["skipped"] = "the name service gave no usable answer"
            continue
        column["header_only"].remove("name")
        count = sum(value in named or _capitals(value) in named for value in values)
        if count:
            column["findings"].append({"kind": "name", "source": "model", "cells": count})
        if len(set(values)) > MAX_VALUES:
            column["skipped"] = "only the first 200 distinct values were read"
    return report
