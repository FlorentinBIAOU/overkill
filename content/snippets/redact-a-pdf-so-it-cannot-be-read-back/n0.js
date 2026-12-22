/**
 * Redact a PDF by handing back pictures of its pages, with the words painted out.
 *
 * A black rectangle drawn in a PDF editor is one more object on top of the page:
 * the words stay underneath, and copy and paste brings them back. Here each page
 * is rendered to pixels, the pixels of every match are overwritten, and a new
 * file is built from those pixels alone. Text, metadata, comments, attachments
 * and earlier versions are not cleaned up: they are never copied.
 *
 * The search compares letters and digits only, so that case, accents, spaces and
 * line breaks do not hide a name. It also matches inside words: "Eve" blacks out
 * part of "development". It covers too much rather than too little, and "masked"
 * gives the count for each term.
 *
 * Read the report before you send the file. "missing" lists the terms found
 * nowhere. "lookAt" lists the pages that draw an image or hold no text: a name
 * inside a scan or a signature is not text, and nothing here can see it.
 *
 * What you give up: the result can no longer be searched, copied or read aloud
 * by a screen reader, and a comment or form field with no drawing of its own is
 * left out. What still shows: the width of a box hints at the length of what it
 * hides.
 */
import { PDFiumModule } from '@hyzyla/pdfium';

const SCALE = 150 / 72; // 150 pixels per inch
const MARGIN = 1; // points around each letter, for its blurred edge
const MAX_PAGES = 100;
const MAX_PIXELS = 10_000_000; // a larger page is rendered with less detail

/** The document cannot be redacted, and nothing was produced. */
export class RedactionError extends Error {}

/** Letters and digits only, lower case, no accents, ligatures split. */
const fold = (text) => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');

/** Every match on a page, as the indexes of its letters. */
function find(lib, textpage, term) {
  const letters = Array.from({ length: lib._FPDFText_CountChars(textpage) },
    (_, i) => fold(String.fromCodePoint(lib._FPDFText_GetUnicode(textpage, i))) || ' ');
  const index = letters.flatMap((group, i) => Array(group.length).fill(i));
  // Up to three spaces or signs may stand between two letters.
  const matches = letters.join('').matchAll(new RegExp([...fold(term)].join(' {0,3}'), 'g'));
  return Array.from(matches, ({ 0: found, index: at }) => (
    index.slice(at, at + found.length).filter((_, k) => found[k] !== ' ')));
}

/** Black boxes on top of the letters. They only hide: the picture removes. */
function cover(lib, page, textpage, letters) {
  const at = lib._malloc(16);
  let [line, end] = [null, 0];
  for (const i of letters) {
    lib._FPDFText_GetLooseCharBox(textpage, i, at);
    let [left, top, right, bottom] = lib.HEAPF32.subarray(at / 4, at / 4 + 4);
    if (bottom === line) left = Math.min(left, end); // same line: cover the space in between
    [line, end] = [bottom, right];
    const box = lib._FPDFPageObj_CreateNewRect(left - MARGIN, bottom - MARGIN, right - left + 2 * MARGIN, top - bottom + 2 * MARGIN);
    lib._FPDFPath_SetDrawMode(box, 2, 0); // filled, and PDFium fills in black
    lib._FPDFPage_InsertObject(page, box);
  }
}

/** Is one of these objects an image (type 3), or a group (type 5) that holds one? */
const drawsImage = (lib, count, get) => Array.from({ length: count }, (_, i) => get(i)).some((object) => (
  lib._FPDFPageObj_GetType(object) === 3 || (lib._FPDFPageObj_GetType(object) === 5
    && drawsImage(lib, lib._FPDFFormObj_CountObjects(object), (i) => lib._FPDFFormObj_GetObject(object, i)))));

/** PDFium writes a file by calling a function with each block of bytes. */
function save(lib, pdf) {
  const [blocks, writer] = [[], lib._malloc(8)];
  lib.HEAP32.set([1, lib.addFunction((_, start, size) => blocks.push(lib.HEAPU8.slice(start, start + size)), 'iiii')], writer / 4);
  lib._FPDF_SaveAsCopy(pdf, writer, 0);
  return Buffer.concat(blocks);
}

export async function redact(data, terms) {
  if (!terms.length || !terms.every(fold)) throw new RedactionError('each term needs a letter or a digit');
  const lib = await PDFiumModule(); // one per document: its memory goes away with it
  lib._FPDF_InitLibrary();
  const start = lib._malloc(data.length);
  lib.HEAPU8.set(data, start);
  const source = lib._FPDF_LoadMemDocument(start, data.length, 0);
  if (!source) throw new RedactionError('not a PDF that opens without a password');
  const count = lib._FPDF_GetPageCount(source);
  if (count > MAX_PAGES) throw new RedactionError(`more than ${MAX_PAGES} pages: split the document`);
  const [target, masked, lookAt] = [lib._FPDF_CreateNewDocument(), Object.fromEntries(terms.map((term) => [term, 0])), []];
  for (let n = 0; n < count; n++) {
    // Comments and form fields become page content, so that they are searched.
    lib._FPDFPage_Flatten(lib._FPDF_LoadPage(source, n), 0);
    const page = lib._FPDF_LoadPage(source, n);
    const textpage = lib._FPDFText_LoadPage(page);
    const image = drawsImage(lib, lib._FPDFPage_CountObjects(page), (i) => lib._FPDFPage_GetObject(page, i));
    if (image || lib._FPDFText_CountChars(textpage) === 0) lookAt.push(n + 1);
    for (const term of new Set(terms)) {
      const matches = find(lib, textpage, term);
      matches.forEach((letters) => cover(lib, page, textpage, letters));
      masked[term] += matches.length;
    }
    const points = [lib._FPDF_GetPageWidthF(page), lib._FPDF_GetPageHeightF(page)];
    const scale = Math.min(SCALE, Math.sqrt(MAX_PIXELS / (points[0] * points[1])));
    const [width, height] = points.map((side) => Math.ceil(side * scale));
    const bitmap = lib._FPDFBitmap_CreateEx(width, height, 2, 0, 0);
    lib._FPDFBitmap_FillRect(bitmap, 0, 0, width, height, 0xffffffff);
    lib._FPDF_RenderPageBitmap(bitmap, page, 0, 0, width, height, 0, 0);
    const picture = lib._FPDFPageObj_NewImageObj(target);
    lib._FPDFImageObj_SetBitmap(0, 0, picture, bitmap);
    lib._FPDFPageObj_Transform(picture, points[0], 0, 0, points[1], 0, 0);
    const sheet = lib._FPDFPage_New(target, n, ...points);
    lib._FPDFPage_InsertObject(sheet, picture);
    lib._FPDFPage_GenerateContent(sheet);
    lib._FPDFBitmap_Destroy(bitmap);
  }
  return { pdf: save(lib, target), masked, missing: terms.filter((term) => !masked[term]), lookAt };
}
