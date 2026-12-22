"""
Compare the licence each library declares with the list your team accepted.

Rung N0. The declared text is read as an SPDX licence expression: "A OR B" passes
when one side passes, "A AND B" when both do, AND binds before OR, and
identifiers are matched whatever their case. "X WITH Y" and "X+" pass only if
written that way in your list: what an exception or "or later" allows is for
whoever writes the list. Nothing here says what a licence permits or requires.

Each library that does not pass is listed with one reason: no licence found, a
text that is not an SPDX expression ("Apache 2.0", "SEE LICENSE IN LICENSE"), or
an expression your list does not satisfy. An `aliases` table, written by you, turns
a wording you have checked into an expression; nothing is guessed. A bare name
such as "BSD" reads as an identifier and is refused unless you list it.
When a Python package carries both a License field and licence classifiers, only
the field is read, even if they disagree.

Only the declaration is read, never the files: code shipped inside a library
under other terms passes unseen. An expression longer than 200 characters is not
read. There is no per-library exception list. For an npm project, licensee does
this check ready-made.
"""
import re
from importlib import metadata

MAX_LENGTH = 200
TOKEN = re.compile(r"\(|\)|[^\s()]+")
IDENTIFIER = re.compile(r"(DocumentRef-[a-z0-9.-]+:)?[a-z0-9.-]+\+?", re.I)
NOTHING = {"", "unknown", "none", "noassertion"}


def evaluate(expression, accepted):
    """True or False for an SPDX expression, None when the text is not one."""
    if len(expression) > MAX_LENGTH:
        return None
    tokens = TOKEN.findall(expression)

    def take(*words):
        if tokens and tokens[0] in words:
            return tokens.pop(0)

    def identifier():
        word = tokens.pop(0) if tokens else ""
        if word.lower() in ("and", "or", "with") or not IDENTIFIER.fullmatch(word):
            raise ValueError(word)
        return word.lower()

    def term():
        if take("("):
            value = choice()
            if not take(")"):
                raise ValueError("unclosed")
            return value
        name = identifier()
        if take("WITH", "with"):
            name += " with " + identifier()
        return name in accepted

    def both():
        value = term()
        while take("AND", "and"):
            value = term() and value  # the right side is always read
        return value

    def choice():
        value = both()
        while take("OR", "or"):
            value = both() or value
        return value

    try:
        value = choice()
    except ValueError:
        return None
    return None if tokens else value


def read_installed(distributions=None):
    """What every library installed in this Python environment declares."""
    found = []
    for dist in metadata.distributions() if distributions is None else distributions:
        fields = dist.metadata
        licence = fields.get("License-Expression") or fields.get("License") or ""
        if licence.strip().lower() in NOTHING:
            names = [c.split(" :: ")[-1] for c in fields.get_all("Classifier", [])
                     if c.startswith("License :: ")]
            licence = " / ".join(names)
        found.append({"name": fields.get("Name"), "version": dist.version, "licence": licence})
    return found


def check_licences(packages, accepted, aliases=None):
    accepted = {" ".join(entry.lower().split()) for entry in accepted}
    aliases = {key.strip().lower(): value for key, value in (aliases or {}).items()}
    flagged = []
    for package in packages:
        declared = str(package.get("licence") or "").strip()
        verdict = evaluate(aliases.get(declared.lower(), declared), accepted)
        if declared.lower() in NOTHING:
            reason = "no-licence-found"
        elif verdict is None:
            reason = "not-an-spdx-expression"
        elif not verdict:
            reason = "not-in-the-accepted-list"
        else:
            continue
        flagged.append({"name": package.get("name"), "version": package.get("version"),
                        "licence": declared[:80], "reason": reason})
    decision = "to-review" if flagged else "all-accepted" if packages else "nothing-checked"
    return {"decision": decision, "checked": len(packages), "flagged": flagged}
