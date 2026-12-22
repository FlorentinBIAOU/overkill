/**
 * List the text of a PDF that a program reads and a reader cannot see.
 *
 * Rung N0. Text extraction takes everything a file holds: the white sentence at
 * the bottom of a page, the line set in a tenth of a point, the paragraph placed
 * beside the sheet. The reader sees none of it; the model you feed reads it all.
 *
 * Judging by the declared colour goes wrong both ways: white on a blue table
 * header is ordinary, and near-white on white is not. So the page is drawn, and
 * each word is looked for where the file says it stands. Letters change the colour
 * along the line of writing. Where nothing does, nobody can read them, whatever the
 * trick was: colour, transparency, a hidden layer, a white rectangle on top, a white
 * sentence with a rule drawn through it. The invisible text laid over a scan passes,
 * because the scan itself puts ink there.
 *
 * Near-white stops at a tenth: on white paper, a grey of 0.91 is reported, while a
 * grey of 0.90 and a yellow of (1, 1, 0.88) pass, faint as they are.
 *
 * A DOCX has no page until a word processor lays it out. Export it to PDF and give
 * both files: the export keeps white and tiny text, but drops the text marked as
 * hidden. That mark is what is looked for in the DOCX, on the text itself: one set
 * through a named style is not seen. `checked` stays false for a DOCX, since the
 * rest of the answer is in its export.
 *
 * pdf.js does not say what the text beyond the edge is, only that some was drawn:
 * the finding gives its number of letters, where the Python gives the text.
 *
 * Not seen: text covered by anything busier than a straight rule or a flat shape (a
 * photograph, hatching, other text), the words of an image, and in a DOCX the
 * comments and alternative text.
 *
 * pdf.js places letters less exactly than the Python does: a white sentence set
 * letter by letter with spaces, under a rule, is not seen here.
 *
 * A finding is not an accusation: figures in honest papers carry white labels.
 * Show it to a person, and never read `checked: false` as a clean file.
 */
import { strFromU8, unzipSync } from 'fflate';

const MIN_CONTRAST = 24; // out of 255, on the channel that differs most
const MIN_CHANGING = 0.2; // share of a word's height; in Latin print, letters change a third of it or more
const MIN_POINTS = 2; // figures in real papers go down to a little over two points
const MAX_PAGES = 200;
// Fonts and character maps a PDF may count on without embedding them. The path
// starts from the directory Node runs in; if it is wrong, whole pages are reported.
// The drawing itself goes through @napi-rs/canvas, an optional dependency of pdf.js.
const PDFJS = 'node_modules/pdfjs-dist/';

// Zero-width and direction marks, variation selectors, tag characters. One is
// ordinary and an emoji flag takes six; eight in a row spell something.
const UNSEEN = /[\u{200b}-\u{200f}\u{202a}-\u{202e}\u{2060}-\u{206f}\u{fe00}-\u{fe0f}\u{feff}\u{e0000}-\u{e01ef}]{8,}/u;
// Tag characters are ASCII moved up by 0xE0000: move them back.
const reveal = (text) => text.replace(/[\u{e0020}-\u{e007e}]/gu, (tag) => String.fromCodePoint(tag.codePointAt(0) - 0xe0000));
const letters = (text) => text.match(/[\p{L}\p{N}]/gu)?.length ?? 0;

/** `findings` says where, why and what; `reason`, what kept the file from being `checked`. */
export async function findHiddenText(data) {
  const isPdf = new TextDecoder('latin1').decode(data.subarray(0, 1024)).includes('%PDF-');
  try {
    const pieces = isPdf ? await pdfWords(data) : docxRuns(data);
    for (const piece of pieces) piece.why ??= UNSEEN.test(piece.text) ? 'characters that draw nothing' : null;
    const findings = Object.values(Object.groupBy(pieces.filter((piece) => piece.why), ({ where, why }) => where + why))
      .map((group) => ({ ...group[0], text: group.map((piece) => reveal(piece.text)).join('').trim() }))
      .filter(({ text }) => letters(text) >= 4 || UNSEEN.test(text)); // below, a stray dot or a ruled line
    return { checked: isPdf, findings, reason: isPdf ? null : 'size, colour and position are not looked at in a DOCX: check its PDF export too' };
  } catch (error) {
    return { checked: false, findings: [], reason: `this file could not be read: ${error.message}` };
  }
}

async function pdfWords(data) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const fonts = { standardFontDataUrl: `${PDFJS}standard_fonts/`, cMapUrl: `${PDFJS}cmaps/`, verbosity: 0 };
  const document = await getDocument({ data: new Uint8Array(data), isEvalSupported: false, ...fonts }).promise;
  const total = document.numPages;
  if (!total || total > MAX_PAGES) throw new Error(`it has ${total} pages, and one to ${MAX_PAGES} can be looked at`);
  const pieces = [];
  for (let number = 1; number <= total; number += 1) {
    const [page, where] = [await document.getPage(number), `page ${number}`];
    // Two pixels a point; fewer on a poster, whose bitmap would not fit.
    const viewport = page.getViewport({ scale: Math.min(2, 4000 / Math.max(...page.view)) });
    const { context } = document.canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvasContext: context, viewport }).promise;
    const { items } = await page.getTextContent({ disableNormalization: true });
    // pdf.js leaves out the text that starts beyond the edge; its drawing orders still hold it.
    const drawn = (await page.getOperatorList()).argsArray.flat(2).filter((glyph) => glyph?.unicode?.trim()).length;
    const left = drawn - items.map((item) => item.str).join('').replace(/\s/g, '').length;
    if (left >= 4) pieces.push({ where, why: 'outside the page', text: `${left} letters` });
    for (const { str = '', width, transform: [a, b, c, d, x, y] } of items) {
      // pdf.js hands out stretches of a line: a word's place is a share of its stretch.
      const step = width / (Math.hypot(a, b) || 1) / str.length;
      const corner = (at, up) => viewport.convertToViewportPoint(x + a * step * at + c * up, y + b * step * at + d * up);
      // From the lowest a letter goes to the top of the tallest, as shares of its size.
      pieces.push(...[...str.matchAll(/\S+/g)].map(({ 0: word, index }) => ({ where, text: `${word} `,
        why: whyUnseen(context, corner(index, -0.2), corner(index + word.length, 0.8), Math.hypot(c, d), word) })));
    }
  }
  return pieces;
}

function whyUnseen(context, [x1, y1], [x2, y2], points, word) {
  const [left, top] = [Math.min(x1, x2), Math.min(y1, y2)].map((edge) => Math.max(0, Math.floor(edge)));
  const width = Math.min(context.canvas.width, Math.floor(Math.max(x1, x2)) + 1) - left;
  const height = Math.min(context.canvas.height, Math.floor(Math.max(y1, y2)) + 1) - top;
  if (width <= 0 || height <= 0) return 'outside the page';
  if (points < MIN_POINTS) return 'smaller than two points';
  // Follow the writing, one row of pixels at a time: letters change its colour, a
  // ruled line does not. A lone letter or a run of signs can be flat: whole box.
  const sideways = (x2 - x1) * (y2 - y1) > 0; // upright writing goes right and up
  const changes = (x, y, w, h) => context.getImageData(left + x, top + y, w, h).data.some((v, i, all) => Math.abs(v - all[i % 4]) >= MIN_CONTRAST);
  const rows = Array.from({ length: sideways ? width : height }, (_, at) => (sideways ? changes(at, 0, 1, height) : changes(0, at, width, 1)));
  const seen = letters(word) > Math.max(1, word.length / 2)
    ? rows.filter(Boolean).length >= rows.length * MIN_CHANGING : changes(0, 0, width, height);
  return seen ? null : 'no contrast where this text stands';
}

function docxRuns(data) {
  const parts = unzipSync(data, { filter: ({ name, originalSize }) => {
    if (originalSize > 50_000_000) throw new Error('one part unpacks to more than fifty million bytes');
    return /^word\/\w+\.xml$/.test(name);
  } });
  const texts = Object.entries(parts).map(([name, bytes]) => [name, strFromU8(bytes).split('</w:p>')]);
  if (!texts.some(([, xml]) => xml[0].includes('<w:document'))) throw new Error('no Word document inside');
  return texts.flatMap(([name, xml]) => xml.flatMap((paragraph, at) => paragraph.split('</w:r>').map((chunk) => {
    const run = chunk.split(/<w:r[ >]/).at(-1); // leaves out the look of the paragraph mark
    const text = [...run.matchAll(/<w:t(?: [^<>]*)?>([^<]*)/g)].map((found) => found[1]).join('')
      .replace(/&#(x?)(\w+);/g, (_, hex, code) => String.fromCodePoint(parseInt(code, hex ? 16 : 10)))
      .replace(/&(amp|lt|gt|quot|apos);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[name]);
    return { where: `${name}, paragraph ${at + 1}`, why: /<w:vanish(?: w:val="(?:1|true|on)")? ?\/>/.test(run) ? 'marked as hidden' : null, text };
  })));
}
