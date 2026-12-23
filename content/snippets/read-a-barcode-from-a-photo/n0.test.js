import { test } from 'node:test';
import assert from 'node:assert/strict';
import { crc32, deflateSync } from 'node:zlib';
import sharp from 'sharp';

import { MAX_BYTES, readBarcode } from './n0.js';

// Every picture is drawn here. The numbers are invented; their check digits hold.
const [CODE, SHORT, OTHER] = ['2001234567893', '20012342', '2009998887776'];
const WIDTHS = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

function bars(code) {
  const digit = (d, side) => {
    const widths = [...WIDTHS[d]];
    if (side === 'G') widths.reverse();
    return widths.map((w, n) => String((n + (side === 'R' ? 1 : 0)) % 2).repeat(Number(w))).join('');
  };
  const half = code.length === 13 ? 6 : 4;
  const sides = half === 6 ? PARITY[Number(code[0])] : 'LLLL';
  const left = [...code.slice(-2 * half, -half)].map((d, n) => digit(Number(d), sides[n]));
  const right = [...code.slice(-half)].map((d) => digit(Number(d), 'R'));
  return `101${left.join('')}01010${right.join('')}101`;
}

// A grey picture: { w, h, a }.
const blank = (w, h, value = 255) => ({ w, h, a: new Uint8Array(w * h).fill(value) });
const map = ({ w, h, a }, f) => ({ w, h, a: a.map((v, p) => f(v, p % w, Math.floor(p / w))) });

/** The narrowest bar is `unit` pixels wide. */
function draw(code, { unit = 3, height = 120, quiet = 12 } = {}) {
  const row = `${'0'.repeat(quiet)}${bars(code)}${'0'.repeat(quiet)}`;
  return map(blank(row.length * unit, height + 2 * quiet * unit), (v, x, y) =>
    (y >= quiet * unit && y < quiet * unit + height && row[Math.floor(x / unit)] === '1' ? 0 : 255));
}

/** Each pixel becomes the mean of a size x size square. */
function boxBlur(image, size) {
  const { w, h, a } = image;
  const clamp = (v, max) => Math.min(max - 1, Math.max(0, v));
  return map(image, (_, x, y) => {
    let total = 0;
    for (let dy = 0; dy < size; dy++) {
      for (let dx = 0; dx < size; dx++) {
        total += a[clamp(y + dy - (size >> 1), h) * w + clamp(x + dx - (size >> 1), w)];
      }
    }
    return Math.floor((total + Math.floor((size * size) / 2)) / (size * size));
  });
}

/** Rotation about the centre, on a canvas large enough, bilinear. */
function turn({ w, h, a }, cos, sin) {
  const nw = Math.trunc(Math.abs(w * cos) + Math.abs(h * sin)) + 1;
  const nh = Math.trunc(Math.abs(w * sin) + Math.abs(h * cos)) + 1;
  return map(blank(nw, nh), (_, col, row) => {
    const [x, y] = [col - nw / 2, row - nh / 2];
    const [sx, sy] = [x * cos + y * sin + w / 2, -x * sin + y * cos + h / 2];
    if (!(sx >= 0 && sx < w - 1 && sy >= 0 && sy < h - 1)) return 255;
    const [i, j] = [Math.trunc(sx), Math.trunc(sy)];
    const [u, v, p] = [sx - i, sy - j, j * w + i];
    const value = (a[p] * (1 - u) + a[p + 1] * u) * (1 - v) + (a[p + w] * (1 - u) + a[p + w + 1] * u) * v;
    return Math.floor(value + 0.5);
  });
}

const picture = ({ w, h, a }) => sharp(Buffer.from(a), { raw: { width: w, height: h, channels: 1 } });
const save = (image) => picture(image).toColourspace('b-w').png().toBuffer();

async function read(image) {
  const result = await readBarcode(await save(image));
  return result.code ?? result.reason;
}

const patch = (image, left, top, width, height) => map(image, (v, x, y) =>
  (x >= left && x < left + width && y >= top && y < top + height ? 255 : v));
const stacked = (top, bottom) => ({ w: top.w, h: top.h + bottom.h, a: Uint8Array.from([...top.a, ...bottom.a]) });

test('cas nominal : EAN-13', async () => {
  assert.deepEqual(await readBarcode(await save(draw(CODE))),
    { ok: true, code: CODE, format: 'EAN-13', lines: 30, reason: null });
});

test('un EAN-8 n’est pas lu', async () => {
  assert.equal(await read(draw(SHORT)), 'no line read a code');
});

test('entrée banale : un UPC-A sort en treize chiffres', async () => {
  assert.equal(await read(draw('0036000291452')), '0036000291452');
});

test('penché, couché ou à l’envers', async () => {
  const base = draw(CODE);
  for (const [cos, sin] of [[0.9986, 0.0523], [0.866, 0.5], [0.7071, 0.7071], [0, 1], [-1, 0]]) {
    assert.equal(await read(turn(base, cos, sin)), CODE, `${cos} ${sin}`);
  }
});

test('mal éclairé, tant que le contraste reste', async () => {
  const base = draw(CODE);
  assert.equal(await read(map(base, (v, x) => Math.trunc(v * (0.25 + (0.75 * x) / (base.w - 1))))), CODE);
  assert.equal(await read(map(base, (v) => Math.trunc(v * 0.25))), CODE);
  assert.equal(await read(map(base, (v) => Math.trunc(v * 0.15))), 'no line read a code');
});

test('point de rupture : le flou qui couvre deux barres fines', async () => {
  const base = draw(CODE, { unit: 3 });
  assert.equal(await read(boxBlur(base, 5)), CODE);
  assert.equal(await read(boxBlur(base, 6)), 'no line read a code');
  assert.equal(await read(turn(base, 0.866, 0.5)), CODE);
});

test('le code trop petit dans la photo', async () => {
  const photo = blank(3000, 4000);
  const label = draw(CODE, { height: 100 });
  for (let y = 0; y < label.h; y++) photo.a.set(label.a.subarray(y * label.w, (y + 1) * label.w), (1800 + y) * 3000 + 900);
  assert.equal(await read(photo), 'fewer than three lines agree');
});

test('un reflet sur toute la hauteur des barres', async () => {
  const base = draw(CODE);
  assert.equal(await read(patch(base, 140, 0, 20, base.h)), 'no line read a code');
  assert.equal(await read(patch(base, 0, 60, base.w, 20)), CODE);
});

test('limite : une marge blanche trop courte', async () => {
  assert.equal(await read(draw(CODE, { quiet: 6 })), CODE);
  assert.equal(await read(draw(CODE, { quiet: 3 })), 'no line read a code');
});

test('une clé juste n’est pas le bon code', async () => {
  const result = await readBarcode(await save(stacked(boxBlur(draw(CODE), 7), draw(OTHER))));
  assert.deepEqual([result.ok, result.code], [true, OTHER]);
});

test('deux codes nets sont refusés', async () => {
  assert.equal(await read(stacked(draw(CODE), draw(OTHER))), 'lines read different codes');
});

const checkDigit = (body) => String((10 - ([...body].reverse()
  .reduce((total, d, n) => total + Number(d) * (n % 2 ? 1 : 3), 0) % 10)) % 10);

test('la clé ne voit pas l’échange de deux voisins distants de cinq', async () => {
  assert.equal(checkDigit('201600000000'), checkDigit('206100000000'));
  assert.equal(await read(draw(`201600000000${checkDigit('201600000000')}`)), `201600000000${checkDigit('206100000000')}`);
});

test('une clé fausse n’est pas rendue', async () => {
  assert.equal(await read(draw(`${CODE.slice(0, -1)}4`)), 'no line read a code');
});

test('limite : des barres fines d’un pixel', async () => {
  assert.equal(await read(draw(CODE, { unit: 1, height: 40 })), CODE);
});

test('hostile : des barres au hasard ne rendent aucun code', async () => {
  let seed = 3;
  const next = () => { seed = (seed * 48271) % 2147483647; return 1 + (seed % 4); };
  for (let round = 0; round < 20; round++) {
    const row = [];
    for (let n = 0; n < 80; n++) row.push(...Array(3 * next()).fill(255 * (n % 2)));
    assert.equal(await read(map(blank(row.length, 120), (_, x) => row[x])), 'no line read a code');
  }
});

test('orientation EXIF, transparence et formats', async () => {
  const base = draw(CODE);
  const turned = await picture(turn(base, 0, -1)).jpeg().withMetadata({ orientation: 6 }).toBuffer();
  assert.equal((await readBarcode(turned)).code, CODE);
  const rgba = Buffer.alloc(base.w * base.h * 4);
  base.a.forEach((v, p) => { rgba[4 * p + 3] = 255 - v; });
  const clear = await sharp(rgba, { raw: { width: base.w, height: base.h, channels: 4 } }).png().toBuffer();
  assert.equal((await readBarcode(clear)).code, CODE);
  for (const kind of ['jpeg', 'webp']) {
    assert.equal((await readBarcode(await picture(base).toFormat(kind).toBuffer())).code, CODE);
  }
});

test('vide, type inattendu et fichiers refusés', async () => {
  const unreadable = 'not a readable JPEG, PNG or WebP image';
  const good = await save(draw(CODE));
  const gif = await picture(draw(CODE)).gif().toBuffer();
  const bom = Buffer.from([0xef, 0xbb, 0xbf, 0x70]);
  for (const data of [Buffer.alloc(0), bom, good.subarray(0, good.length >> 1), gif]) {
    assert.equal((await readBarcode(data)).reason, unreadable);
  }
  assert.equal((await readBarcode('photo.jpg')).reason, 'expected bytes, not string');
  assert.equal((await readBarcode(Buffer.alloc(MAX_BYTES + 1))).reason, 'file over the size cap');
  assert.equal(await read(blank(1, 1)), 'no line read a code');
});

test('limite : une image au-dessus du plafond de pixels', async () => {
  const chunk = (kind, body) => {
    const tail = Buffer.concat([Buffer.from(kind), body]);
    const [size, sum] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(body.length);
    sum.writeUInt32BE(crc32(tail));
    return Buffer.concat([size, tail, sum]);
  };
  for (const [width, height] of [[8000, 7000], [20000, 10000]]) {
    const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 0, 0, 0]);
    head.writeUInt32BE(width, 0);
    head.writeUInt32BE(height, 4);
    const magic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const png = Buffer.concat([magic, chunk('IHDR', head),
      chunk('IDAT', deflateSync(Buffer.alloc(10))), chunk('IEND', Buffer.alloc(0))]);
    assert.equal((await readBarcode(png)).reason, 'image over the pixel cap');
  }
});

test('production : une photo de douze millions de pixels bruitée', async () => {
  const noise = blank(3000, 4000);
  let seed = 1;
  noise.a.forEach((_, p) => { seed = (seed * 48271) % 2147483647; noise.a[p] = seed & 255; });
  const data = await save(noise);
  const start = performance.now();
  assert.equal((await readBarcode(data)).reason, 'no line read a code');
  assert.ok(performance.now() - start < 30_000);
});

test('parité : les mêmes images, les mêmes réponses', async () => {
  const base = draw(CODE);
  const cases = [base, turn(base, 0.866, 0.5), boxBlur(base, 5), turn(base, 0, 1)];
  const lines = [];
  for (const image of cases) lines.push((await readBarcode(await save(image))).lines);
  assert.deepEqual(lines, [30, 12, 31, 30]);
});
