/**
 * Look for what an AI assistant leaves behind in a pasted text, and work out what
 * a detector's alarm is worth.
 *
 * Rung N0. findTraces() looks for three kinds of traces. "markup": the reference
 * codes ChatGPT, Gemini, Grok, DeepSeek and Perplexity have been seen to leak into
 * copied text. "self-reference": the assistant naming itself in the first person,
 * in English or in French. "link": an address tagged by an assistant, which shows
 * that it found the page and not that it wrote the text.
 *
 * It never says that a text was written by a person. "none" means no known trace,
 * and most machine-written text carries none: a clean copy or a light edit is
 * enough. It never says who wrote the text either: a trace sits in a passage, and
 * the rest may be the sender's own. Traces between quotation marks, in backticks or
 * on a line starting with ">" are marked "quoted"; a quotation without any mark is
 * not told apart. Read the passage, then ask. Do not accuse anyone with this.
 *
 * Dashes, "delve", tidy lists and a polished tone are left out on purpose: people
 * write that way too, and so do those who learned the language at school. So are
 * "Certainly! Here is..." and unfilled "[Your name]" blanks, which people also send.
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
    String.raw`(?:cite|i)?turn[0-9]+(?:search|image|news|file|view)[0-9]+`,
    String.raw`\{["“”]attribution["“”]:\{["“”]attributableIndex`,
    String.raw`\[cite: ?[0-9]+(?:, ?[0-9]+)*\]`,
    String.raw`\[span_[0-9]+\]\((?:start|end)_span\)`,
    String.raw`<grok-card |grok_render_citation_card_json`,
    String.raw`【[0-9:]+†[^】\n]{1,60}】`,
    String.raw`\[(?:attached_file|web):[0-9]+\]`,
    String.raw`(?:writing|écriture)\{variante?=["“”]`,
  ].join('|'),
  'giu',
);
// First person only: "GPT-4, as an AI language model, has limits" is not a trace.
const SELF_REFERENCE = new RegExp(
  [
    String.raw`(?<![A-Za-z])as an? (?:(?:AI|artificial intelligence)(?: language model| model| assistant)?|(?:large )?language model)(?:,? (?:trained|developed|created) by [A-Za-z]+)?,? I(?![A-Za-z])`,
    String.raw`(?<![A-Za-z])I(?: am|['’]m) (?:just )?(?:an AI (?:language model|assistant)|a (?:large )?language model)(?![A-Za-z])`,
    String.raw`(?<![A-Za-z])(?:as of|up to) my last (?:knowledge|training) (?:update|cut-?off)|(?<![A-Za-z])my knowledge cut-?off`,
    String.raw`(?<![A-Za-z])en tant qu(?:e |['’])(?:grand )?(?:modèle (?:de langage|linguistique)|(?:assistant )?IA|intelligence artificielle)(?![A-Za-zÀ-ÿ])[^.\n]{0,60}?,? je (?:ne (?:peux|suis|dispose|possède)|n['’]ai|peux vous)`,
    String.raw`(?<![A-Za-z])je suis un (?:grand )?(?:modèle (?:de langage|linguistique)|assistant IA)(?![A-Za-zÀ-ÿ])`,
    String.raw`(?<![A-Za-z])ma dernière mise à jour (?:de |des )(?:mes )?connaissances|(?<![A-Za-z])mes connaissances ont été (?:coupées|interrompues)`,
  ].join('|'),
  'giu',
);
// The parameter the assistant adds to the addresses it cites.
const LINK = new RegExp(
  [
    String.raw`[?&](?:utm_source=(?:chatgpt\.com|openai|copilot\.com)|referrer=grok\.com)(?![A-Za-z0-9.-])`,
  ].join('|'),
  'giu',
);
const KINDS = { markup: MARKUP, 'self-reference': SELF_REFERENCE, link: LINK };

/**
 * Return { status, reason, traces }.
 *
 * "status" is "trace", "link", "quoted", "none" or "unread". Each trace gives
 * its "kind", the text "found", its "context" and whether it is "quoted".
 */
export function findTraces(input) {
  if (typeof input !== 'string' || !input.trim()) return answer('unread', 'there is no text to read', []);
  const text = input.normalize('NFC').replace(INVISIBLE, '').replace(/[^\S\n]+/g, ' ');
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
  if (traces.length) return answer('quoted', 'every trace found is inside a quotation', traces);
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
  const before = text.slice(Math.max(0, start - 400), start).split('\n').at(-1);
  const odd = (mark) => before.split(mark).length % 2 === 0;
  if (before.trimStart().startsWith('>') || odd('"') || odd('`')) return true;
  return ['«»', '“”', '‘’'].some(([opening, closing]) => before.lastIndexOf(opening) > before.lastIndexOf(closing));
}

function answer(status, reason, traces) {
  return { status, reason, traces };
}
