"""
Look for what an AI assistant leaves behind in a pasted text, and work out what
a detector's alarm is worth.

Rung N0. find_traces() looks for three kinds of traces. "markup": the reference
codes ChatGPT, Gemini, Grok, DeepSeek and Perplexity have been seen to leak into
copied text. "self-reference": the assistant naming itself in the first person,
in English or in French. "link": an address tagged by an assistant, which shows
that it found the page and not that it wrote the text.

It never says that a text was written by a person. "none" means no known trace,
and most machine-written text carries none: a clean copy or a light edit is
enough. It never says who wrote the text either: a trace sits in a passage, and
the rest may be the sender's own. Traces between quotation marks, in backticks or
on a line starting with ">" are marked "quoted"; a quotation without any mark is
not told apart. Read the passage, then ask. Do not accuse anyone with this.

Dashes, "delve", tidy lists and a polished tone are left out on purpose: people
write that way too, and so do those who learned the language at school. So are
"Certainly! Here is..." and unfilled "[Your name]" blanks, which people also send.

people_among_flagged() is for the detectors that do return a score. Give it the
share of machine text you expect, the share the detector catches, and the share
of human texts it flags by mistake, measured on texts like yours. It returns the
share of flagged texts that a person wrote.
"""

import re
import unicodedata

INVISIBLE = re.compile(
    "[\N{SOFT HYPHEN}\N{ZERO WIDTH SPACE}-\N{ZERO WIDTH JOINER}\N{WORD JOINER}\N{ZERO WIDTH NO-BREAK SPACE}]"
)
CONTEXT = 60

# Reference codes, as listed on Wikipedia's "Signs of AI writing / Markup".
MARKUP = re.compile(
    r''':?contentReference\[oaicite:[0-9]+\](?:\{index=[0-9]+\})?'''
    r'''|\[?oai_citation:[0-9]+'''
    r'''|(?:cite|i)?turn[0-9]+(?:search|image|news|file|view)[0-9]+'''
    r'''|\{["“”]attribution["“”]:\{["“”]attributableIndex'''
    r'''|\[cite: ?[0-9]+(?:, ?[0-9]+)*\]'''
    r'''|\[span_[0-9]+\]\((?:start|end)_span\)'''
    r'''|<grok-card |grok_render_citation_card_json'''
    r'''|【[0-9:]+†[^】\n]{1,60}】'''
    r'''|\[(?:attached_file|web):[0-9]+\]'''
    r'''|(?:writing|écriture)\{variante?=["“”]''',
    re.IGNORECASE,
)
# First person only: "GPT-4, as an AI language model, has limits" is not a trace.
SELF_REFERENCE = re.compile(
    r'''(?<![A-Za-z])as an? (?:(?:AI|artificial intelligence)(?: language model| model| assistant)?|(?:large )?language model)(?:,? (?:trained|developed|created) by [A-Za-z]+)?,? I(?![A-Za-z])'''
    r'''|(?<![A-Za-z])I(?: am|['’]m) (?:just )?(?:an AI (?:language model|assistant)|a (?:large )?language model)(?![A-Za-z])'''
    r'''|(?<![A-Za-z])(?:as of|up to) my last (?:knowledge|training) (?:update|cut-?off)|(?<![A-Za-z])my knowledge cut-?off'''
    r'''|(?<![A-Za-z])en tant qu(?:e |['’])(?:grand )?(?:modèle (?:de langage|linguistique)|(?:assistant )?IA|intelligence artificielle)(?![A-Za-zÀ-ÿ])[^.\n]{0,60}?,? je (?:ne (?:peux|suis|dispose|possède)|n['’]ai|peux vous)'''
    r'''|(?<![A-Za-z])je suis un (?:grand )?(?:modèle (?:de langage|linguistique)|assistant IA)(?![A-Za-zÀ-ÿ])'''
    r'''|(?<![A-Za-z])ma dernière mise à jour (?:de |des )(?:mes )?connaissances|(?<![A-Za-z])mes connaissances ont été (?:coupées|interrompues)''',
    re.IGNORECASE,
)
# The parameter the assistant adds to the addresses it cites.
LINK = re.compile(
    r'''[?&](?:utm_source=(?:chatgpt\.com|openai|copilot\.com)|referrer=grok\.com)(?![A-Za-z0-9.-])''',
    re.IGNORECASE,
)
KINDS = {"markup": MARKUP, "self-reference": SELF_REFERENCE, "link": LINK}


def find_traces(text) -> dict:
    """
    Return {"status", "reason", "traces"}.

    "status" is "trace", "link", "quoted", "none" or "unread". Each trace gives
    its "kind", the text "found", its "context" and whether it is "quoted".
    """
    if not isinstance(text, str) or not text.strip():
        return _answer("unread", "there is no text to read", [])
    text = INVISIBLE.sub("", unicodedata.normalize("NFC", text))
    text = re.sub(r"[^\S\n]+", " ", text)
    traces = []
    for kind, pattern in KINDS.items():
        for match in pattern.finditer(text):
            start, end = match.span()
            traces.append({
                "kind": kind,
                "found": match.group(),
                "context": text[max(0, start - CONTEXT):end + CONTEXT].strip(),
                "quoted": kind != "link" and _is_quoted(text, start),
            })
    own = {trace["kind"] for trace in traces if not trace["quoted"]}
    if own - {"link"}:
        return _answer("trace", "the text carries wording or codes known from AI assistants", traces)
    if own:
        return _answer("link", "a link carries the tag of an AI assistant, which says nothing about the writing", traces)
    if traces:
        return _answer("quoted", "every trace found is inside a quotation", traces)
    return _answer("none", "no known trace, which says nothing about who wrote the text", traces)


def people_among_flagged(machine_share: float, caught: float, false_alarms: float):
    """Share of flagged texts written by a person, or None if nothing is flagged."""
    if not all(0 <= rate <= 1 for rate in (machine_share, caught, false_alarms)):
        raise ValueError("each share goes from 0 to 1")
    people = (1 - machine_share) * false_alarms
    flagged = people + machine_share * caught
    return people / flagged if flagged else None


def _is_quoted(text: str, start: int) -> bool:
    before = text[max(0, start - 400):start].rsplit("\n", 1)[-1]
    if before.lstrip().startswith(">") or before.count('"') % 2 or before.count("`") % 2:
        return True
    return any(before.rfind(opening) > before.rfind(closing) for opening, closing in ("«»", "“”", "‘’"))


def _answer(status: str, reason: str, traces: list) -> dict:
    return {"status": status, "reason": reason, "traces": traces}
