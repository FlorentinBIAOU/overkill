/**
 * Read the tone of a customer review from its star rating. Without a rating, a
 * short word list spots some complaints, and the rest is left to a person.
 *
 * Rung N0. A rating is the author's own answer, so it wins over the text. When
 * the listed words found all say the opposite of the rating, the review is flagged
 * for a person. Most contradictions use no listed word: no flag does not mean
 * that the text agrees with the rating.
 *
 * Without a rating, this does not measure mood, and most reviews come back
 * "unknown". The answer is "negative" when every listed word found is a complaint,
 * "mixed" when praise stands beside it. It is never "positive": listed praise can
 * be ironic ("Bravo pour le carton vide", well done for the empty box) or sit next
 * to a complaint in words the list does not hold. A negation just before a word
 * reverses it; one or two words further off, the word is left out.
 *
 * "negative" is wrong at times too: a problem that was solved still counts as a
 * complaint. The list is a sample: add the words of your trade.
 */

export const MAX_CHARS = 20_000;

const list = (words) => new Set(words.split(/\s+/));

const POSITIVE = list(`excellent excellente super parfait parfaite genial geniale top bon bonne bons bonnes
satisfait satisfaite ravi ravie content contente recommande rapide efficace agreable adore aime bravo impeccable
nickel magnifique delicieux accueillant sympa conforme solide serieux serieuse good great perfect love loved amazing
happy satisfied recommend fast friendly nice goodphrase`);
const NEGATIVE = list(`nul nulle mauvais mauvaise decu decue decevant decevante deception horrible catastrophe
catastrophique casse cassee defectueux defectueuse arnaque escroquerie fuir refuse inutilisable perdu lent lente cher
chere probleme problemes souci soucis panne retard desagreable mediocre pire inadmissible honteux eviter mal redire
abime abimee manque bad terrible awful poor broken broke failed slow disappointed disappointing worst useless problem
problems issue issues defective late delay rude dirty scam avoid refused missing lost wrong expensive escroc badphrase`);
const NEGATORS = list(`pas ni non jamais aucun aucune rien sans peu guere moins not no never nothing cannot
without hardly barely less neither nor nobody`);
// Small words allowed between a negation and the word it reverses: "pas de très bon".
const FILLERS = list(`a an any un une seul seule de d du des tout si tres trop vraiment eu ete est very really
so that at all of been had`);
const BREAKS = list('. ! ? ; , : mais but et and').add('\n');
// Turns of phrase that mean something else than their words, such as "Cher vendeur" opening a letter.
const PHRASES = [
  [/\b(do|does|did|ca|wo|is|was|are|has|have|would|could|should)n ?t\b/g, ' not'],
  [/\b(sans (aucun )?doute|(no|without a?) ?doubt|un peu|au moins|at least|non seulement|not only)\b/g, ''],
  [/\b(pas mal (de|d)|le moindre|eh bien|the (content|top)|on top|content of|manque rien)\b/g, ''],
  [/\b(jamais|never) ([a-z]+ ){1,3}(aussi|so|such)\b/g, ''],
  [/\b(bon|bonne|good) (de|courage|chance|debarras|luck|riddance)\b|(?<![a-z] )\bchere? (?!pour|mais|et|a )/g, ''],
  [/\b(loin d etre|far from( being)?|tout sauf|anything but)\b/g, 'not'],
  [/\b(ne? )?((le|la|les|vous) ){0,3}(recommande|aime|adore|fonctionne|marche) pas\b/g, 'badphrase'],
  [/\bpas (tres |si )?terrible\b|\bne (fonctionne|marche) plus\b|\b(not|stopped|never) work(s|ed|ing)?\b/g, 'badphrase'],
  [/\b(tres|fonctionne|marche) bien\b|\bbien(?= ?([.!?;,:\n]|$))|\bwould (definitely )?(recommend|buy)\b/g, 'goodphrase'],
];
const WITHOUT_RATING = {
  unknown: 'no rating: no listed word that counts',
  positive: 'no rating: listed praise only, not taken as positive',
  mixed: 'no rating: listed words point both ways',
  negative: 'no rating: listed complaints only',
};

/** Top quarter of the scale is positive, bottom quarter negative, the rest mixed. */
export function ratingLabel(stars, scale = 5) {
  const position = (stars - 1) / (scale - 1);
  return position >= 0.75 ? 'positive' : position <= 0.25 ? 'negative' : 'mixed';
}

/** Each listed word that counts, with its side once negation is applied. */
export function listedWords(text) {
  // Accents and invisible characters go, so "decu" matches its accented spelling.
  let plain = text.toLowerCase().normalize('NFD').replace(/[\p{Mn}\p{Cf}]/gu, '').replace(/(?:[^\S\n]|['’-])+/g, ' ');
  for (const [pattern, meaning] of PHRASES) plain = plain.replace(pattern, meaning).replace(/ {2,}/g, ' ');
  const words = plain.match(/[a-z]+|[.!?;,:\n]/g) ?? [];
  const found = [];
  let start = 0;
  words.forEach((word, i) => {
    if (BREAKS.has(word)) start = i + 1;
    if (!POSITIVE.has(word) && !NEGATIVE.has(word)) return;
    let k = i - 1;
    while (k >= start && FILLERS.has(words[k])) k -= 1;
    const negated = k >= start && NEGATORS.has(words[k]);
    // "pas réglé mon problème": a negation this near, about another word, leaves it unclear.
    if (!negated && words.slice(Math.max(start, i - 3), i).some((w) => NEGATORS.has(w))) return;
    found.push([word, POSITIVE.has(word) !== negated ? 'positive' : 'negative']);
  });
  return found;
}

/**
 * Return label ('positive', 'negative', 'mixed' or 'unknown'), source ('stars',
 * 'words' or null), the listed words found ('badphrase' and 'goodphrase' stand
 * for a turn of phrase), review (true when a person should read it), reason, and
 * skipped (what was not used, or null).
 */
export function readReview(text, stars = null, scale = 5) {
  if (scale < 2) throw new RangeError('scale must be at least 2');
  const [body, isNumber] = [text ?? '', typeof stars === 'number' && !Number.isNaN(stars)];
  // Counted in characters, as Python counts them.
  const tooLong = body.length > MAX_CHARS && [...body].length > MAX_CHARS;
  const words = tooLong ? [] : listedWords(body);
  const sides = new Set(words.map(([, side]) => side));
  const reading = sides.size === 2 ? 'mixed' : ([...sides][0] ?? 'unknown');

  if (isNumber && stars >= 1 && stars <= scale) {
    const label = ratingLabel(stars, scale);
    const review = [label, reading].sort().join() === 'negative,positive';
    const reason = review ? 'rating and listed words disagree' : 'rating given by the author';
    return { label, source: 'stars', words, review, reason, skipped: tooLong ? 'text too long, words not checked' : null };
  }
  const label = reading === 'positive' ? 'unknown' : reading;
  const [review, source] = [label === 'unknown', label === 'unknown' ? null : 'words'];
  let reason = WITHOUT_RATING[reading];
  if (tooLong || !body.trim()) reason = tooLong ? 'no rating: text too long to read' : 'no rating and no text';
  const unused = isNumber ? 'rating outside the scale, not used' : 'rating is not a number, not used';
  return { label, source, words, review, reason, skipped: (stars ?? null) === null ? null : unused };
}
