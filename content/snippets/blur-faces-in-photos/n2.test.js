import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { crc32 } from 'node:zlib';

import sharp from 'sharp';

import { MAX_PIXELS, hideFaces, yunet } from './n2.js';

// No real face here: a magenta disc stands for a face the detector finds, a green
// disc for a face it misses. The double reads the pixels it is given, so scale and
// rotation are really exercised. What YuNet itself finds is not tested here.
function picture({ width = 400, height = 300, found = [], missed = [] } = {}) {
  const disc = (color) => ([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#969696"/>`
    + found.map(disc('#ff00ff')).join('') + missed.map(disc('#00ff00')).join('') + '</svg>';
  return sharp(Buffer.from(svg)).removeAlpha();
}
const FACE = { found: [[100, 90, 20]] };
const isMagenta = (d, i) => d[i] > 195 && d[i + 1] < 60 && d[i + 2] > 195;
const isGreen = (d, i) => d[i] < 60 && d[i + 1] > 195 && d[i + 2] < 60;

// One rectangle around the magenta pixels of the copy, if any.
function detect({ data, width, height }) {
  let [l, t, r, b] = [width, height, -1, -1];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (!isMagenta(data, (y * width + x) * 3)) continue;
      [l, t, r, b] = [Math.min(l, x), Math.min(t, y), Math.max(r, x + 1), Math.max(b, y + 1)];
    }
  }
  return r < 0 ? [] : [[l, t, r - l, b - t]];
}

async function pixels(result) {
  const { data, info } = await sharp(result.image).raw().toBuffer({ resolveWithObject: true });
  let [magenta, green] = [0, 0];
  for (let i = 0; i < data.length; i += 3) {
    magenta += isMagenta(data, i);
    green += isGreen(data, i);
  }
  return { magenta, green, info, at: (x, y) => data[(y * info.width + x) * 3] };
}
const near = (box, expected, slack) => box.every((v, i) => Math.abs(v - expected[i]) <= slack);

test('cas nominal : le visage trouvé est couvert d’un aplat noir', async () => {
  const result = await hideFaces(await picture(FACE).jpeg().toBuffer(), detect);
  assert.equal(result.reason, null);
  const seen = await pixels(result);
  assert.equal(seen.magenta, 0);
  assert.ok(result.covered.every((box) => near(box, [70, 60, 130, 120], 3)));
  for (const [x, y] of [[75, 65], [100, 90], [124, 114]]) assert.ok(seen.at(x, y) < 20); // solid
  assert.ok(Math.abs(seen.at(350, 250) - 150) < 5);
});

test('point de rupture : un visage manqué reste visible et rien ne le dit', async () => {
  // Le visage de profil au bout de la rangée. Témoin : l'autre visage est couvert.
  const photo = await picture({ ...FACE, missed: [[300, 90, 20]] }).png().toBuffer();
  const result = await hideFaces(photo, detect);
  const seen = await pixels(result);
  assert.equal(seen.magenta, 0);
  assert.ok(seen.green > 1000);
  assert.equal(result.reason, null);
  assert.ok(result.covered.every((box) => box[2] < 280));
});

test('aucun visage trouvé ne rend pas d’image', async () => {
  for (const scene of [{}, { missed: [[300, 90, 20]] }]) {
    assert.deepEqual(await hideFaces(await picture(scene).png().toBuffer(), detect),
      { image: null, covered: [], reason: 'no face detected, nothing was covered' });
  }
});

test('l’orientation est appliquée et l’EXIF ne ressort pas', async () => {
  const photo = await picture(FACE).jpeg().withExif({ IFD0: { ImageDescription: 'thumbnail of the original face' } })
    .withMetadata({ orientation: 6 }).toBuffer();
  const result = await hideFaces(photo, detect);
  assert.ok(photo.includes('Exif'));
  assert.ok(!result.image.includes('Exif') && !result.image.includes('thumbnail'));
  const { info } = await pixels(result);
  assert.deepEqual([info.width, info.height], [300, 400]);
  assert.ok(Math.abs(result.covered[0][0] - (300 - 120)) <= 3);
});

test('deux échelles et trois sens', async () => {
  const seen = [];
  const watch = (copy) => {
    seen.push([copy.width, copy.height]);
    return detect(copy);
  };
  const large = await picture({ width: 3000, height: 2000, found: [[700, 500, 200]] }).png().toBuffer();
  const result = await hideFaces(large, watch);
  assert.deepEqual(seen, [[640, 427], [427, 640], [427, 640], [1920, 1280], [1280, 1920], [1280, 1920]]);
  assert.equal(result.covered.length, 6); // all six map back to the same place
  assert.ok(result.covered.every((box) => near(box, [400, 200, 1000, 800], 15)));
  seen.length = 0;
  await hideFaces(await picture().png().toBuffer(), watch);
  assert.deepEqual(seen, [[400, 300], [300, 400], [300, 400]]); // a small photo is never enlarged
});

test('un visage au bord est rogné au cadre', async () => {
  const first = await hideFaces(await picture({ found: [[0, 0, 30]] }).png().toBuffer(), detect);
  assert.ok(first.covered.every(([left, top]) => left === 0 && top === 0));
  const last = await hideFaces(await picture({ found: [[400, 300, 30]] }).png().toBuffer(), detect);
  assert.ok(last.covered.every(([, , right, bottom]) => right === 400 && bottom === 300));
});

test('un rectangle hors de l’image ne compte pas', async () => {
  const outside = [[900, 50, 40, 40], [50, 900, 40, 40], [-200, 50, 40, 40], [50, -200, 40, 40]];
  const photo = await picture().png().toBuffer();
  for (const box of outside) {
    assert.deepEqual(await hideFaces(photo, () => [box]),
      { image: null, covered: [], reason: 'no face detected, nothing was covered' });
  }
  const mixed = await hideFaces(photo, () => [...outside, [80, 70, 40, 40]]);
  assert.equal(mixed.reason, null);
  assert.equal(mixed.covered.length, 3); // one per direction
});

test('production : les formes courantes de PNG et de JPEG', async () => {
  const photo = picture(FACE);
  const forms = [photo.clone().png({ palette: true }), photo.clone().ensureAlpha().png(),
    photo.clone().jpeg({ progressive: true }), photo.clone().toColourspace('cmyk').jpeg()];
  for (const form of forms) {
    assert.equal((await hideFaces(await form.toBuffer(), () => [[80, 70, 40, 40]])).reason, null);
  }
  const clear = await sharp({ create: { width: 400, height: 300, channels: 4, background: '#ff00ff00' } }).png().toBuffer();
  assert.ok((await pixels(await hideFaces(clear, () => [[0, 0, 9, 9]]))).at(200, 200) > 250);
});

test('vide, mal formé ou autre format', async () => {
  const whole = await picture().jpeg().toBuffer();
  const others = [Buffer.alloc(0), Buffer.from('photo'), whole.subarray(0, whole.length / 2),
    await picture().gif().toBuffer(), await picture().webp().toBuffer()];
  for (const data of others) {
    assert.deepEqual(await hideFaces(data, detect),
      { image: null, covered: [], reason: 'not a readable JPEG or PNG file' });
  }
  assert.equal((await hideFaces('photo.jpg', detect)).reason, 'expected bytes, not string');
});

test('gris seize bits refusé', async () => {
  const data = await sharp(new Uint16Array(400 * 300).fill(30000), { raw: { width: 400, height: 300, channels: 1 } })
    .toColourspace('grey16').png().toBuffer();
  assert.equal((await hideFaces(data, detect)).reason, '16-bit greyscale picture, not handled');
});

// A PNG that only announces its size.
function headerOnly(width, height) {
  const chunk = (name, body) => {
    const [size, crc, content] = [Buffer.alloc(4), Buffer.alloc(4), Buffer.concat([Buffer.from(name), body])];
    size.writeUInt32BE(body.length);
    crc.writeUInt32BE(crc32(content));
    return Buffer.concat([size, content, crc]);
  };
  const head = Buffer.from([0, 0, 0, 0, 0, 0, 0, 0, 8, 2, 0, 0, 0]);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', Buffer.alloc(0))]);
}

test('limite de taille et photo énorme', async () => {
  const start = performance.now();
  const at = { width: 10_000, height: 5_000, channels: 3, background: '#969696' };
  assert.equal(at.width * at.height, MAX_PIXELS);
  const photo = await sharp({ create: at }).jpeg().toBuffer();
  assert.equal((await hideFaces(photo, () => [[10, 10, 50, 50]])).reason, null);
  for (const [width, height] of [[10_000, 5_001], [60_000, 60_000]]) {
    assert.equal((await hideFaces(headerOnly(width, height), detect)).reason, 'picture over the size cap');
  }
  assert.ok(performance.now() - start < 120_000);
});

test('YuNet reçoit du BGR, ses lignes sont décodées, sa mémoire est rendue', async () => {
  // The surface of @techstark/opencv-js used by the snippet.
  const calls = [];
  let rows = [[10.5, 20, 30, 40, ...Array(10).fill(0), 0.9], [1, 2, 3, 4, ...Array(10).fill(0), 0.8]];
  class Mat {
    delete() { calls.push('delete'); }
  }
  const cv = {
    CV_8UC3: 16, COLOR_RGB2BGR: 4, Mat,
    Size: class { constructor(width, height) { Object.assign(this, { width, height }); } },
    FS_createDataFile: (folder, name, bytes) => calls.push(['write', folder + name, bytes.length]),
    FS_unlink: (name) => calls.push(['unlink', name]),
    matFromArray: () => new Mat(),
    cvtColor: (from, to, code) => calls.push(['cvtColor', code]),
    FaceDetectorYN: class {
      constructor(...args) { calls.push(['create', args[0], args[3]]); }
      setInputSize({ width, height }) { calls.push([width, height]); }
      detect(pixels, faces) { Object.assign(faces, { rows: rows.length, data32F: Float32Array.from(rows.flat()) }); }
    },
  };
  const folder = await mkdtemp(join(tmpdir(), 'blur-faces-'));
  try {
    await writeFile(join(folder, 'm.onnx'), 'abc');
    const find = await yunet(join(folder, 'm.onnx'), cv);
    assert.deepEqual(calls.splice(0), [['write', '/yunet.onnx', 3], ['create', 'yunet.onnx', 0.5], ['unlink', '/yunet.onnx']]);
    const copy = { data: new Uint8Array(64 * 48 * 3), width: 64, height: 48 };
    assert.deepEqual(find(copy), [[10.5, 20, 30, 40], [1, 2, 3, 4]]);
    assert.deepEqual(calls, [['cvtColor', 4], [64, 48], 'delete', 'delete']);
    rows = [];
    assert.deepEqual(find(copy), []);
  } finally {
    await rm(folder, { recursive: true });
  }
});
