/**
 * Which columns of a table hold personal data, told from the header and from the values.
 *
 * For each column: what the values show (email, phone, IBAN, French social security number,
 * payment card, IPv4 address), counted cell by cell, and what the header announces (those kinds,
 * and name, address, birth date, identity document, health). Values are searched inside the cell
 * too, so a free-text column counts. IBAN, card and social security number are read in the values
 * only when their check digits are right: a number that is masked, mistyped or cut short, or a
 * social security number from another country, is reported only if the header announces it.
 *
 * `header_only` lists the kinds the values are never searched for and the header did not
 * announce: for those, "nothing found" means "not looked at". So a column "Client" full of
 * names comes out empty, and so does a health remark in a comment column.
 *
 * Phone numbers are recognised when they start with 0, 00 or +: national numbers written
 * otherwise (North America, Spain, Italian mobiles) are missed, as is a number typed as a
 * number, which lost its leading zero.
 *
 * A shape is not proof, even when every cell counts: open the column. The phone test also takes
 * barcodes and padded references that start with 0, the card test some 16-digit order numbers,
 * the IPv4 test version numbers. Cards are looked for with 15 or
 * 16 digits, or 17 to 19 written without spaces. One of 14 digits is recognised only in groups of
 * 4, 6 and 4, because a French company number (SIRET) has the same length and check digit.
 */

const HEADERS = {
  name: 'nom|prenom|name|surname|firstname|lastname', email: 'email|e mail|mail|courriel',
  phone: 'tel|telephone|phone|cellphone|mobile|portable|gsm|fax', 'ip address': 'ip',
  'birth date': 'naissance|naiss|birth|birthdate|birthday|dob|anniversaire|ne (?:e )?le|nee le',
  address: 'adresse|address|rue|street|code postal|postal code|postcode|zip',
  iban: 'iban|rib|compte bancaire|bank account',
  'social security number': 'nir|nss|ssn|secu|securite sociale|social (?:security|insurance)|national insurance'
    + '|(?:n|no|num|numero) (?:ss|insee)',
  'payment card': 'carte (?:bancaire|bleue|de credit|de paiement)|(?:credit|debit|payment|bank) card|(?:n|no|num|numero) (?:de )?(?:carte(?= $)|cb)'
    + '|(?<!id )(?<!identity )(?<!loyalty )(?<!gift )card (?:number|no)',
  'identity document': 'passeport|passport|cni|(?:piece|carte) d identite|identity (?:document|card)|id card',
  health: 'sante|health|diagnostic|allergie|allergy|handicap|disability',
};
const HEADER_ONLY = ['name', 'address', 'birth date', 'identity document', 'health'];
const NOT_A_PERSON = 'produit|product|article|fichier|file';

// Searched in this order; what one pattern recognises is blanked for the next ones.
const PATTERNS = {
  email: /(?<![\p{L}\p{N}_.+-])[\p{L}\p{N}_.+-]+@[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+/gu,
  iban: /(?<![A-Za-z0-9])[A-Za-z]{2}\d{2}(?:[ -]?[A-Za-z0-9]{4}){2,7}(?:[ -]?[A-Za-z0-9]{1,3})?(?![A-Za-z0-9])/g,
  'social security number': /(?<![\p{L}\p{N}_])[1-478] ?\d\d ?\d\d ?(?:\d\d|2[ABab]) ?\d{3} ?\d{3} ?\d\d(?![\p{L}\p{N}_])/gu,
  'payment card': /(?<![\p{L}\p{N}_+])(?<!\d[.,])(?:(?:[456]\d|2[2-7]|35)(?:[ -]?\d){14}|[456]\d{16,18}|3[47](?:[ -]?\d){13}|3(?:0[0-59]|[689]\d)\d[ -]\d{6}[ -]\d{4})(?![\p{L}\p{N}_])/gu,
  // Not after a decimal separator, not a dotted or dashed date, not a decimal number such as 0.333333333.
  phone: /(?<![\p{L}\p{N}_+])(?<!\d[ .,\-])(?!\d\d[.\-]\d\d[.\-]\d{4}(?!\d))(?:(?:\+|00|0(?!\.\d+(?!\.?\d)))[ .\-]?[1-9](?:[ .\-]?\d){7,12}|0\d{2,3}\/\d{2,3}(?:[ .]?\d\d){2})(?![\p{L}\p{N}_])/gu,
  'ip address': /(?<![\p{L}\p{N}_.])(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\p{L}\p{N}_]|\.\d)/gu,
};

function ibanOk(found) {
  const code = found.toUpperCase().replace(/[ -]/g, '');
  const digits = [...code.slice(4) + code.slice(0, 4)].map((char) => parseInt(char, 36)).join('');
  return BigInt(digits) % 97n === 1n;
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
  const plain = String(header ?? '').normalize('NFKD').replace(/[\u0300-\u036f\u200b-\u200d\u2060\ufeff]/g, '');
  const spaced = plain.replace(/(?<=[a-z])(?=[A-Z])/g, ' ').toLowerCase();
  const words = ` ${(spaced.match(/[a-z]+/g) ?? []).join(' ')} `;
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
