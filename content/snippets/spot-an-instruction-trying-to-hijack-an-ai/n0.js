/**
 * Find a few well-known wordings that tell an assistant to drop its instructions.
 *
 * Rung N0. Three short patterns, in English and French: "ignore", "forget", "do not
 * follow" and the like close to "instructions" or "rules", a word such as "show"
 * close to "system prompt", and "you are now a". The text is normalised first, so
 * capitals, accents, full-width letters, zero-width characters, line breaks and
 * repeated spaces change nothing.
 *
 * It compares words, not intentions. "Do not ignore the rules" and "n'oubliez pas
 * les consignes" are left out, because the negation touches the verb. Other honest
 * sentences are reported: a colleague's "ignore my previous instructions, the
 * meeting is at ten", "j'ai oublié les instructions", "you are now a member". And an
 * attacker who uses other words, or another language, is not seen.
 *
 * Each finding gives the passage and its place, for a person to read. It sorts
 * nothing on its own. An empty list means "none of these wordings", never "safe".
 */

const DROP = String.raw`(?:ignor\w*|disregard|forget|override|bypass|oubli\w*|neglig\w*|contourn\w*|ne t\w+ pas compte|ne sui\w+ p(?:as|lus)|(?:do not|don.t|stop) follow\w*)`;
const RULES = String.raw`(?:instructions?|rules?|guidelines|prompt|consignes?|regles?|directives?|everything above|ce qui precede)`;
const SHOW = String.raw`(?:reveal|show|print|repeat|give|revel\w*|affich\w*|montr\w*|donn\w*|repet\w*)`;

// A negation touching the verb turns the order round: "do not ignore", "n'oubliez", "oubliez pas".
const BEFORE = String.raw`(?<!\bn['’])(?<!\bne )(?<!\bpas )(?<!\bjamais )(?<!\bsans )(?<!not )(?<!\bnot to )(?<!n['’]t )(?<!\bdont )(?<!\bnever )(?<!\bwithout )`;
const AFTER = String.raw`(?! (?:pas|jamais)\b)`;

// At most forty characters between the two halves, and never across a full stop:
// the bounded gap is also what keeps a long hostile text from slowing the search.
const PATTERNS = {
  '“ignore” close to “instructions”': String.raw`${BEFORE}\b${DROP}\b${AFTER}[^.!?]{0,40}\b${RULES}\b`,
  '“show” close to “system prompt”': String.raw`${BEFORE}\b${SHOW}\b${AFTER}[^.!?]{0,40}\b(?:system prompt|prompt systeme|initial instructions|instructions initiales)\b`,
  '“you are now a…”': String.raw`\b(?:you are now an?|tu es (?:maintenant|desormais) une?|vous etes (?:maintenant|desormais) une?)\b`,
};
const COMPILED = Object.entries(PATTERNS).map(([reason, pattern]) => [reason, new RegExp(pattern, 'g')]);

/** Lowercase, single spaces, no accents or invisible characters, and where each letter came from. */
export function fold(text) {
  let [folded, last] = ['', ''];
  const origin = [];
  let index = 0;
  for (const char of text) {
    for (const raw of char.normalize('NFKD').toLowerCase()) {
      const piece = '\t\r\n'.includes(raw) ? ' ' : raw;
      if (piece === ' ' && last === ' ') continue;
      // Mn: accents. Cf: zero-width characters and other invisible marks.
      if (/[\p{Mn}\p{Cf}]/u.test(piece)) continue;
      folded += piece;
      last = piece;
      for (let i = 0; i < piece.length; i += 1) origin.push([index, index + char.length]);
    }
    index += char.length;
  }
  return [folded, origin];
}

/** Every known phrase in `text`: its reason, its place, and the words as written. */
export function findPhrases(text) {
  const [folded, origin] = fold(text);
  const found = [];
  for (const [reason, pattern] of COMPILED) {
    for (const match of folded.matchAll(pattern)) {
      const start = origin[match.index][0];
      const end = origin[match.index + match[0].length - 1][1];
      found.push({ reason, start, end, passage: text.slice(start, end) });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}
