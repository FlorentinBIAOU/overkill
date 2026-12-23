"""
Look for what an AI assistant leaves behind in a pasted text, and work out what
a detector's alarm is worth.

Rung N0. find_traces() looks for three kinds of traces. "markup": some of the
reference codes ChatGPT, Gemini, Grok, DeepSeek and Perplexity have been seen to
leak into copied text. "self-reference": a sentence that opens with the assistant
calling itself an AI or a language model, in English or in French, and goes on
with one of a short list of refusals, such as "As an AI language model, I don't
have personal opinions". "link": an address tagged by an assistant, which shows
that it found the page and not that it wrote the text.

The list is short on purpose. It would rather miss a trace than flag someone who
writes about AI, so many real refusals come out as "none", among them those of a
"virtual assistant" or an "AI assistant", which are also people's jobs, and most
of those opening with "En tant qu'IA", since IA also stands for a French school
inspector. "none" means no known trace, never that a person wrote the text: a
clean copy or a light edit leaves nothing to find.

"trace" does not say who wrote the text either. Someone who quotes an assistant
without any mark, jokes, writes fiction, uses such a sentence about a tool or
explains one of these codes is found too, and so can be a person whose own title is
"AI" or "IA" alone, such as an inspector writing "Je suis une IA et je ne peux pas
venir". Traces other than links are marked
"quoted" on a line starting with ">", or when a quotation mark or backtick was
left open in the 2,000 characters before; a lone straight quote, as in 24", has
the same effect. Read the passage, then ask. Do not accuse anyone with this.

Dashes, "delve", tidy lists and a polished tone are left out: people write that
way too, and so do those who learned the language at school. So are "Certainly!
Here is..." and unfilled "[Your name]" blanks, which people also send.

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
    r'''|(?:cite\ue202?|i\ue202)turn[0-9]+(?:search|image|news|file|view)[0-9]+'''
    r'''|\{["“”]attribution["“”]:\{["“”]attributableIndex'''
    r'''|\[span_[0-9]+\]\((?:start|end)_span\)'''
    r'''|<grok-card |grok_render_citation_card_json'''
    r'''|【[0-9:]+†[^】\n]{1,60}】'''
    r'''|\[attached_file:[0-9]+\]'''
    r'''|:::(?:writing|écriture)\{variante?=["“”]''',
    re.IGNORECASE,
)
# What the assistant calls itself.
AI_NAME = r'''(?:AI(?: language)?(?: model)?|(?:large )?language model|artificial intelligence)(?:,? (?:trained|developed|created) by [a-z]+)?'''
IA_NAME = r'''(?:grand )?(?:modèle de langage|modèle linguistique|intelligence artificielle)(?: IA)?(?:,? (?:développée?|entraînée?|créée?|formée?) par [a-z]+)?'''
# A sentence starts here: start of the text, end of a sentence, or opening quote.
START = r'''(?:^|(?<=[«“"‘`>])|(?<=[.!?…«“"‘`>]\s)|(?<=[.!?,…]\n\n))'''
# Name and refusal, next to each other: "As an AI language model, ChatGPT..." is
# someone talking about it. A space also matches a line break, for wrapped text.
SELF_REFERENCE = re.compile(START + "(?:" + "|".join([
    r'''(?:(?:I['’]m |I am )?sorry,? (?:but )?)?as an? ''' + AI_NAME + r''',? I (?:(?:can['’]?t|cannot) (?:directly (?:add|edit)|(?:help|assist) you|give an opinion|provide (?:personal|medical|legal))|(?:don['’]?t|do not) have (?:personal (?:opinions|preferences|feelings|beliefs)|opinions|feelings|emotions|access to (?:the internet|real-time)))(?![a-z])''',
    r'''(?:(?:I['’]m |I am )?sorry,? (?:but )?)?I(?: am|['’]m) (?:just )?an? ''' + AI_NAME + r'''(?:[,.]|,? (?:and|so))? (?:I )?(?:can['’]?t|cannot|(?:don['’]?t|do not) have)(?![a-z]| you)''',
    r'''(?:(?:je suis )?désolée?,? (?:mais )?)?en tant qu(?:e |['’])''' + IA_NAME + r''',? je (?:ne peux pas (?:vous aider|répondre(?! d)|(?:vous )?(?:donner|fournir) d['’](?:avis|opinion))|n['’]ai pas (?:accès à (?:Internet|vos)|de (?:préférences|sentiments)|d['’](?:émotions|opinions? personnelles?)))(?![a-zà-ÿ])''',
    r'''(?:(?:je suis )?désolée?,? (?:mais )?)?en tant qu['’]IA,? je n['’]ai pas (?:de sentiments|d['’]émotions|de préférences ou)(?![a-zà-ÿ])''',
    r'''(?:(?:je suis )?désolée?,? (?:mais )?)?je suis (?:une IA|une? ''' + IA_NAME + r''')(?:[,.]|,? (?:et|donc))? (?:je )?(?:ne peux pas|n['’]ai pas (?:accès|la capacité|de sentiments|d['’](?:émotions|opinions?)))(?![a-zà-ÿ])''',
]).replace(" ", r"\s") + ")", re.IGNORECASE)
# The parameter the assistant adds to the addresses it cites.
LINK = re.compile(
    r'''[?&;](?:utm_source=(?:chatgpt\.com|openai|copilot\.com)|referrer=grok\.com)(?![A-Za-z0-9-]|\.[A-Za-z0-9])''',
    re.IGNORECASE,
)
KINDS = {"markup": MARKUP, "self-reference": SELF_REFERENCE, "link": LINK}


def find_traces(text) -> dict:
    """
    Return {"status", "reason", "traces"}.

    "status" is "trace", "link", "quoted", "none" or "unread". Each trace gives
    its "kind", the text "found", its "context" and whether it is "quoted".
    """
    text = INVISIBLE.sub("", unicodedata.normalize("NFC", text)).strip() if isinstance(text, str) else ""
    if not text:
        return _answer("unread", "there is no text to read", [])
    text = re.sub(r"[^\S\n]+", " ", re.sub(r"\r\n?", "\n", text))
    text = re.sub(r" ?\n ?", "\n", text)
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
        return _answer("quoted", "every trace found sits in what looks like a quotation", traces)
    return _answer("none", "no known trace, which says nothing about who wrote the text", traces)


def people_among_flagged(machine_share: float, caught: float, false_alarms: float):
    """Share of flagged texts written by a person, or None if nothing is flagged."""
    if not all(0 <= rate <= 1 for rate in (machine_share, caught, false_alarms)):
        raise ValueError("each share goes from 0 to 1")
    people = (1 - machine_share) * false_alarms
    flagged = people + machine_share * caught
    return people / flagged if flagged else None


def _is_quoted(text: str, start: int) -> bool:
    before = text[max(0, start - 2000):start]
    line = before.rsplit("\n", 1)[-1]
    if line.lstrip().startswith(">") or any(part.count(mark) % 2 for part in (before, line) for mark in '"`'):
        return True
    before = re.sub(r"’(?=[^\W_])", "", before)  # an apostrophe closes nothing
    return any(before.rfind(opening) > before.rfind(closing) for opening, closing in ("«»", "“”", "‘’"))


def _answer(status: str, reason: str, traces: list) -> dict:
    return {"status": status, "reason": reason, "traces": traces}
