"""
Find the mistakes of a text with LanguageTool, on a server of your own.

Rung N0. LanguageTool is the open source checker: a dictionary, plus rules
written by hand for each language. It says where, why, and offers replacements.
It runs on your machine, and the text stays there:

    java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081

Nothing is corrected on its own, for two reasons the tests show. The dictionary
does not know most African names, and offers a common word instead: "Vidéo" for
"Kidjo". And a rule can offer the wrong way out: "Le client a rembourser", for
"a remboursé" (has paid back), only gets "à rembourser" (to be refunded).
Somebody picks, then `apply` writes.

Give `names` the names your texts use: people, towns, brands, and the words of
your country. They are no longer reported as unknown, whatever their case. A
rule of grammar can still fire on them. The spelling of a name is not checked
either way.

An empty list means that no rule fired, not that the text is right: "La place
sera attribuer demain" gets no remark. When the server did not read the whole
text, the call raises instead of returning a short list.

The free public server of LanguageTool refuses automated requests: run yours.
"""

import json
import re
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

SERVER = "http://localhost:8081/v2/check"
MAX_CHARACTERS = 20_000  # near this size a check takes seconds; send a longer text section by section
TIMEOUT = 30  # seconds: the first call loads the dictionaries


class CheckUnavailable(Exception):
    """The server could not be reached, refused, or read only a part of the text."""


def post(fields: dict) -> dict:
    """The one request this snippet makes."""
    data = urllib.parse.urlencode(fields).encode()
    try:
        with urllib.request.urlopen(SERVER, data, timeout=TIMEOUT) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:  # an unknown language, for example
        raise CheckUnavailable(error.read().decode("utf-8", "replace")[:200]) from error


def check(text: str, language: str = "fr", names=(), post=post) -> dict:
    """The mistakes found, in order. Places are counted in the `text` returned."""
    if len(text) > MAX_CHARACTERS:
        raise ValueError(f"text longer than {MAX_CHARACTERS} characters")
    # é can be one character or two (e + accent), and the dictionary only knows the first form.
    text = unicodedata.normalize("NFC", text)
    if not text.strip():
        return {"text": text, "found": []}
    try:
        reply = post({"text": text, "language": language})
        if reply.get("warnings", {}).get("incompleteResults"):
            raise CheckUnavailable("the server only read a part of the text")
        matches = list(reply["matches"])
    except (OSError, ValueError, KeyError, TypeError) as error:
        raise CheckUnavailable(f"no usable reply: {error!r}") from error

    # The server counts in UTF-16 units, where an emoji is two. Python counts one.
    place, units = {}, 0
    for index, character in enumerate(text + " "):
        place[units] = index
        units += 2 if ord(character) > 0xFFFF else 1
    known = {word.lower() for name in names for word in _words(name)}
    found = []
    for match in matches:
        start, end = place[match["offset"]], place[match["offset"] + match["length"]]
        before, unknown = text[start:end], match["rule"]["issueType"] == "misspelling"
        if unknown and _words(before) and all(word.lower() in known for word in _words(before)):
            continue
        found.append({
            "start": start, "end": end, "before": before, "unknown_word": unknown,
            "choices": [item["value"] for item in match["replacements"][:5]],
            "message": match["message"], "rule": match["rule"]["id"],
        })
    return {"text": text, "found": found}


def apply(text: str, picks: list[tuple[dict, str]]) -> str:
    """The text of `check`, with the replacement somebody picked for each mistake kept."""
    for mistake, choice in sorted(picks, key=lambda pick: pick[0]["start"], reverse=True):
        text = text[:mistake["start"]] + choice + text[mistake["end"]:]
    return text


def _words(name: str) -> list[str]:
    """ "N'Guessan" is read by the server as two words, and so is "Abomey-Calavi"."""
    return re.findall(r"\w+", unicodedata.normalize("NFC", name))
