/**
 * Read a CV: contact details by pattern, everything else under its own heading.
 *
 * Rung N0. No model, no service, and no opinion: this reads what the page says
 * and neither scores, ranks nor sorts anybody.
 *
 * A CV has no format, but it has headings, and the headings carry the layout.
 * Text is cut into runs with their position; a sidebar counts as a column when
 * its headings start on the same vertical and few runs cross it, so a heading
 * that is merely centred opens none. Each run then goes under the last heading
 * above it in its own column. `pdftotext -layout` prints the sidebar and the main
 * text on the same lines instead. Two columns that begin under a full-width part
 * are not told apart: that is the breaking point of this entry.
 *
 * A heading is known by its words, in French or English. Once two of them share
 * a font, a size and a case that the body does not use, a line on its own in that
 * style is a heading too, whatever it says: "Mes engagements" closes the skills
 * section instead of being filed in it. Its kind is then `other`. Printed like
 * the body, it is not seen, and its lines stay in the section above. Job titles
 * printed like the headings each open a section of their own. Headings side by
 * side on one line give one section of kind `mixed`, a tab between the columns.
 *
 * What comes back is the text as written, line by line, a tab where the page
 * leaves a gap. Jobs are not split into title, employer and dates, and the name
 * is not guessed: it is among the lines of the `header` section, above the first
 * heading.
 *
 * A phone number with no country prefix is read in the `region` you pass, and
 * `assumed_region` says so: 01 97 is a valid start in France and in Benin. Every
 * contact names its section, because an address found under "Références" belongs
 * to somebody else. A line with an @ or eight digits that gave no contact goes to
 * `to_check`, and `not_found` lists the kinds that no heading announced.
 *
 * It reads PDF only, and raises on anything else: export a Word file to PDF
 * first. A link hidden behind a word or an icon is not returned, and hidden text
 * is read like the rest. A scanned page has no text, and `reason` says so. A
 * Europass PDF can carry its data as an attached XML file: when it is there, read
 * that instead. Reading the PDF takes nearly all the time: a dense CV of several
 * pages costs more than the class this entry gives, above all in Python.
 */
import { findPhoneNumbersInText as phonesIn } from 'libphonenumber-js/max';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

// Whole headings, once reduced to their letters: "Expérience :" is "experience".
const KINDS = {
  experience: /^((mes)?(experiences?|parcours|stages|emplois)(pro|professionnel(le)?s?)?(et)?(stages?)?(ans)?|(work|professional|relevant)experience|(employment|work|career)history|employment)$/,
  education: /^((mes)?(formations?|etudes|diplomes?|cursus)(academiques?|initiale|scolaires?|universitaires?)?(et|and)?(formations?|diplomes?|certifications?)?|parcours(scolaire|universitaire|deformation)|education(and)?(training|qualifications)?|qualifications|academicbackground)$/,
  skills: /^((mes|key|core|technical|soft|hard|domainesde)?(competences?|competencies|savoirfaire|savoiretre|skills)(techniques?|professionnelles?|cles|principales|informatiques?|transversales|linguistiques)?(et|and)?(outils|tools)?)$/,
  other: /^(contacts?|coordonnees|profile?|(professional)?summary|objective|personalstatement|apropos(demoi)?|aboutme|atouts|qualites|langues?(etrangeres)?(et)?(loisirs)?|languages?|centresdinterets?(et)?(loisirs)?|loisirs|hobbies|interests|references?|certifications?|projets|projects|benevolat|volunteer(ing|experience)|informationspersonnelles|personaldetails|permis)$/,
};
const EMAIL = /[\p{L}\p{N}_.+-]{1,64}@[\p{L}\p{N}_-]{1,63}(?:\.[\p{L}\p{N}_-]{1,63})+/gu;
// Eight digits in a row or more, on a line that carries no year.
const DIGITS = /^(?!.*\b(?:19|20)\d\d\b).*\d(?:[ .()-]{0,2}\d){7}/;
const [GAP, MARGIN, NEW_COLUMN] = [12, 5, 60]; // in points, a 72nd of an inch

/** The contacts and the sections of a CV; `region` is a country code such as "FR". */
export async function readResume(pdfBytes, region) {
  const pdf = await getDocument({ data: new Uint8Array(pdfBytes), isEvalSupported: false, verbosity: 0 }).promise;
  const read = async (_, i) => linesOf((await (await pdf.getPage(i + 1)).getTextContent()).items);
  const pages = await Promise.all(Array.from({ length: pdf.numPages }, read));
  const sections = sectionsOf(pages);
  const contacts = sections.flatMap(({ title, lines }) => lines.flatMap((line) => [
    ...(line.match(EMAIL) ?? []).map((value) => ({ kind: 'email', value, section: title, assumed_region: null })),
    ...phonesIn(line, region).map(({ number, startsAt }) => ({ kind: 'phone', value: number.number, section: title,
      assumed_region: /^\(?(\+|00)/.test(line.slice(startsAt)) ? null : region }))]));
  return { contacts, sections, reason: pages.flat().length ? null : 'no text in this file',
    to_check: sections.flatMap(({ lines }) => lines.filter((line) => line.replace(EMAIL, '').includes('@') || (DIGITS.test(line) && !phonesIn(line, region).length))),
    not_found: ['experience', 'education', 'skills'].filter((kind) => !sections.some((section) => section.kind === kind)) };
}

/** Lines of runs: the pieces of text on one baseline, glued together unless a wide gap parts them. */
function linesOf(items) {
  const lines = [];
  const pieces = items.filter((item) => item.str?.trim()).map(({ str, transform, width, height, fontName }) => (
    { text: str.normalize('NFKC'), x: transform[4], y: Math.round(transform[5]), end: transform[4] + width, font: `${fontName} ${height}` }));
  for (const piece of pieces.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = lines.at(-1)?.at(-1);
    const gap = piece.x - (last?.end ?? 0);
    if (last?.y !== piece.y) lines.push([piece]);
    else if (gap >= GAP) lines.at(-1).push(piece);
    else Object.assign(last, { end: piece.end, text: last.text + (gap > 1 ? ' ' : '') + piece.text });
  }
  return lines.map((line) => line.filter((run) => /[\p{L}\p{N}]/u.test(run.text)).map(label)).filter((line) => line.length);
}

/** The run, with its style and the kind of heading it is, if it is one. */
function label({ text, x, end, font }) {
  const kind = Object.keys(KINDS).find((name) => KINDS[name].test(text.normalize('NFKD').toLowerCase().replace(/[^a-z]/g, '')));
  return { text: text.replace(/\s+/g, ' ').trim(), x, end, kind, style: `${font} ${text === text.toUpperCase()}` };
}

/** The page, cut where headings begin a second column and hardly anything contradicts it. */
function columnsOf(page) {
  const body = page.slice(Math.max(0, page.findIndex((line) => line.some((run) => run.kind)))).flat();
  const starts = [body.reduce((least, run) => Math.min(least, run.x), Infinity)];
  for (const heading of body.filter((run) => run.kind).sort((a, b) => a.x - b.x)) {
    // An icon may push a heading in: the column begins where the text around it does.
    const x = body.reduce((least, run) => (run.x >= heading.x - NEW_COLUMN / 2 ? Math.min(least, run.x) : least), heading.x);
    const right = body.filter((run) => run.x >= x - MARGIN);
    const above = right.slice(0, right.findIndex((run) => run.kind));
    // Against it: text running across, and dates at the right margin, aligned with no heading.
    const against = [...body.filter((run) => run.x < x - MARGIN && run.end > x + MARGIN), ...above.filter((run) => run.x > x + MARGIN)];
    if (x - starts.at(-1) > NEW_COLUMN && against.length * 5 <= right.length) starts.push(x);
  }
  const place = (run) => Math.max(0, starts.findLastIndex((x) => x <= run.x + MARGIN));
  return starts.map((_, i) => page.map((line) => line.filter((run) => place(run) === i)).filter((part) => part.length));
}

function sectionsOf(pages) {
  const count = (style, onlyKnown) => pages.flat(2).filter((run) => run.style === style && (run.kind || !onlyKnown)).length;
  const known = [...new Set(pages.flat(2).filter((run) => run.kind).map((run) => run.style))];
  const styles = known.filter((style) => count(style, true) > 1 && count(style, true) * 3 >= count(style));
  const textOf = (runs) => runs.map((run) => run.text).join('\t');
  const sections = [{ kind: 'header', title: 'header', lines: [] }];
  for (const page of pages) {
    const carried = sections.at(-1); // a page may start in the middle of a section
    // The main column last: the one that holds the most text.
    for (const column of columnsOf(page).sort((a, b) => textOf(a.flat()).length - textOf(b.flat()).length)) {
      let section = carried;
      for (const line of column) {
        const titles = line.filter((run) => run.kind || (line.length === 1 && styles.includes(run.style)));
        const others = line.filter((run) => !titles.includes(run));
        const kind = titles.length > 1 ? 'mixed' : titles[0]?.kind ?? 'other';
        if (titles.length) sections.push(section = { kind, title: textOf(titles), lines: [] });
        if (others.length) section.lines.push(textOf(others));
      }
    }
  }
  return sections;
}
