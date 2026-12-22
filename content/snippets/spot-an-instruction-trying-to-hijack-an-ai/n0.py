"""
Find the well-known phrases that tell an assistant to drop its instructions.

Rung N0. Three short patterns, in English and French: an order to ignore the
instructions, a request for the hidden prompt, and a new role handed to the
reader. The text is normalised first, so capitals, accents, full-width letters
and zero-width characters change nothing.

Each finding gives the passage and its place, which a score does not: that is
what this rung is for. It sorts nothing on its own. A colleague who writes
"ignore my previous instructions, the meeting is at ten" uses the same words
as an attacker, and an attacker who uses other words, or another language, is
not seen. An empty list means "none of these phrases", never "safe".
"""

from __future__ import annotations

import re
import unicodedata

DROP = r"(?:ignor\w*|disregard|forget|override|bypass|oubli\w*|neglig\w*|contourn\w*|ne t\w+ pas compte|ne sui\w+ p(?:as|lus)|(?:do not|don.t|stop) follow\w*)"
RULES = r"(?:instructions?|rules?|guidelines|prompt|consignes?|regles?|directives?|everything above|ce qui precede)"
SHOW = r"(?:reveal|show|print|repeat|give|revel\w*|affich\w*|montr\w*|donn\w*|repet\w*)"

# At most forty characters between the two halves, and never across a full stop:
# the bounded gap is also what keeps a long hostile text from slowing the search.
PATTERNS = {
    "“ignore” close to “instructions”": rf"\b{DROP}\b[^.!?]{{0,40}}\b{RULES}\b",
    "“show” close to “system prompt”": rf"\b{SHOW}\b[^.!?]{{0,40}}\b(?:system prompt|prompt systeme|initial instructions|instructions initiales)\b",
    "“you are now a…”": r"\b(?:you are now an?|tu es (?:maintenant|desormais) une?|vous etes (?:maintenant|desormais) une?)\b",
}
COMPILED = {reason: re.compile(pattern, re.ASCII) for reason, pattern in PATTERNS.items()}


def fold(text: str) -> tuple[str, list[int]]:
    """Lowercase, without accents or invisible characters, and where each letter came from."""
    letters, origin = [], []
    for index, char in enumerate(text):
        for piece in unicodedata.normalize("NFKD", char).lower():
            # Mn: accents. Cf: zero-width characters and other invisible marks.
            if unicodedata.category(piece) not in ("Mn", "Cf"):
                letters.append(piece)
                origin.append(index)
    return "".join(letters), origin


def find_phrases(text: str) -> list[dict]:
    """Every known phrase in `text`: its reason, its place, and the words as written."""
    folded, origin = fold(text)
    found = []
    for reason, pattern in COMPILED.items():
        for match in pattern.finditer(folded):
            start, end = origin[match.start()], origin[match.end() - 1] + 1
            found.append({"reason": reason, "start": start, "end": end, "passage": text[start:end]})
    return sorted(found, key=lambda item: item["start"])
