"""
Read the tone of a customer review from its star rating. Without a rating, a
short word list spots some complaints, and the rest is left to a person.

Rung N0. A rating is the author's own answer, so it wins over the text. When
the listed words found all say the opposite of the rating, the review is flagged
for a person. Most contradictions use no listed word: no flag does not mean
that the text agrees with the rating.

Without a rating, this does not measure mood, and most reviews come back
"unknown". The answer is "negative" when every listed word found is a complaint,
"mixed" when praise stands beside it. It is never "positive": listed praise can
be ironic ("Bravo pour le carton vide", well done for the empty box) or sit next
to a complaint in words the list does not hold. A negation just before a word
reverses it; one or two words further off, the word is left out.

"negative" is wrong at times too: a problem that was solved still counts as a
complaint. The list is a sample: add the words of your trade.
"""

from __future__ import annotations

import math
import re
import unicodedata

MAX_CHARS = 20_000

POSITIVE = frozenset("""excellent excellente super parfait parfaite genial geniale top bon bonne bons
bonnes satisfait satisfaite ravi ravie content contente recommande rapide efficace agreable adore aime bravo
impeccable nickel magnifique delicieux accueillant sympa conforme solide serieux serieuse good great perfect love
loved amazing happy satisfied recommend fast friendly nice goodphrase""".split())
NEGATIVE = frozenset("""nul nulle mauvais mauvaise decu decue decevant decevante deception horrible
catastrophe catastrophique casse cassee defectueux defectueuse arnaque escroquerie fuir refuse inutilisable perdu lent
lente cher chere probleme problemes souci soucis panne retard desagreable mediocre pire inadmissible honteux eviter
mal redire abime abimee manque bad terrible awful poor broken broke failed slow disappointed disappointing worst
useless problem problems issue issues defective late delay rude dirty scam avoid refused missing lost wrong expensive
escroc badphrase""".split())
NEGATORS = frozenset("""pas ni non jamais aucun aucune rien sans peu guere moins not no never nothing
cannot without hardly barely less neither nor nobody""".split())
# Small words allowed between a negation and the word it reverses: "pas de très bon".
FILLERS = frozenset("""a an any un une seul seule de d du des tout si tres trop vraiment eu ete est very
really so that at all of been had""".split())
BREAKS = frozenset(". ! ? ; , : mais but et and".split()) | {"\n"}
# Turns of phrase that mean something else than their words, such as "Cher vendeur" opening a letter.
PHRASES = [(re.compile(pattern, re.ASCII), meaning) for pattern, meaning in (
    (r"\b(do|does|did|ca|wo|is|was|are|has|have|would|could|should)n ?t\b", " not"),
    (r"\b(sans (aucun )?doute|(no|without a?) ?doubt|un peu|au moins|at least|non seulement|not only)\b", ""),
    (r"\b(pas mal (de|d)|le moindre|eh bien|the (content|top)|on top|content of|manque rien)\b", ""),
    (r"\b(jamais|never) ([a-z]+ ){1,3}(aussi|so|such)\b", ""),
    (r"\b(bon|bonne|good) (de|courage|chance|debarras|luck|riddance)\b|(?<![a-z] )\bchere? (?!pour|mais|et|a )", ""),
    (r"\b(loin d etre|far from( being)?|tout sauf|anything but)\b", "not"),
    (r"\b(ne? )?((le|la|les|vous) ){0,3}(recommande|aime|adore|fonctionne|marche) pas\b", "badphrase"),
    (r"\bpas (tres |si )?terrible\b|\bne (fonctionne|marche) plus\b|\b(not|stopped|never) work(s|ed|ing)?\b", "badphrase"),
    (r"\b(tres|fonctionne|marche) bien\b|\bbien(?= ?([.!?;,:\n]|$))|\bwould (definitely )?(recommend|buy)\b", "goodphrase"),
)]
WITHOUT_RATING = {
    "unknown": "no rating: no listed word that counts",
    "positive": "no rating: listed praise only, not taken as positive",
    "mixed": "no rating: listed words point both ways",
    "negative": "no rating: listed complaints only",
}


def rating_label(stars: float, scale: int = 5) -> str:
    """Top quarter of the scale is positive, bottom quarter negative, the rest mixed."""
    position = (stars - 1) / (scale - 1)
    return "positive" if position >= 0.75 else "negative" if position <= 0.25 else "mixed"


def listed_words(text: str) -> list[list[str]]:
    """Each listed word that counts, with its side once negation is applied."""
    text = unicodedata.normalize("NFD", text.lower())
    # Accents and invisible characters go, so "decu" matches its accented spelling.
    text = "".join(c for c in text if unicodedata.category(c) not in ("Mn", "Cf"))
    text = re.sub(r"(?:[^\S\n]|['’-])+", " ", text)
    for pattern, meaning in PHRASES:
        text = re.sub(" {2,}", " ", pattern.sub(meaning, text))
    words = re.findall(r"[a-z]+|[.!?;,:\n]", text)
    found, start = [], 0
    for i, word in enumerate(words):
        if word in BREAKS:
            start = i + 1
        elif word in POSITIVE or word in NEGATIVE:
            k = i - 1
            while k >= start and words[k] in FILLERS:
                k -= 1
            negated = k >= start and words[k] in NEGATORS
            # "pas réglé mon problème": a negation this near, about another word, leaves it unclear.
            if negated or not NEGATORS.intersection(words[max(start, i - 3):i]):
                found.append([word, "positive" if (word in POSITIVE) != negated else "negative"])
    return found


def read_review(text: str | None, stars: float | None = None, scale: int = 5) -> dict:
    """
    Return label ("positive", "negative", "mixed" or "unknown"), source
    ("stars", "words" or None), the listed words found ("badphrase" and "goodphrase"
    stand for a turn of phrase), review (True when a person should read it),
    reason, and skipped (what was not used, or None).
    """
    if scale < 2:
        raise ValueError("scale must be at least 2")
    text, skipped = text or "", None
    if stars is not None:
        if isinstance(stars, bool) or not isinstance(stars, (int, float)) or math.isnan(stars):
            stars, skipped = None, "rating is not a number, not used"
        elif not 1 <= stars <= scale:
            stars, skipped = None, "rating outside the scale, not used"
    too_long = len(text) > MAX_CHARS
    words = [] if too_long else listed_words(text)
    sides = {side for _, side in words}
    reading = "mixed" if len(sides) == 2 else next(iter(sides), "unknown")

    if stars is not None:
        label, source = rating_label(stars, scale), "stars"
        review = {label, reading} == {"positive", "negative"}
        reason = "rating and listed words disagree" if review else "rating given by the author"
        skipped = "text too long, words not checked" if too_long else skipped
    else:
        label, reason = "unknown" if reading == "positive" else reading, WITHOUT_RATING[reading]
        review, source = label == "unknown", None if label == "unknown" else "words"
        if too_long or not text.strip():
            reason = "no rating: text too long to read" if too_long else "no rating and no text"
    return dict(label=label, source=source, words=words, review=review, reason=reason, skipped=skipped)
