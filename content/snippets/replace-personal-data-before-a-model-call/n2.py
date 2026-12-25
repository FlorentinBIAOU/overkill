"""
Find the names nobody gave you with a small self-hosted model, then swap them
like the rest.

Rung N2. `swap_out` of rung N0 does the replacing and the return; this level
only adds names to what it knows. The model is a multilingual BERT trained to
label people, places and organisations in ten languages, French and English
among them. It runs in your process: no text leaves it, only the weights are
downloaded, once.

Four things the plain call gets wrong are handled here.

The pipeline cuts its input at 512 tokens without a word: the end of a long
email would go out unread. The text is therefore read in overlapping windows
of 500 characters. Each is read twice: the delay announced is that of a short
message, and it grows with the length of the text.

It returns pieces: "E" and "##vica" for a rare first name, or "Nor" for "Noris".
Tokens that follow each other are joined, then widened to the whole word of the
text. A piece found nowhere raises: a name was seen and cannot be hidden.

It reads capitals, not names: "karim benali" or "DUPONT" typed in one case go
unseen. Each window is therefore read twice, the second time with a capital on
every word, and only people are kept from that second reading.

It confuses the labels: a rare first name often comes back as an organisation
or a place. All three labels are replaced; the return trip makes that free for
your reader, and costs the model the name of a city.

It still misses names, common ones too: "mehdi" in lower case, or the surname in
"Zoé Blanc". What you know for certain goes in `known`, always. In Python,
Presidio packages the same idea; its default configuration holds recognisers and
models for English, and other languages are yours to set up.
"""

import re
import unicodedata

from n0 import put_back, swap_out  # noqa: F401  put_back is the same at this level

MODEL = "Davlan/bert-base-multilingual-cased-ner-hrl"
KINDS = {"PER": "PERSON", "LOC": "PLACE", "ORG": "ORG"}
WINDOW, STEP = 500, 400
MAX_CHARACTERS = 20_000  # fifty windows: above, split the text yourself and pass the vault along


class NameNotLocated(Exception):
    """The model labelled something that is not in the text: do not send the text."""


def load_model():
    from transformers import pipeline

    return pipeline("token-classification", model=MODEL)


def _pieces(tokens):
    """Join the tokens of one name: [["Oumar Traoré", "PER"], …]. A leading ## means mid-word."""
    pieces, last = [], None
    for token in tokens:
        (prefix, _, label), word = token["entity"].partition("-"), token["word"]
        if label not in KINDS:
            continue
        follows = last is not None and token["index"] == last + 1
        if follows and word.startswith("##"):
            pieces[-1][0] += word[2:]
        elif follows and prefix == "I" and pieces[-1][1] == label:
            pieces[-1][0] += " " + word
        else:
            pieces.append([word, label])
        last = token["index"]
    return pieces


def _capital(match):
    word = match[0].capitalize()
    return word if len(word) == len(match[0]) else match[0]


def find_names(text, model):
    """The names the model sees, as the text spells them: {"Léa": "PERSON"}."""
    text = unicodedata.normalize("NFC", text)
    names = {}
    for start in range(0, len(text), STEP):
        window = text[start : start + WINDOW]
        if not window.strip():
            continue
        capitals = re.sub(r"\w+", _capital, window)
        people = [(capitals, piece) for piece in _pieces(model(capitals)) if piece[1] == "PER"]
        for view, (piece, label) in [(window, piece) for piece in _pieces(model(window))] + people:
            phrase = r"\W{0,3}".join(re.findall(r"\w+", piece))
            before = r"\w+" if piece.startswith("##") else r"(?<!\w)"
            whole = list(re.finditer(rf"(?<!\w){phrase}(?!\w)", view)) or list(re.finditer(rf"{before}{phrase}\w*", view))
            if phrase and not whole:
                raise NameNotLocated(f"a {KINDS[label]} was labelled and cannot be found in the text")
            for match in whole if phrase else []:
                names.setdefault(window[match.start() : match.end()], KINDS[label])
    return names


def swap_out_with_model(text, known=None, vault=None, model=None):
    """`model` is injected so this can be tested without the weights. Returns (safe text, vault)."""
    if len(text) > MAX_CHARACTERS:
        raise ValueError(f"text longer than {MAX_CHARACTERS} characters")
    names = find_names(text, model or load_model())
    return swap_out(text, {**names, **(known or {})}, vault)
