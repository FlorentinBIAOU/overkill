/**
 * Compare what the file says with what a reading engine sees on the page.
 *
 * Rung N2. N0 asks whether the colour changes where a word stands, so a sentence
 * under a photograph or hatching passes: they change it. This rung asks the
 * stronger question. Each page is turned into an image, an OCR engine reads
 * that image as a person would, and any stretch of the file's own text that the
 * engine never saw is reported, whatever covers it.
 *
 * The comparison is by stretches of words, because an engine misreads a word
 * here and there: four words in a row that appear nowhere in its reading.
 * Numbers and short words neither count nor break a stretch. Two costs follow: a
 * hidden sentence made only of words the page also shows is missed, and a formula
 * or a sideways table heading the engine cannot read is reported though it shows.
 *
 * The engine is Tesseract, on your machine: nothing leaves it. A DOCX goes
 * through a PDF export first, and an export drops the text marked as hidden:
 * keep N0 in front of this rung, not behind it.
 */
export const LANGUAGES = ['fra', 'eng'];
export const MIN_WORDS = 4;
export const MAX_PAGES = 50; // reading a page is the slow step: the rest is left, and said
export const PDFJS = 'node_modules/pdfjs-dist/'; // from the directory Node runs in

export class OCRUnavailable extends Error {}

/** The real engine: one worker, started once, to be kept by the caller. */
export class TesseractEngine {
  static async load(languages = LANGUAGES) {
    // tesseract.js downloads its language data on first use, unless `langPath`
    // points at local files. The documents themselves are never sent.
    const { createWorker } = await import('tesseract.js');
    return new TesseractEngine(await createWorker(languages));
  }

  constructor(worker) {
    this.worker = worker;
  }

  async read(png) {
    return (await this.worker.recognize(png)).data.text;
  }
}

/**
 * The stretches of text no reader of the drawn page could have read.
 *
 * A failing engine throws: a page nobody looked at is not a clean page.
 */
export async function findUnreadText(data, engine, { maxPages = MAX_PAGES, pdfjs = PDFJS } = {}) {
  const reader = engine ?? (await TesseractEngine.load());
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = getDocument({
    data: new Uint8Array(data), isEvalSupported: false, verbosity: 0,
    standardFontDataUrl: `${pdfjs}standard_fonts/`, cMapUrl: `${pdfjs}cmaps/`, cMapPacked: true,
  });
  const document = await task.promise;
  const findings = [];
  for (let number = 1; number <= Math.min(document.numPages, maxPages); number += 1) {
    /* eslint-disable no-await-in-loop -- one page, one reading at a time */
    const page = await document.getPage(number);
    const { items } = await page.getTextContent();
    const written = items.map((item) => item.str + (item.hasEOL ? '\n' : '')).join('').match(/\S+/g);
    if (!written) continue; // nothing for a program to read: no engine call
    const { width, height } = page.getViewport({ scale: 1 });
    // Four pixels a point: an engine misreads small print below that.
    const viewport = page.getViewport({ scale: Math.min(4, 5000 / Math.max(width, height)) });
    const { canvas, context } = document.canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvasContext: context, viewport }).promise;
    const seen = await read(reader, canvas.toBuffer('image/png'));
    /* eslint-enable no-await-in-loop */
    findings.push(...unread(written, seen).map((text) => ({ where: `page ${number}`, text })));
  }
  const total = document.numPages;
  await task.destroy();
  return { checked: total > 0 && total <= maxPages, findings };
}

/** Runs of written words that appear nowhere in what was seen. */
export function unread(written, seen) {
  const known = new Set(plain(seen));
  const runs = [];
  let run = [];
  let missing = 0;
  for (const word of [...written, null]) {
    const parts = plain(word ?? '');
    if (word === null || parts.some((part) => known.has(part))) {
      if (missing >= MIN_WORDS) runs.push(run.join(' '));
      run = [];
      missing = 0;
    } else if (parts.length || run.length) {
      run.push(word);
      missing += parts.length ? 1 : 0;
    }
  }
  return runs;
}

const plain = (text) => text.toLowerCase().match(/\p{L}{3,}/gu) ?? [];

async function read(engine, png) {
  let seen;
  try {
    seen = await engine.read(png);
  } catch (error) {
    throw new OCRUnavailable(error.message, { cause: error });
  }
  if (typeof seen !== 'string') throw new OCRUnavailable('the engine owed a text, and did not give one');
  return seen;
}
