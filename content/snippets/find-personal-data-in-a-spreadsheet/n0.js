/**
 * Which columns of a table hold personal data, told from the header and from the values.
 *
 * For each column: what the values show (email, phone, IBAN, French social security number,
 * payment card, IPv4 address), counted cell by cell, and what the header announces (name,
 * address, birth date, identity document, health). IBAN, card and social security number are
 * kept only when their check digits are right. Values are searched inside the cell too, so a
 * free-text column counts.
 *
 * `header_only` lists the kinds the values are never searched for and the header did not
 * announce: for those, "nothing found" means "not looked at". So a column "Client" full of
 * names comes out empty, and so does a health remark in a comment column.
 *
 * Phone numbers are recognised when they start with 0, 00 or +: national numbers written
 * otherwise (North America, Spain, Italian mobiles) are missed, as is a number typed as a
 * number, which lost its leading zero. The card and IPv4 tests also accept some order numbers
 * and version numbers: read the counts.
 */

const HEADERS = {
  name: 'nom|prenom|name|surname|firstname|lastname', email: 'email|e mail|mail|courriel',
  phone: 'tel|telephone|phone|mobile|portable|gsm', 'birth date': 'naissance|naiss|birth|birthdate|dob',
  address: 'adresse|address|rue|street|code postal|postcode|zip', iban: 'iban',
  'social security number': 'nir|securite sociale|secu|ssn', 'payment card': 'carte bancaire|card number',
  'identity document': 'passeport|passport|cni', 'ip address': 'ip',
  health: 'sante|health|diagnostic|allergie|allergy|handicap|disability',
};
const HEADER_ONLY = ['name', 'address', 'birth date', 'identity document', 'health'];
const NOT_A_PERSON = 'produit|product|article|fichier|file';

// Searched in this order; what one pattern recognises is blanked for the next ones.
const PATTERNS = {
  email: /(?<![\p{L}\p{N}_.+-])[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+/gu,
  iban: /(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?:[ -]?[A-Za-z0-9]{4}){2,7}(?:[ -]?[A-Za-z0-9]{1,3})?(?![A-Za-z0-9])/g,
  'social security number': /(?<![\p{L}\p{N}_])[1-478] ?\d\d ?\d\d ?(?:\d\d|2[ABab]) ?\d{3} ?\d{3} ?\d\d(?![\p{L}\p{N}_])/gu,
  'payment card': /(?<![\p{L}\p{N}_+])[2-6](?:[ -]?\d){12,18}(?![\p{L}\p{N}_])/gu,
  phone: /(?<![\p{L}\p{N}_+])(?<!\d[ .\-])(?:(?:\+|00|0)[ .\-]?[1-9](?:[ .\-]?\d){7,12}|0\d{2,3}\/\d{2,3}(?:[ .]?\d\d){2})(?![\p{L}\p{N}_])/gu,
  'ip address': /(?<![\p{L}\p{N}_.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\p{L}\p{N}_]|\.\d)/gu,
};

function ibanOk(found) {
  const code = found.toUpperCase().replace(/[ -]/g, '');
  let rest = 0;
  for (const char of code.slice(4) + code.slice(0, 4)) {
    rest = (rest * (parseInt(char, 36) > 9 ? 100 : 10) + parseInt(char, 36)) % 97;
  }
  return rest === 1;
}

function cardOk(found) {
  const digits = [...found.replace(/\D/g, '')].reverse().map(Number);
  return digits.reduce((sum, d, i) => sum + (i % 2 ? (d > 4 ? 2 * d - 9 : 2 * d) : d), 0) % 10 === 0;
}

function nirOk(found) {
  const code = found.toUpperCase().replaceAll(' ', '').replace('2A', '19').replace('2B', '18');
  return 97 - (Number(code.slice(0, 13)) % 97) === Number(code.slice(13));
}

const CHECKS = { iban: ibanOk, 'payment card': cardOk, 'social security number': nirOk };

/** The kinds of data a column header announces. */
export function headerKinds(header) {
  const spaced = String(header ?? '').replace(/(?<=[a-z])(?=[A-Z])/g, ' ');
  const plain = spaced.normalize('NFKD').replace(/[^\u0000-\u007f]/g, '').toLowerCase();
  const words = ` ${(plain.match(/[a-z]+/g) ?? []).join(' ')} `;
  const has = (names) => new RegExp(` (?:${names})s? `).test(words);
  const kinds = new Set(Object.keys(HEADERS).filter((kind) => has(HEADERS[kind])));
  if (has(NOT_A_PERSON)) kinds.delete('name');
  if (kinds.has('email') || kinds.has('ip address')) kinds.delete('address');
  return Object.keys(HEADERS).filter((kind) => kinds.has(kind));
}

/** The kinds of data found inside one cell. */
export function valueKinds(cell) {
  let text = String(cell ?? '')
    .normalize('NFKC')
    .replace(/[\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/[\u2010-\u2015]/g, '-')
    .replace(/ ?\(0\) ?/g, ' '); // +33 (0)6 ... is one number
  const found = new Set();
  for (const [kind, pattern] of Object.entries(PATTERNS)) {
    text = text.replace(pattern, (match) => {
      if (!(CHECKS[kind]?.(match) ?? true)) return match;
      found.add(kind);
      return ' | ';
    });
  }
  return found;
}

/** One report per column: {column, filled, findings, header_only}. */
export function scanTable(headers, rows) {
  return headers.map((header, index) => {
    const cells = rows.map((row) => row[index]).filter((cell) => String(cell ?? '').trim());
    const seen = cells.map(valueKinds);
    const counts = Object.fromEntries(Object.keys(PATTERNS).map((k) => [k, seen.filter((s) => s.has(k)).length]));
    const findings = Object.entries(counts).filter(([, n]) => n).map(([kind, n]) => ({ kind, source: 'values', cells: n }));
    const announced = headerKinds(header);
    findings.push(...announced.filter((k) => !counts[k]).map((kind) => ({ kind, source: 'header', cells: 0 })));
    const unseen = HEADER_ONLY.filter((kind) => !announced.includes(kind));
    return { column: header, filled: cells.length, findings, header_only: unseen };
  });
}
