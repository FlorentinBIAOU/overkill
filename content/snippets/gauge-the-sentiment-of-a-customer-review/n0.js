/**
 * Read the tone of a customer review: the star rating first, a short word list
 * when there is no rating.
 *
 * Rung N0. A rating is the author's own answer, so it wins over the text. When
 * the text says the opposite of the rating, the review is flagged for a person.
 * Without a rating, a few French and English words are counted, and a negation in
 * the three words before one reverses it. No listed word means "unknown", never
 * "neutral".
 *
 * The list is short on purpose and it is a sample: add the words of your trade.
 * It does not read irony, hopes ("I hoped it would be great"), comparisons, or a
 * negation placed more than three words away.
 */

export const MAX_CHARS = 20_000;

const list = (words) => new Set(words.split(' '));

export const POSITIVE = list(
  'excellent excellente super parfait parfaite genial geniale top bien bon bonne satisfait satisfaite ' +
    'ravi ravie content contente recommande rapide efficace agreable adore aime bravo impeccable nickel ' +
    'magnifique delicieux accueillant sympa conforme solide fonctionne good great perfect love loved ' +
    'amazing happy satisfied recommend fast friendly nice',
);
export const NEGATIVE = list(
  'nul nulle mauvais mauvaise decu decue decevant decevante deception horrible catastrophe catastrophique ' +
    'casse cassee defectueux defectueuse arnaque lent lente cher chere probleme problemes souci soucis panne ' +
    'retard desagreable mediocre pire inadmissible honteux eviter mal redire abime abimee manque bad ' +
    'terrible awful poor broken slow disappointed disappointing worst useless problem defective late rude dirty',
);
const NEGATORS = list('pas ne n jamais aucun aucune rien sans not no never nothing');
// A negation does not reach across these.
const BREAKS = list('. ! ? ; , : mais but et and que qu').add('\n');
const WITHOUT_RATING = {
  unknown: 'no rating: no listed word found',
  mixed: 'no rating: listed words point both ways',
  positive: 'no rating: listed words point one way',
  negative: 'no rating: listed words point one way',
};

/** Top quarter of the scale is positive, bottom quarter negative, the rest mixed. */
export function ratingLabel(stars, scale = 5) {
  const position = (stars - 1) / (scale - 1);
  return position >= 0.75 ? 'positive' : position <= 0.25 ? 'negative' : 'mixed';
}

/** Each listed word found, with the side it counts for once negation is applied. */
export function listedWords(text) {
  // Accents and invisible characters go, so "decu" matches its accented spelling.
  const plain = text.toLowerCase().normalize('NFD').replace(/[\p{Mn}\p{Cf}]/gu, '');
  const words = plain.replace(/n['’]t(?![a-z])/g, ' not').match(/[a-z]+|[.!?;,:\n]/g) ?? [];
  const found = [];
  words.forEach((word, i) => {
    if (!POSITIVE.has(word) && !NEGATIVE.has(word)) return;
    const [before, after] = [words[i - 1] ?? '', words[i + 1] ?? ''];
    // "bon de commande", "bien reçu", "bien trop", "the content" judge nothing.
    const idle = word === 'bien' && ['recu', 'arrive', 'trop', 'que'].includes(after);
    if (idle || (word === 'bon' && after === 'de') || (word === 'content' && before === 'the')) return;
    let negated = false, window = words.slice(Math.max(0, i - 3), i);
    for (const previous of [...window].reverse()) {
      if (BREAKS.has(previous)) break;
      // "jamais été aussi satisfait" is praise.
      negated ||= NEGATORS.has(previous) && !(previous === 'jamais' && window.includes('aussi'));
    }
    // "pas terrible" is a French idiom for "not good".
    const positive = POSITIVE.has(word) !== negated && !(word === 'terrible' && before === 'pas');
    found.push([word, positive ? 'positive' : 'negative']);
  });
  return found;
}

/**
 * Return label ('positive', 'negative', 'mixed' or 'unknown'), source ('stars',
 * 'words' or null), the listed words found, review (true when a person should
 * read it), reason, and skipped (what was not used, or null).
 */
export function readReview(text, stars = null, scale = 5) {
  if (scale < 2) throw new RangeError('scale must be at least 2');
  const body = text ?? '';
  let [rating, skipped] = [stars ?? null, null];
  if (rating !== null) {
    if (typeof rating !== 'number' || Number.isNaN(rating)) {
      [rating, skipped] = [null, 'rating is not a number, not used'];
    } else if (rating < 1 || rating > scale) {
      [rating, skipped] = [null, 'rating outside the scale, not used'];
    }
  }
  // Counted in characters, as Python counts them.
  const tooLong = body.length > MAX_CHARS && [...body].length > MAX_CHARS;
  const words = tooLong ? [] : listedWords(body);
  const sides = new Set(words.map(([, side]) => side));
  const reading = sides.size === 2 ? 'mixed' : ([...sides][0] ?? 'unknown');

  let label, source, review, reason;
  if (rating !== null) {
    [label, source] = [ratingLabel(rating, scale), 'stars'];
    review = [label, reading].sort().join() === 'negative,positive';
    reason = review ? 'rating and listed words disagree' : 'rating given by the author';
    if (tooLong) skipped = 'text too long, words not checked';
  } else {
    [label, review] = [reading, reading === 'unknown'];
    source = reading === 'unknown' ? null : 'words';
    reason = WITHOUT_RATING[reading];
    if (tooLong) reason = 'no rating: text too long to read';
    else if (!body.trim()) reason = 'no rating and no text';
  }
  return { label, source, words, review, reason, skipped };
}
