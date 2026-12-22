/**
 * Take the place where a photo was taken out of the file, without touching the picture.
 *
 * Rung N0. A location can sit in EXIF, in XMP, in IPTC, in a vendor's private
 * block, or in a second file glued after the picture. Hunting each one is a list
 * that is never finished. So this keeps only what is needed to draw the picture
 * (compressed data, colour profile) and drops the rest, then writes back one EXIF
 * tag: the orientation. The compressed pixels are copied byte for byte.
 *
 * The price, on purpose: the date, the camera model, captions and copyright go
 * too, and so does anything appended after the picture (a motion clip, a second
 * image such as an HDR gain map). `removed` names what was dropped, by kind; it
 * does not say that a location was in it.
 *
 * What it does not do: look at the picture. A street sign stays readable. JPEG
 * only: any other format, HEIC and PNG included, is refused, never passed through.
 */

export const MAX_BYTES = 100_000_000;
// The next marker after compressed data (FF00 and restarts are data).
const NEXT_MARKER = /\xff[^\x00\xd0-\xd7\xff]/g;

/** A copy of a JPEG without its metadata, orientation kept. */
export function stripLocation(input) {
  if (!(input instanceof Uint8Array)) return refuse(`expected bytes, not ${typeof input}`);
  if (input.length > MAX_BYTES) return refuse('file over the size cap');
  const data = Buffer.from(input.buffer, input.byteOffset, input.length);
  if (data[0] !== 0xff || data[1] !== 0xd8) return refuse('not a JPEG file');
  const [removed, found] = [new Set(), []];
  let [parts, end, orientation, reason] = [[], 0, 1, 'truncated or damaged file'];
  try {
    [parts, end] = walk(data, removed, found);
    reason = 'EXIF block unreadable, orientation unknown';
    if (found.length) orientation = readOrientation(found[0]);
  } catch {
    return refuse(reason);
  }
  if (orientation !== 1) { // a new EXIF block with that one tag, after JFIF if any
    const exif = Buffer.from('ffe100224578696600004d4d002a00000008'
      + '000101120003000000010000000000000000', 'hex');
    exif.writeUInt16BE(orientation, 28);
    parts.splice(parts[1].readUInt16BE(0) === 0xffe0 ? 2 : 1, 0, exif);
  }
  if (end < data.length) removed.add('data after the end of the picture');
  return { ok: true, image: Buffer.concat(parts), orientation, removed: [...removed], reason: null };
}

// The segments worth keeping, and where the first picture ends.
function walk(data, removed, found) {
  const text = data.toString('latin1');
  const parts = [data.subarray(0, 2)];
  let [pos, marker] = [2, 0];
  while (marker !== 0xd9) {
    if (data[pos] !== 0xff) throw new RangeError('no marker where one is due');
    while (data[pos + 1] === 0xff) pos += 1;
    marker = data[pos + 1];
    const bare = marker === 0x01 || marker === 0xd9;
    const size = bare ? 0 : data.readUInt16BE(pos + 2);
    const end = pos + 2 + size;
    if (end > data.length || (size < 2 && !bare)) throw new RangeError('segment past the end');
    const body = text.slice(pos + 4, end);
    const jfif = marker === 0xe0 && body.startsWith('JFIF\0');
    if (bare || jfif || (marker >= 0xc0 && marker <= 0xdf) // what draws the picture
        || (marker === 0xe2 && body.startsWith('ICC_PROFILE\0'))
        || (marker === 0xee && body.startsWith('Adobe'))) {
      parts.push(data.subarray(pos, end));
    } else if (marker === 0xe1 && body.startsWith('Exif\0\0')) {
      found.push(data.subarray(pos + 10, end));
      removed.add('EXIF');
    } else {
      removed.add(marker === 0xe1 && body.startsWith('ns.adobe.com/x', 7) ? 'XMP' : 'other metadata');
    }
    pos = end;
    if (marker === 0xda) { // compressed pixels follow the scan header
      NEXT_MARKER.lastIndex = pos;
      const next = NEXT_MARKER.exec(text)?.index; // none: the file is cut short
      if (next === undefined) throw new RangeError('no end of image');
      parts.push(data.subarray(pos, next));
      pos = next;
    }
  }
  return [parts, pos];
}

// Tag 0x0112 of the first directory, 1 when absent or out of range; throws if unreadable.
function readOrientation(tiff) {
  const order = tiff.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') throw new RangeError('no byte order');
  const [view, little] = [new DataView(tiff.buffer, tiff.byteOffset, tiff.length), order === 'II'];
  const start = view.getUint32(4, little);
  for (let i = 0; i < view.getUint16(start, little); i += 1) {
    const entry = start + 2 + 12 * i;
    if (view.getUint16(entry, little) === 0x0112) {
      const value = view.getUint16(entry + 8, little);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}

const refuse = (reason) => ({ ok: false, image: null, orientation: null, removed: [], reason });
