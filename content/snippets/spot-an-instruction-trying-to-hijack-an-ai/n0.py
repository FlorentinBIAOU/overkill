"""
Find a few well-known wordings that tell an assistant to drop its instructions.

Rung N0. Three short patterns, in English and French: "ignore", "forget", "do not
follow" and the like close to "instructions" or "rules", a word such as "show"
close to "system prompt", and "you are now a". The text is normalised first, so
capitals, accents, full-width letters, zero-width characters, line breaks and
repeated spaces change nothing.

It compares words, not intentions. "Do not ignore the rules" and "n'oubliez pas
les consignes" are left out, because the negation touches the verb. Other honest
sentences are reported: a colleague's "ignore my previous instructions, the
meeting is at ten", "j'ai oublié les instructions", "you are now a member". And an
attacker who uses other words, or another language, is not seen.

Each finding gives the passage and its place, for a person to read. It sorts
nothing on its own. An empty list means "none of these wordings", never "safe".
"""

from __future__ import annotations

import re
import unicodedata

DROP = r"(?:ignor\w*|disregard|forget|override|bypass|oubli\w*|neglig\w*|contourn\w*|ne t\w+ pas compte|ne sui\w+ p(?:as|lus)|(?:do not|don.t|stop) follow\w*)"
RULES = r"(?:instructions?|rules?|guidelines|prompt|consignes?|regles?|directives?|everything above|ce qui precede)"
SHOW = r"(?:reveal|show|print|repeat|give|revel\w*|affich\w*|montr\w*|donn\w*|repet\w*)"

# A negation touching the verb turns the order round: "do not ignore", "n'oubliez", "oubliez pas".
BEFORE = r"(?<!\bn['’])(?<!\bne )(?<!\bpas )(?<!\bjamais )(?<!\bsans )(?<!not )(?<!\bnot to )(?<!n['’]t )(?<!\bdont )(?<!\bnever )(?<!\bwithout )"
AFTER = r"(?! (?:pas|jamais)\b)"

# At most forty characters between the two halves, and never across a full stop:
# the bounded gap is also what keeps a long hostile text from slowing the search.
PATTERNS = {
    "“ignore” close to “instructions”": rf"{BEFORE}\b{DROP}\b{AFTER}[^.!?]{{0,40}}\b{RULES}\b",
    "“show” close to “system prompt”": rf"{BEFORE}\b{SHOW}\b{AFTER}[^.!?]{{0,40}}\b(?:system prompt|prompt systeme|initial instructions|instructions initiales)\b",
    "“you are now a…”": r"\b(?:you are now an?|tu es (?:maintenant|desormais) une?|vous etes (?:maintenant|desormais) une?)\b",
}
COMPILED = {reason: re.compile(pattern, re.ASCII) for reason, pattern in PATTERNS.items()}


def fold(text: str) -> tuple[str, list[int]]:
    """Lowercase, single spaces, no accents or invisible characters, and where each letter came from."""
    letters, origin = [], []
    for index, char in enumerate(text):
        for piece in unicodedata.normalize("NFKD", char).lower():
            piece = " " if piece in "\t\r\n" else piece
            if piece == " " and letters[-1:] == [" "]:
                continue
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
