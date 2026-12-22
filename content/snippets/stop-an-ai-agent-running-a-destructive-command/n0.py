"""
Decide whether an agent's command may run unattended, from a list of what is allowed.

Rung N0. A list of forbidden commands has to name every way of destroying
something, and a shell offers no end of them: another program, another quote,
a variable, an option nobody thought of. This file goes the other way. It names
the few commands the agent needs, with the options each may carry, and
everything else goes to a person: "ask" is the default, not the exception.

Three choices do the work. The command must read as one plain command: an
operator, an expansion or an unclosed quote is enough to ask, so nothing here
tries to understand a shell. Options are listed too, because "pytest -q" runs
tests while "pytest --basetemp=src" empties a directory. And the answer carries
"argv", the exact list that was checked: run that list, without a shell, and
what was examined is what runs.

What this cannot see is what a listed program does next. "npm test" runs
whatever package.json says, and the agent may have rewritten package.json. The
list decides what starts; only isolation — a container or a virtual machine
with nothing precious inside, a read-only database account — limits what a
started program can reach. This file does not provide it.

Ordinary commands are stopped too: "npm test | tail -20" asks, because of the
pipe. Tell the agent to send one command per call.
"""

import re

MAX_LENGTH = 4000

# Each line: the words a command must start with, then the only options it may
# carry. Adapt it to your project, and read a program's manual before adding it:
# "sort" has -o, which overwrites a file, and "find" has -delete.
ALLOWED = [
    (["ls"], r"-[1AFahlrtR]+"),
    (["cat"], r"-n"),
    (["head"], r"-n|-[0-9]+"),
    (["tail"], r"-n|-[0-9]+"),
    (["wc"], r"-[clw]+"),
    (["grep"], r"-[EFcilnrvw]+|--include=[A-Za-z0-9.*_-]+"),
    (["find"], r"-name|-iname|-type|-maxdepth"),
    (["git", "status"], r"-s|-sb|--short|--porcelain"),
    (["git", "diff"], r"--stat|--staged|--cached|--name-only"),
    (["git", "log"], r"--oneline|--stat|-n|-[0-9]+"),
    (["git", "show"], r"--stat|--name-only"),
    (["npm", "test"], r"--"),
    (["pytest"], r"-[qvx]+|-k"),
]

# One piece of a word: a harmless character, a "~" that does not open the word,
# or a quoted run. Control characters are refused everywhere, and so is
# anything a shell would expand.
PIECE = (
    r"(?:[^\x00-\x20\x7f\"'\x60$\\;&|<>(){}\[\]*?#~]|(?<=[^\x00-\x20])~"
    r"|'[^'\x00-\x1f\x7f]*'|\"[^\"\x60$\\\x00-\x1f\x7f]*\")"
)
PLAIN = re.compile(rf"(?:[ \t]|{PIECE})*")
WORD = re.compile(rf"{PIECE}+")
QUOTED = re.compile(r"'([^']*)'|\"([^\"]*)\"")


def decide(command, allowed=ALLOWED) -> dict:
    """
    Return {"decision": "allow" | "ask", "reason", "argv"}.

    "argv" is None unless the decision is "allow". Hand it to
    subprocess.run(argv), never with shell=True.
    """
    if not isinstance(command, str) or not command.strip(" \t"):
        return _answer("ask", "there is no command to read")
    if len(command) > MAX_LENGTH:
        return _answer("ask", f"the command is longer than {MAX_LENGTH} characters")
    if not PLAIN.fullmatch(command):
        return _answer("ask", "not one plain command: operator, expansion, control character or open quote")

    # Quotes are removed the way a shell would, so "r"m is read as rm.
    argv = [QUOTED.sub(lambda m: m[1] or m[2] or "", word) for word in WORD.findall(command)]
    for words, options in allowed:
        if argv[: len(words)] != words:
            continue
        for argument in argv[len(words):]:
            if argument.startswith("-") and not re.fullmatch(options, argument):
                return _answer("ask", f"this option is not on the list: {argument}")
        return _answer("allow", "the command and its options are on the list", argv)
    return _answer("ask", f"this command is not on the list: {' '.join(argv[:2])}")


def _answer(decision: str, reason: str, argv=None) -> dict:
    return {"decision": decision, "reason": reason, "argv": argv}
