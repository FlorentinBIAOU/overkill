/**
 * Compare the licence each library declares with the list your team accepted.
 *
 * Rung N0. The declared text is read as an SPDX licence expression: "A OR B" passes
 * when one side passes, "A AND B" when both do, AND binds before OR, and
 * identifiers are matched whatever their case. "X WITH Y" and "X+" pass only if
 * written that way in your list: what an exception or "or later" allows is for
 * whoever writes the list. Nothing here says what a licence permits or requires.
 *
 * Each library that does not pass is listed with one reason: no licence found, a
 * text that is not an SPDX expression ("Apache 2.0", "SEE LICENSE IN LICENSE", or
 * "MIT Or ISC", since operators are all capitals or all lower case), or an
 * expression your list does not satisfy. A bare name such as "BSD" reads as an
 * identifier and is refused unless you list it.
 *
 * An `aliases` table, written by you, turns what you have checked into an
 * expression; nothing is guessed. A key is a wording ("MIT License"), or a library
 * and its version ("numpy@2.3.4") for those that declare a whole licence text. The
 * second kind only serves when the declaration cannot be read as an expression, and
 * the next version comes back for review. An absent licence stays flagged whatever
 * the table says. The report puts the declared text on one line and cuts it after 80
 * characters, with "…" at the end: that cut text is no use as a key.
 *
 * When a Python package carries both a License field and licence classifiers, only
 * the field is read, even if they disagree.
 *
 * Only the declaration is read, never the files: code shipped inside a library
 * under other terms passes unseen. An expression longer than 200 characters is not
 * read. There is no way to except one library whose declared expression your list
 * does not satisfy. For an npm project, licensee does this check ready-made.
 */
const MAX_LENGTH = 200;
const TOKEN = /\(|\)|[^\s()]+/g;
const IDENTIFIER = /^(DocumentRef-[a-z0-9.-]+:)?[a-z0-9.-]+\+?$/i;
const NOTHING = new Set(['', 'unknown', 'none', 'noassertion']);
const NOT_SPDX = Symbol('not an SPDX expression');

/** true or false for an SPDX expression, null when the text is not one. */
export function evaluate(expression, accepted) {
  if (expression.length > MAX_LENGTH) return null;
  const tokens = expression.match(TOKEN) ?? [];
  const take = (...words) => (words.includes(tokens[0]) ? tokens.shift() : undefined);

  const identifier = () => {
    const word = tokens.shift() ?? '';
    if (['and', 'or', 'with'].includes(word.toLowerCase()) || !IDENTIFIER.test(word)) throw NOT_SPDX;
    return word.toLowerCase();
  };
  const term = () => {
    if (take('(')) {
      const value = choice();
      if (!take(')')) throw NOT_SPDX;
      return value;
    }
    let name = identifier();
    if (take('WITH', 'with')) name += ` with ${identifier()}`;
    return accepted.has(name);
  };
  const both = () => {
    let value = term();
    while (take('AND', 'and')) value = term() && value; // the right side is always read
    return value;
  };
  const choice = () => {
    let value = both();
    while (take('OR', 'or')) value = both() || value;
    return value;
  };

  try {
    const value = choice();
    return tokens.length ? null : value;
  } catch (error) {
    if (error !== NOT_SPDX) throw error;
    return null;
  }
}

/** What each library of an npm package-lock.json (version 2 or 3) declares. */
export function readLock(text) {
  const entries = Object.entries(JSON.parse(text.replace(/^\uFEFF/, '')).packages ?? {});
  // "" is the project itself, a link points to a folder listed on its own line.
  return entries.filter(([path, entry]) => path && !entry.link).map(([path, entry]) => ({
    name: entry.name ?? path.split('node_modules/').pop(),
    version: entry.version,
    licence: entry.license,
  }));
}

/** The text on one line, without byte order mark, so that two copies match. */
const clean = (text) => String(text || '').replace(/\u{feff}/gu, '').trim().split(/\s+/).join(' ');

export function checkLicences(packages, accepted, aliases = {}) {
  const list = new Set([...accepted].map((entry) => clean(entry).toLowerCase()));
  const known = new Map(Object.entries(aliases).map(([key, value]) => [clean(key).toLowerCase(), value]));
  const flagged = [];
  for (const { name, version, licence } of packages) {
    const declared = clean(licence);
    // When it cannot be read: was this very version checked by hand?
    const verdict = evaluate(known.get(declared.toLowerCase()) ?? declared, list)
      ?? evaluate(known.get(clean(`${name}@${version}`).toLowerCase()) ?? '', list);
    let reason;
    if (NOTHING.has(declared.toLowerCase())) reason = 'no-licence-found';
    else if (verdict === null) reason = 'not-an-spdx-expression';
    else if (!verdict) reason = 'not-in-the-accepted-list';
    else continue;
    const letters = [...declared];
    const shown = letters.length > 80 ? `${letters.slice(0, 80).join('')}…` : declared;
    flagged.push({ name, version, licence: shown, reason });
  }
  const decision = flagged.length ? 'to-review' : packages.length ? 'all-accepted' : 'nothing-checked';
  return { decision, checked: packages.length, flagged };
}
