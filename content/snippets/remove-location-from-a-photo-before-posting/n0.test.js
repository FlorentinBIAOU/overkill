import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MAX_BYTES, stripLocation } from './n0.js';

// Synthetic 8 x 8 pictures. The coordinates below are those of the Eiffel Tower,
// a public place: nobody's address.
const JPEG = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDF/wBd/wBdP/Qv/r/z+vUoor59K59Dj8fUwNRUqSVrX16b6LVaafL0sj//2Q==', 'base64');

const XMP = '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:Description '
  + 'exif:GPSLatitude="48,51.5N" exif:GPSLongitude="2,17.67E"/></x:xmpmeta>';
const XMP_HEAD = 'http://ns.adobe.com/xap/1.0/\0';
const bytes = (...parts) => Buffer.concat(parts.map((p) => Buffer.from(p)));

// A real EXIF block: orientation and a GPS directory with 48.85 N, 2.29 E.
function tiff({ orientation, gps = true, little = false } = {}) {
  const u16 = (...v) => v.flatMap((n) => (little ? [n & 255, n >> 8] : [n >> 8, n & 255]));
  const u32 = (...v) => v.flatMap((n) => (little ? u16(n & 65535, n >>> 16) : u16(n >>> 16, n & 65535)));
  const count = (orientation !== undefined) + gps;
  const out = [...Buffer.from(little ? 'II' : 'MM'), ...u16(42), ...u32(8), ...u16(count)];
  if (orientation !== undefined) out.push(...u16(0x0112, 3), ...u32(1), ...u16(orientation, 0));
  const at = 8 + 2 + 12 * count + 4;
  if (gps) out.push(...u16(0x8825, 4), ...u32(1, at));
  out.push(...u32(0));
  if (gps) {
    const values = at + 2 + 12 * 2 + 4;
    out.push(...u16(2, 2, 5), ...u32(3, values), ...u16(4, 5), ...u32(3, values + 24, 0));
    out.push(...u32(48, 1, 51, 1, 30, 1, 2, 1, 17, 1, 40, 1));
  }
  return Buffer.from(out);
}

const segment = (marker, ...body) => {
  const content = bytes(...body);
  return bytes([0xff, marker, (content.length + 2) >> 8, (content.length + 2) & 255], content);
};
const exif = (options) => segment(0xe1, 'Exif\0\0', tiff(options));
const onlyOrientation = (value) => segment(0xe1, 'Exif\0\0MM\0*', [0, 0, 0, 8, 0, 1, 1, 0x12,
  0, 3, 0, 0, 0, 1, 0, value, 0, 0, 0, 0, 0, 0]);
// The base picture with segments added after its JFIF header.
const jpeg = (segments = [], tail = '') => bytes(JPEG.subarray(0, 20), ...segments, JPEG.subarray(20), tail);
const same = (actual, expected) => assert.deepEqual(actual, expected);

test('cas nominal : la position part et l’orientation reste', () => {
  const result = stripLocation(jpeg([exif({ orientation: 6 }), segment(0xe1, XMP_HEAD, XMP)]));
  assert.equal(result.ok, true);
  assert.equal(result.orientation, 6);
  assert.deepEqual(result.removed, ['EXIF', 'XMP']);
  same(result.image, jpeg([onlyOrientation(6)]));
  assert.equal(result.image.includes('GPS'), false);
});

test('les huit orientations et les deux ordres d’octets', () => {
  for (const little of [true, false]) {
    for (let value = 1; value <= 8; value += 1) {
      const result = stripLocation(jpeg([exif({ orientation: value, little })]));
      assert.equal(result.orientation, value);
      same(result.image, value === 1 ? JPEG : jpeg([onlyOrientation(value)]));
    }
  }
});

test('une orientation hors norme vaut un', () => {
  for (const orientation of [0, 9]) same(stripLocation(jpeg([exif({ orientation })])).image, JPEG);
});

test('une photo sans métadonnées revient à l’identique', () => {
  const result = stripLocation(JPEG);
  same(result.image, JPEG);
  assert.deepEqual(result.removed, []);
});

test('repasser le résultat ne change plus rien', () => {
  const once = stripLocation(jpeg([exif({ orientation: 8 })])).image;
  same(stripLocation(once).image, once);
});

test('point de rupture : l’image n’est pas regardée', () => {
  // A street sign « Rue de Rivoli » lives in the compressed pixels, which are
  // copied byte for byte. Witness: the EXIF coordinates of the same file go.
  const result = stripLocation(jpeg([exif({ orientation: 6 })]));
  const scan = JPEG.subarray(JPEG.indexOf(Buffer.from([0xff, 0xda])));
  same(result.image.subarray(-scan.length), scan);
  assert.deepEqual(result.removed, ['EXIF']);
  const heic = Buffer.from('\0\0\0\x18ftypheic\0\0\0\0heicmif1', 'latin1');
  assert.deepEqual(stripLocation(heic), {
    ok: false, image: null, orientation: null, removed: [], reason: 'not a JPEG file',
  });
});

test('production : les autres cachettes et ce qui suit l’image', () => {
  const photo = jpeg([exif({ orientation: 6 }), segment(0xed, 'Photoshop 3.0\0City Paris'),
    segment(0xfe, '48.8582 N 2.2945 E'), segment(0xe2, 'MPF\0index'),
    segment(0xe1, 'http://ns.adobe.com/xmp/extension/\0', XMP)],
  bytes(jpeg([exif()]), '\0\0\0\x18ftypmp42xyz+48.8582+002.2945/'));
  const result = stripLocation(photo);
  assert.deepEqual(result.removed, ['EXIF', 'other metadata', 'XMP',
    'data after the end of the picture']);
  same(result.image, jpeg([onlyOrientation(6)]));
});

test('le profil de couleur et le marqueur Adobe restent', () => {
  const photo = jpeg([segment(0xe2, 'ICC_PROFILE\0\x01\x01profile'),
    segment(0xee, 'Adobe\0d\0\0\0\0\x02')]);
  same(stripLocation(photo).image, photo);
});

test('un segment placé après les pixels est retiré aussi', () => {
  const photo = bytes(JPEG.subarray(0, -2), segment(0xfe, 'Paris'), JPEG.subarray(-2));
  same(stripLocation(photo).image, JPEG);
});

test('vide et type inattendu', () => {
  assert.equal(stripLocation(Buffer.from('\x89PNG\r\n\x1a\n', 'latin1')).reason, 'not a JPEG file');
  assert.equal(stripLocation(Buffer.alloc(0)).reason, 'not a JPEG file');
  assert.equal(stripLocation('photo.jpg').reason, 'expected bytes, not string');
});

test('fichier abîmé : rien n’est rendu', () => {
  for (const broken of [JPEG.subarray(0, 100), JPEG.subarray(0, -2), bytes([0xff, 0xd8]),
    bytes([0xff, 0xd8], 'garbage')]) {
    const result = stripLocation(broken);
    assert.equal(result.image, null);
    assert.equal(result.reason, 'truncated or damaged file');
  }
});

test('EXIF illisible : on refuse au lieu de perdre l’orientation', () => {
  for (const block of ['XX\0*\0\0\0\x08', 'MM\0*\xff\xff\xff\xff', 'MM\0*\0\0\0\x08\xff\xff', '']) {
    const photo = jpeg([segment(0xe1, 'Exif\0\0', Buffer.from(block, 'latin1'))]);
    assert.equal(stripLocation(photo).reason, 'EXIF block unreadable, orientation unknown');
  }
});

test('mal encodé : un XMP en UTF-16 part quand même', () => {
  const photo = jpeg([segment(0xe1, XMP_HEAD, Buffer.from(XMP, 'utf16le'))]);
  same(stripLocation(photo).image, JPEG);
});

test('limite de taille', () => {
  const atLimit = Buffer.alloc(MAX_BYTES + 1);
  JPEG.copy(atLimit);
  same(stripLocation(atLimit.subarray(0, MAX_BYTES)).image, JPEG);
  assert.equal(stripLocation(atLimit).reason, 'file over the size cap');
});

test('énorme et hostile, en temps borné', () => {
  const many = jpeg([Buffer.concat(new Array(200_000).fill(segment(0xfe, 'x')))]);
  const padding = bytes([0xff, 0xd8], Buffer.alloc(2_000_000, 0xff));
  const scan = bytes(JPEG.subarray(0, -2), Buffer.alloc(4_000_000, Buffer.from([0xff, 0])),
    JPEG.subarray(-2));
  const start = performance.now();
  same(stripLocation(many).image, JPEG);
  assert.equal(stripLocation(padding).ok, false);
  same(stripLocation(scan).image, scan);
  assert.ok(performance.now() - start < 30_000);
});
