/**
 * Look for what an AI assistant leaves behind in a pasted text, and work out what
 * a detector's alarm is worth.
 *
 * Rung N0. findTraces() looks for three kinds of traces. "markup": some of the
 * reference codes ChatGPT, Gemini, Grok, DeepSeek and Perplexity have been seen to
 * leak into copied text. "self-reference": a sentence that opens with the assistant
 * calling itself an AI or a language model, in English or in French, and goes on
 * with one of a short list of refusals, such as "As an AI language model, I don't
 * have personal opinions". "link": an address tagged by an assistant, which shows
 * that it found the page and not that it wrote the text.
 *
 * The list is short on purpose. It would rather miss a trace than flag someone who
 * writes about AI, so many real refusals come out as "none", among them those of a
 * "virtual assistant" or an "AI assistant", which are also people's jobs, and most
 * of those opening with "En tant qu'IA", since IA also stands for a French school
 * inspector. "none" means no known trace, never that a person wrote the text: a
 * clean copy or a light edit leaves nothing to find.
 *
 * "trace" does not say who wrote the text either. Someone who quotes an assistant
 * without any mark, jokes, writes fiction, uses such a sentence about a tool or
 * explains one of these codes is found too, and so can be a person whose own title is
 * "AI" or "IA" alone, such as an inspector writing "Je suis une IA et je ne peux pas
 * venir". Traces other than links are marked
 * "quoted" on a line starting with ">", or when a quotation mark or backtick was
 * left open in the 2,000 characters before; a lone straight quote, as in 24", has
 * the same effect. Read the passage, then ask. Do not accuse anyone with this.
 *
 * Dashes, "delve", tidy lists and a polished tone are left out: people write that
 * way too, and so do those who learned the language at school. So are "Certainly!
 * Here is..." and unfilled "[Your name]" blanks, which people also send.
 *
 * peopleAmongFlagged() is for the detectors that do return a score. Give it the
 * share of machine text you expect, the share the detector catches, and the share
 * of human texts it flags by mistake, measured on texts like yours. It returns the
 * share of flagged texts that a person wrote.
 */
const INVISIBLE = /[\xad\u{200b}-\u{200d}\u{2060}\u{feff}]/gu;
const CONTEXT = 60;

// Reference codes, as listed on Wikipedia's "Signs of AI writing / Markup".
const MARKUP = new RegExp(
  [
    String.raw`:?contentReference\[oaicite:[0-9]+\](?:\{index=[0-9]+\})?`,
    String.raw`\[?oai_citation:[0-9]+`,
    String.raw`(?:cite\ue202?|i\ue202)turn[0-9]+(?:search|image|news|file|view)[0-9]+`,
    String.raw`\{["“”]attribution["“”]:\{["“”]attributableIndex`,
    String.raw`\[span_[0-9]+\]\((?:start|end)_span\)`,
    String.raw`<grok-card |grok_render_citation_card_json`,
    String.raw`【[0-9:]+†[^】\n]{1,60}】`,
    String.raw`\[attached_file:[0-9]+\]`,
    String.raw`:::(?:writing|écriture)\{variante?=["“”]`,
  ].join('|'),
  'giu',
);
// What the assistant calls itself.
const AI_NAME = String.raw`(?:AI(?: language)?(?: model)?|(?:large )?language model|artificial intelligence)(?:,? (?:trained|developed|created) by [a-z]+)?`;
const IA_NAME = String.raw`(?:grand )?(?:modèle de langage|modèle linguistique|intelligence artificielle)(?: IA)?(?:,? (?:développée?|entraînée?|créée?|formée?) par [a-z]+)?`;
// A sentence starts here: start of the text, end of a sentence, or opening quote.
const START = String.raw`(?:^|(?<=[«“"‘\x60>])|(?<=[.!?…«“"‘\x60>]\s)|(?<=[.!?,…]\n\n))`;
// Name and refusal, next to each other: "As an AI language model, ChatGPT..." is
// someone talking about it. A space also matches a line break, for wrapped text.
const SELF_REFERENCE = new RegExp(`${START}(?:${[
  String.raw`(?:(?:I['’]m |I am )?sorry,? (?:but )?)?as an? ${AI_NAME},? I (?:(?:can['’]?t|cannot) (?:directly (?:add|edit)|(?:help|assist) you|give an opinion|provide (?:personal|medical|legal))|(?:don['’]?t|do not) have (?:personal (?:opinions|preferences|feelings|beliefs)|opinions|feelings|emotions|access to (?:the internet|real-time)))(?![a-z])`,
  String.raw`(?:(?:I['’]m |I am )?sorry,? (?:but )?)?I(?: am|['’]m) (?:just )?an? ${AI_NAME}(?:[,.]|,? (?:and|so))? (?:I )?(?:can['’]?t|cannot|(?:don['’]?t|do not) have)(?![a-z]| you)`,
  String.raw`(?:(?:je suis )?désolée?,? (?:mais )?)?en tant qu(?:e |['’])${IA_NAME},? je (?:ne peux pas (?:vous aider|répondre(?! d)|(?:vous )?(?:donner|fournir) d['’](?:avis|opinion))|n['’]ai pas (?:accès à (?:Internet|vos)|de (?:préférences|sentiments)|d['’](?:émotions|opinions? personnelles?)))(?![a-zà-ÿ])`,
  String.raw`(?:(?:je suis )?désolée?,? (?:mais )?)?en tant qu['’]IA,? je n['’]ai pas (?:de sentiments|d['’]émotions|de préférences ou)(?![a-zà-ÿ])`,
  String.raw`(?:(?:je suis )?désolée?,? (?:mais )?)?je suis (?:une IA|une? ${IA_NAME})(?:[,.]|,? (?:et|donc))? (?:je )?(?:ne peux pas|n['’]ai pas (?:accès|la capacité|de sentiments|d['’](?:émotions|opinions?)))(?![a-zà-ÿ])`,
].join('|').replaceAll(' ', String.raw`\s`)})`, 'giu');
// The parameter the assistant adds to the addresses it cites.
const LINK = /[?&;](?:utm_source=(?:chatgpt\.com|openai|copilot\.com)|referrer=grok\.com)(?![A-Za-z0-9-]|\.[A-Za-z0-9])/giu;
const KINDS = { markup: MARKUP, 'self-reference': SELF_REFERENCE, link: LINK };

/**
 * Return { status, reason, traces }.
 *
 * "status" is "trace", "link", "quoted", "none" or "unread". Each trace gives
 * its "kind", the text "found", its "context" and whether it is "quoted".
 */
export function findTraces(input) {
  const text = (typeof input === 'string' ? input : '').normalize('NFC').replace(INVISIBLE, '').trim()
    .replace(/\r\n?/g, '\n').replace(/[^\S\n]+/g, ' ').replace(/ ?\n ?/g, '\n');
  if (!text) return answer('unread', 'there is no text to read', []);
  const traces = [];
  for (const [kind, pattern] of Object.entries(KINDS)) {
    for (const match of text.matchAll(pattern)) {
      const start = match.index;
      traces.push({
        kind,
        found: match[0],
        context: text.slice(Math.max(0, start - CONTEXT), start + match[0].length + CONTEXT).trim(),
        quoted: kind !== 'link' && isQuoted(text, start),
      });
    }
  }
  const own = traces.filter((trace) => !trace.quoted);
  if (own.some((trace) => trace.kind !== 'link')) {
    return answer('trace', 'the text carries wording or codes known from AI assistants', traces);
  }
  if (own.length) return answer('link', 'a link carries the tag of an AI assistant, which says nothing about the writing', traces);
  if (traces.length) return answer('quoted', 'every trace found sits in what looks like a quotation', traces);
  return answer('none', 'no known trace, which says nothing about who wrote the text', traces);
}

/** Share of flagged texts written by a person, or null if nothing is flagged. */
export function peopleAmongFlagged(machineShare, caught, falseAlarms) {
  if (![machineShare, caught, falseAlarms].every((rate) => rate >= 0 && rate <= 1)) {
    throw new RangeError('each share goes from 0 to 1');
  }
  const people = (1 - machineShare) * falseAlarms;
  const flagged = people + machineShare * caught;
  return flagged ? people / flagged : null;
}

function isQuoted(text, start) {
  const before = text.slice(Math.max(0, start - 2000), start);
  const line = before.split('\n').at(-1);
  const odd = (mark) => [before, line].some((part) => part.split(mark).length % 2 === 0);
  if (line.trimStart().startsWith('>') || odd('"') || odd('`')) return true;
  const plain = before.replace(/’(?=[\p{L}\p{N}])/gu, ''); // an apostrophe closes nothing
  return ['«»', '“”', '‘’'].some(([opening, closing]) => plain.lastIndexOf(opening) > plain.lastIndexOf(closing));
}

function answer(status, reason, traces) {
  return { status, reason, traces };
}
