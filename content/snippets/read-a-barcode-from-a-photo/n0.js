/**
 * Read an EAN-13 barcode from a photo, or say it was not read.
 *
 * Rung N0. Straight lines are drawn across the picture at twelve angles. Along
 * each, brightness is cut into dark and light runs, and the run widths are
 * matched against the EAN digit patterns, in both directions. A code is returned
 * only when at least three lines read it and no other code is read by two lines.
 *
 * A UPC-A barcode comes out as thirteen digits with a leading 0. Not read: EAN-8, UPC-E,
 * Code 128, QR and every other symbology, and the small add-on beside a code.
 *
 * What the answer does not prove: that this is the barcode you meant. The check
 * digit ties the digits to each other, not to the object in your hand: a
 * neighbour's label in the frame has a valid one too. Look the number up and
 * compare what it names. The check digit also misses a swap of two neighbouring
 * digits that differ by five.
 */
import sharp from 'sharp';

export const MAX_BYTES = 30_000_000;
export const MAX_PIXELS = 50_000_000;
const WIDTHS = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'];
const PARITY = 'LLLLLL LLGLGG LLGGLG LLGGGL LGLLGG LGGLLG LGGGLL LGLGLG LGLGGL LGGLGL'.split(' ');
const sum = (list) => list.reduce((a, b) => a + b, 0);
const answer = (reason) => ({ ok: false, code: null, format: null, lines: 0, reason });

/** data: a Buffer or Uint8Array holding a JPEG, PNG or WebP file. */
export async function readBarcode(data) {
  if (!(data instanceof Uint8Array)) return answer(`expected bytes, not ${typeof data}`);
  if (data.length > MAX_BYTES) return answer('file over the size cap');
  let raw;
  try {
    const image = sharp(data, { limitInputPixels: false });
    const { format, width, height } = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(format)) throw new Error('other format');
    if (width * height > MAX_PIXELS) return answer('image over the pixel cap');
    raw = await image.autoOrient().flatten({ background: '#ffffff' })
      .toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  } catch { return answer('not a readable JPEG, PNG or WebP image'); }
  const votes = new Map();
  for (let angle = 0; angle < 180; angle += 15) {
    for (let k = 1; k < 32; k++) {
      const { runs, dark } = toRuns(line(raw.data, raw.info, angle, k / 32));
      const back = decode(runs.toReversed(), runs.length % 2 ? dark : !dark);
      for (const c of new Set([...decode(runs, dark), ...back])) votes.set(c, (votes.get(c) ?? 0) + 1);
    }
  }
  const [[code, lines], [, rival]] = [...[...votes].sort((a, b) => b[1] - a[1]), [null, 0], [null, 0]];
  if (!lines) return answer('no line read a code');
  if (rival >= 2 || lines < 3) return answer(rival >= 2 ? 'lines read different codes' : 'fewer than three lines agree');
  return { ok: true, code, format: 'EAN-13', lines, reason: null };
}

/** Brightness every pixel along one line across the picture. */
function line(pixels, { width: w, height: h }, angle, where) {
  const [dx, dy] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  const across = (Math.abs(w * dy) + Math.abs(h * dx)) * (where - 0.5);
  const [x0, y0] = [w / 2 - dy * across, h / 2 + dx * across];
  const half = Math.trunc(Math.hypot(w, h) / 2);
  return Array.from({ length: 2 * half + 1 }, (_, k) => [x0 + dx * (k - half), y0 + dy * (k - half)])
    .filter(([x, y]) => x >= 0 && x < w && y >= 0 && y < h)
    .map(([x, y]) => pixels[Math.trunc(y) * w + Math.trunc(x)]);
}

/** Widths of the alternating runs, and whether the first one is dark. */
function toRuns(values) {
  const size = Math.max(16, Math.floor(values.length / 64));
  const diffs = [];
  for (let i = 0; i < values.length; i += size) {
    const near = values.slice(Math.max(0, i - 3 * size), i + 4 * size);
    const [low, high] = [Math.min(...near), Math.max(...near)];
    const cut = high - low >= 40 ? (low + high) / 2 : -1;
    diffs.push(...values.slice(i, i + size).map((value) => value - cut));
  }
  const edges = diffs.slice(1).flatMap((b, i) => ((diffs[i] < 0) !== (b < 0) ? [i + diffs[i] / (diffs[i] - b)] : []));
  const all = [0, ...edges, values.length];
  return { runs: all.slice(1).map((edge, i) => edge - all[i]), dark: diffs[0] < 0 };
}

/** Every EAN-13 that sits between two quiet zones and has a right check digit. */
function* decode(runs, firstDark) {
  for (let i = firstDark ? 2 : 1; i < runs.length - 59; i += 2) {
    const [bars, unit] = [runs.slice(i, i + 59), sum(runs.slice(i, i + 59)) / 95];
    const guards = [...bars.slice(0, 3), ...bars.slice(27, 32), ...bars.slice(-3)];
    if (Math.min(runs[i - 1], runs[i + 59]) < 5 * unit
      || Math.min(...guards) < 0.35 * unit || Math.max(...guards) > 1.9 * unit) continue;
    const digits = [3, 7, 11, 15, 19, 23, 32, 36, 40, 44, 48, 52]
      .map((s) => digit(bars.slice(s, s + 4), unit, s < 27 ? 'LG' : 'L'));
    const sides = digits.includes(null) ? '' : digits.slice(0, 6).map(([, side]) => side).join('');
    if (!PARITY.includes(sides)) continue;
    const code = PARITY.indexOf(sides) + digits.map(([d]) => d).join('');
    if (sum([...code].map((d, n) => Number(d) * (n % 2 ? 3 : 1))) % 10 === 0) yield code;
  }
}

/** [digit, side] for four runs, or null when no pattern is close. */
function digit(four, unit, sides) {
  const width = sum(four);
  const gapTo = (shape) => sum(four.map((r, n) => Math.abs((r * 7) / width - Number(shape[n]))));
  const [gap, value, side] = [...sides].flatMap((s) => WIDTHS
    .map((p, d) => [gapTo(s === 'L' ? p : [...p].reverse()), d, s])).sort((a, b) => a[0] - b[0])[0];
  return gap <= 0.9 && width >= 5.5 * unit && width <= 8.5 * unit ? [value, side] : null;
}
