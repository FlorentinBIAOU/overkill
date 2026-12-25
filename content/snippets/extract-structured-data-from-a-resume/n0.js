/**
 * Read a CV: contact details by pattern, everything else under its own heading.
 *
 * Rung N0. No model, no service, and no opinion: this reads what the page says
 * and neither scores, ranks nor sorts anybody.
 *
 * A CV has no format, but it has headings, and the headings carry the layout. Text
 * is cut into runs with their position; a sidebar counts as a column when its
 * headings start on the same vertical and few runs cross it, so a heading that is
 * merely centred opens none. Headings centred inside each of two columns hide the
 * columns: their lines get mixed, with no warning. Each run then goes under the last
 * heading above it in its own column. `pdftotext -layout` prints the sidebar and the
 * main text on the same lines instead. Two columns that begin under a full-width
 * part are not told apart: that is the breaking point of this entry.
 *
 * A heading is known by its words, in French or English, and by its look: a font, a
 * size and a case. When known words have a look that is not that of the text, only
 * that look makes a heading: "Formation" in a list of skills stays there, and a real
 * heading printed like the text is missed, its lines left in the section above. A
 * line on its own in that look is a heading too, whatever it says: "Mes engagements"
 * closes the skills section instead of being filed in it, and its kind is `other`.
 * So each job title printed like the headings, alone on its line, opens a section of
 * its own, however many there are. A line that starts with a bullet does not, nor
 * "SAP" when only capitals set the headings apart; "POWER BI", longer than five
 * characters, does.
 *
 * A smaller line belongs to the larger heading above it. A job title in bold stays
 * in the experience, and so does a label such as "Compétences :" or "Projets" under
 * a job, when it ends with a colon, is written twice, shares its look with other
 * lines, or comes before a larger heading. Two labels are still taken for headings:
 * one printed exactly like the headings, unless it is written twice with a colon the
 * headings lack; and one with no colon, written once, with no larger heading further
 * down. The jobs that follow then leave `experience` for the kind the label names,
 * and nothing warns of it: read `sections` in order to find them. Two known words in
 * a short list set in a size of its own open sections as well. A heading in the look
 * of the job titles, under a larger one or under two of about its size, is missed.
 *
 * When no look stands out, as in a CV of one font, or one where job titles hold as
 * much as its text does, only the words tell: "Formation" alone on a line opens a
 * section even in a list of skills, unless a bullet or a dash is set right against
 * it, and "Mes engagements" is filed in the section above. Headings side by side on
 * one line give one section of kind `mixed`, a tab between the columns.
 *
 * What comes back is the text as written, line by line, a tab where the page leaves
 * a gap. A date set more than three points above or below its job comes out on a
 * line of its own. Letters spread out for effect may keep their spaces, in
 * JavaScript. Jobs are not split into title, employer and dates, and the name is not
 * guessed: it is among the lines of the `header` section, above the first heading.
 *
 * A phone number with no country prefix is read in the `region` you pass, and
 * `assumed_region` says so: 01 97 is a valid start in France and in Benin. Every
 * contact names its section, because an address found under "Références" belongs
 * to somebody else. Dates are set aside first: 2019 – 2022 is never a phone number,
 * even where one could be written that way. Any other figure shaped like a number of
 * the region is returned as one: "ISO 9001 2015" is, in Tunisia. The Python and
 * JavaScript libraries do not draw that line at the same place: "12 000 000" is a
 * number in Austria for the second only.
 *
 * A line goes to `to_check` when an @ or eight digits in a row are left on it once
 * its dates and its contacts are taken out; spaces, dots, dashes, slashes and
 * brackets do not break the row. An old Benin number of eight digits ends up there.
 * `not_found` lists the kinds that no heading announced.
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
// Dates are set aside before looking for numbers: 09/2019, 12 03 1995, 2019-09-01, 2019–20, two years side by side, a year alone.
const [DAY, YEAR] = ['[0-3]?[0-9][ /.\\-]', '(?:19|20)[0-9]{2}'];
const DATES = new RegExp(String.raw`(?<![\p{Nd}+])(?:(?:${DAY}${DAY}|[01]?[0-9][/.\-]|${YEAR}[^\p{L}\p{N}_+]{1,5}(?:${DAY}){0,2})${YEAR}|${YEAR}[/–—\-][0-9]{2}(?:-[0-9]{2})?|(?<!\p{Nd}[ .\-])${YEAR}(?![ .\-]?\p{Nd}))(?!\p{Nd})`, 'gu');
const [SAME_LINE, GAP, MARGIN, NEW_COLUMN] = [3, 12, 5, 60]; // in points, a 72nd of an inch

/** The contacts and the sections of a CV; `region` is a country code such as "FR". */
export async function readResume(pdfBytes, region) {
  const pdf = await getDocument({ data: new Uint8Array(pdfBytes), isEvalSupported: false, verbosity: 0 }).promise;
  const [contacts, to_check, sections] = [[], [], sectionsOf(await Promise.all(Array.from({ length: pdf.numPages }, async (_, i) => linesOf((await (await pdf.getPage(i + 1)).getTextContent()).items))))];
  for (const [section, line] of sections.flatMap(({ title, lines }) => [title, ...lines].map((text) => [title, text]))) {
    const text = line.replace(EMAIL, '|').replace(DATES, '|');
    const phones = phonesIn(text, region);
    contacts.push(...(line.match(EMAIL) ?? []).map((value) => ({ kind: 'email', value, section, assumed_region: null })),
      ...phones.map(({ number, startsAt }) => ({ kind: 'phone', value: number.number, section, assumed_region: /^\(?(\+|00)/.test(text.slice(startsAt)) ? null : region })));
    if (/@|\p{Nd}(?:[ .()/\-]{0,2}\p{Nd}){7}/u.test(phones.reduceRight((left, { startsAt, endsAt }) => `${left.slice(0, startsAt)}|${left.slice(endsAt)}`, text))) to_check.push(line);
  }
  return { contacts, sections, to_check, reason: sections[1] || sections[0].lines.length ? null : 'no text in this file',
    not_found: ['experience', 'education', 'skills'].filter((kind) => !sections.some((section) => section.kind === kind)) };
}

/** Lines of runs: the pieces of text at one height, glued together unless a wide gap parts them. */
function linesOf(items) {
  const [lines, pieces] = [[], items.filter((item) => item.str?.trim()).map(({ str, transform, width, height, fontName }) => ({ text: str.normalize('NFKC'), x: transform[4], y: transform[5], end: transform[4] + width, size: +height.toFixed(1), font: fontName })).sort((a, b) => b.y - a.y)];
  // A larger heading beside its text sits a little lower: each piece is compared to the one before, and the line takes the height of its first.
  pieces.reduce(([before, y], piece) => { const next = [piece.y, before - piece.y > SAME_LINE ? piece.y : y]; [, piece.y] = next; return next; }, [Infinity]);
  for (const piece of pieces.sort((a, b) => b.y - a.y || a.x - b.x)) {
    const last = lines.at(-1)?.at(-1);
    if (last?.y !== piece.y) lines.push([piece]);
    else if (piece.x - last.end >= GAP) lines.at(-1).push(piece);
    else Object.assign(last, { end: piece.end, text: last.text + (piece.x - last.end > 1 ? ' ' : '') + piece.text });
  }
  return lines.map((line) => line.filter((run) => /[\p{L}\p{N}]/u.test(run.text)).map(label)).filter((line) => line.length);
}

/** The run, with its style and the kind of heading it is, if it is one. */
const label = ({ text, x, end, font, size, caps = text === text.toUpperCase() && text !== text.toLowerCase() }) => ({
  text: text.replace(/\s+/g, ' ').trim(), x, end, size, font: `${font} ${size}`, style: `${font} ${size} ${caps}`, rank: size + 0.1 * caps, item: '•‣▪◦●·*–—-\u{f0b7}\u{f0a7}'.includes(text.trim()[0]) || !/\p{L}/u.test(text),
  kind: Object.keys(KINDS).find((name) => KINDS[name].test(text.normalize('NFKD').toLowerCase().replace(/[^a-z]/g, ''))) });

/** The page, cut where headings begin a second column and hardly anything contradicts it. */
function columnsOf(page) {
  const body = page.slice(Math.max(0, page.findIndex((line) => line.some((run) => run.kind)))).flat();
  const starts = [body.reduce((least, run) => Math.min(least, run.x), Infinity)];
  for (const heading of body.filter((run) => run.kind).sort((a, b) => a.x - b.x)) {
    // An icon may push a heading in: the column begins where the text around it does.
    const x = body.reduce((least, run) => (run.x >= heading.x - NEW_COLUMN / 2 ? Math.min(least, run.x) : least), heading.x);
    const right = body.filter((run) => run.x >= x - MARGIN);
    // Against it: text running across, and dates at the right margin, aligned with no heading.
    const against = [...body.filter((run) => run.x < x - MARGIN && run.end > x + MARGIN), ...right.slice(0, right.findIndex((run) => run.kind)).filter((run) => run.x > x + MARGIN)];
    // Text must begin there too, or the heading is only centred.
    if (x - starts.at(-1) > NEW_COLUMN && against.length * 5 <= right.length && right.some((run) => !run.kind && run.x <= x + NEW_COLUMN / 2)) starts.push(x);
  }
  // The column of a run: how many later columns begin at its left. The main one last: it holds the most text.
  return starts.map((_, i) => page.map((line) => line.filter((run) => starts.slice(1).filter((x) => x <= run.x + MARGIN).length === i)).filter((part) => part.length)).sort((a, b) => textOf(a.flat(), '').length - textOf(b.flat(), '').length);
}

const textOf = (runs, gap = '\t') => runs.map((run) => run.text).join(gap);

function sectionsOf(pages) {
  const [runs, main, sections] = [pages.flat(2), [], [{ kind: 'header', title: 'header', lines: [] }]];
  const [known, plain] = [true, false].map((titled) => runs.filter((run) => Boolean(run.kind) === titled));
  const count = (list, style) => list.filter((run) => run.style === style).length;
  // The looks that most of the letters or most of the lines have, or nearly: that of the text is the smallest, once those that hold many headings are out.
  const distinct = [...new Map(plain.map((run) => [run.style, run])).values()];
  const most = [({ style }) => textOf(plain.filter((run) => run.style === style), '').length, ({ style }) => count(plain, style)].flatMap((size) => distinct.filter((look) => size(look) >= 0.8 * Math.max(...distinct.map(size))));
  const [text = {}] = [...most].sort((a, b) => (count(known, a.style) * 4 > count(plain, a.style)) - (count(known, b.style) * 4 > count(plain, b.style)) || a.rank - b.rank);
  const sure = known.filter(({ style }) => most.every((look) => look.style !== style) && count(known, style) >= count(plain, style));
  const looks = new Set(known.filter(({ style, item }) => !item && !(sure.length ? [text] : most).some((look) => look.style === style) && (sure.length || count(known, style) > count(known, text.style))).map((run) => run.style));
  // "Formation" in a list of skills is no heading.
  runs.forEach((run, at) => Object.assign(run, { at, kind: (looks.size ? looks.has(run.style) : !run.item) ? run.kind : undefined }));
  // Whether a run is a heading, not a job title or a label in bold that belongs to the larger heading above.
  const titled = (run, alone, above) => {
    const [n, others, colon, twice] = [count(known, run.style), count(plain, run.style), run.text.endsWith(':'), runs.filter((other) => other.text === run.text && other.rank >= run.rank).length > 1];
    const larger = above.filter((head) => head.rank > run.rank - (head.style !== run.style ? (others > n && above.length >= n && 1.6) : 0.05 * (twice && colon && !head.text.endsWith(':'))));
    // Up to 1.6 for a list set a little larger than its heading. A label: other lines share its look, it is written twice or ends with a colon, or it stands in the experience, no larger than the text, before a larger heading.
    return !(larger.length && (!run.kind || (others > n && larger.at(-1).kind !== 'other') || twice || colon || (larger.at(-1).kind === 'experience' && run.size <= text.size && runs.some((head) => head.kind && head.at > run.at && head.rank > run.rank && Math.abs(head.x - run.x) < NEW_COLUMN))))
      && (run.kind || (alone && looks.has(run.style) && !run.item && (run.text.length > 5 || run.font !== text.font)));
  };
  // Each column starts in the section the page before ended in.
  for (const page of pages) for (let [section, column, above] of columnsOf(page).map((lines, i, all) => [sections.at(-1), lines, i === all.length - 1 ? main : []])) for (const line of column) {
    const titles = line.filter((run) => titled(run, line.length === 1, above));
    above.push(...titles);
    if (titles.length) sections.push(section = { kind: titles.length > 1 ? 'mixed' : titles[0].kind ?? 'other', title: textOf(titles), lines: [] });
    if (titles.length < line.length) section.lines.push(textOf(line.filter((run) => !titles.includes(run))));
  }
  return sections;
}
