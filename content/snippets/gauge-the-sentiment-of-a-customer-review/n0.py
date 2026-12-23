"""
Read the tone of a customer review: the star rating first, a short word list
when there is no rating.

Rung N0. A rating is the author's own answer, so it wins over the text. When
the text says the opposite of the rating, the review is flagged for a person.
Without a rating, a few French and English words are counted, and a negation in
the three words before one reverses it. No listed word means "unknown", never
"neutral".

The list is short on purpose and it is a sample: add the words of your trade. It
does not read irony, hopes ("I hoped it would be great"), comparisons, or a
negation placed more than three words away.
"""

from __future__ import annotations

import math
import re
import unicodedata

MAX_CHARS = 20_000

POSITIVE = frozenset(
    "excellent excellente super parfait parfaite genial geniale top bien bon bonne satisfait satisfaite "
    "ravi ravie content contente recommande rapide efficace agreable adore aime bravo impeccable nickel "
    "magnifique delicieux accueillant sympa conforme solide fonctionne good great perfect love loved "
    "amazing happy satisfied recommend fast friendly nice".split()
)
NEGATIVE = frozenset(
    "nul nulle mauvais mauvaise decu decue decevant decevante deception horrible catastrophe catastrophique "
    "casse cassee defectueux defectueuse arnaque lent lente cher chere probleme problemes souci soucis panne "
    "retard desagreable mediocre pire inadmissible honteux eviter mal redire abime abimee manque bad "
    "terrible awful poor broken slow disappointed disappointing worst useless problem defective late rude dirty".split()
)
NEGATORS = frozenset("pas ne n jamais aucun aucune rien sans not no never nothing".split())
# A negation does not reach across these.
BREAKS = frozenset(". ! ? ; , : mais but et and que qu".split()) | {"\n"}
WITHOUT_RATING = {
    "unknown": "no rating: no listed word found",
    "mixed": "no rating: listed words point both ways",
    "positive": "no rating: listed words point one way",
    "negative": "no rating: listed words point one way",
}


def rating_label(stars: float, scale: int = 5) -> str:
    """Top quarter of the scale is positive, bottom quarter negative, the rest mixed."""
    position = (stars - 1) / (scale - 1)
    return "positive" if position >= 0.75 else "negative" if position <= 0.25 else "mixed"


def listed_words(text: str) -> list[list[str]]:
    """Each listed word found, with the side it counts for once negation is applied."""
    text = unicodedata.normalize("NFD", text.lower())
    # Accents and invisible characters go, so "decu" matches its accented spelling.
    text = "".join(c for c in text if unicodedata.category(c) not in ("Mn", "Cf"))
    words = re.findall(r"[a-z]+|[.!?;,:\n]", re.sub(r"n['’]t(?![a-z])", " not", text))
    found = []
    for i, word in enumerate(words):
        if word not in POSITIVE and word not in NEGATIVE:
            continue
        before, after = words[i - 1] if i else "", words[i + 1] if i + 1 < len(words) else ""
        # "bon de commande", "bien reçu", "bien trop", "the content" judge nothing.
        idle = word == "bien" and after in ("recu", "arrive", "trop", "que")
        if idle or (word, after) == ("bon", "de") or (before, word) == ("the", "content"):
            continue
        negated, window = False, words[max(0, i - 3) : i]
        for previous in reversed(window):
            if previous in BREAKS:
                break
            # "jamais été aussi satisfait" is praise.
            negated = negated or (previous in NEGATORS and not (previous == "jamais" and "aussi" in window))
        # "pas terrible" is a French idiom for "not good".
        positive = (word in POSITIVE) != negated and (before, word) != ("pas", "terrible")
        found.append([word, "positive" if positive else "negative"])
    return found


def read_review(text: str | None, stars: float | None = None, scale: int = 5) -> dict:
    """
    Return label ("positive", "negative", "mixed" or "unknown"), source
    ("stars", "words" or None), the listed words found, review (True when a
    person should read it), reason, and skipped (what was not used, or None).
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
        label, review = reading, reading == "unknown"
        source = None if reading == "unknown" else "words"
        reason = WITHOUT_RATING[reading]
        if too_long:
            reason = "no rating: text too long to read"
        elif not text.strip():
            reason = "no rating and no text"
    return dict(label=label, source=source, words=words, review=review, reason=reason, skipped=skipped)
