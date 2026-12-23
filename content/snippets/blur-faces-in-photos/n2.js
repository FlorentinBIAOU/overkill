/**
 * Paint a solid block over every face a small detector finds in a photo.
 *
 * Rung N2. YuNet, a small face detector run on your own machine through OpenCV,
 * returns rectangles; this code widens them, paints them black and re-encodes the
 * picture. A block, not a blur: software can still recognise some blurred faces.
 *
 * What surrounds the detector is where faces leak. The orientation tag is applied
 * first. The detector then sees a small and a large copy, because at full size it
 * can cover only half of a large selfie, and each copy upright and on both sides,
 * for people lying down. The result is a new JPEG with no EXIF, whose thumbnail
 * would still show the original face.
 *
 * When nothing is found, no picture comes back: "no face detected" does not mean
 * that there is none. `covered` lists the painted rectangles: the same face appears
 * several times, some rectangles hold no face, and a missed face is not reported at
 * all. Someone has to look at the result before it is published.
 *
 * The tests replace the detector with a double: how many faces YuNet finds has not
 * been measured here. Hair, clothes, tattoos and name badges stay visible. JPEG and
 * PNG only. Colours may shift in a CMYK photo and, in Python, in a PNG that has both
 * transparency and a Display P3 profile.
 */

import { readFile } from 'node:fs/promises';

import sharp from 'sharp';

export const MAX_PIXELS = 50_000_000;
const MIN_SCORE = 0.5; // low on purpose: a needless block costs less than a missed face
const EDGES = [640, 1920]; // longest side, in pixels, of the copies shown to the detector
const TURNS = [0, 90, 270]; // degrees clockwise: people lying down, photos without a tag
const MARGIN = 0.25; // added on each side, as a share of the rectangle

/** `detect` takes { data, width, height } in RGB and returns [x, y, width, height] rows. */
export async function hideFaces(photo, detect) {
  if (!(photo instanceof Uint8Array)) return refuse(`expected bytes, not ${typeof photo}`);
  let picture;
  try {
    const source = sharp(photo, { limitInputPixels: false });
    const { format, space, width, height } = await source.metadata();
    if (format !== 'jpeg' && format !== 'png') throw new TypeError(format);
    if (width * height > MAX_PIXELS) return refuse('picture over the size cap');
    if (space === 'grey16') return refuse('16-bit greyscale picture, not handled');
    picture = await source.autoOrient().flatten({ background: 'white' }) // transparency becomes white
      .toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
  } catch { // a damaged file can fail anywhere in the decoder
    return refuse('not a readable JPEG or PNG file');
  }
  const { data, info: { width, height } } = picture;
  const raw = { raw: { width, height, channels: 3 } };
  const longest = Math.max(width, height);
  let covered = [];
  for (const edge of new Set(EDGES.map((e) => Math.min(longest, e)))) {
    const ratio = longest / edge;
    const [sw, sh] = [width, height].map((side) => Math.max(1, Math.floor(side / ratio + 0.5)));
    const small = await sharp(data, raw).resize(sw, sh, { fit: 'fill' }).raw().toBuffer();
    for (const turn of TURNS) {
      const copy = await sharp(small, { raw: { width: sw, height: sh, channels: 3 } })
        .rotate(turn).raw().toBuffer({ resolveWithObject: true });
      for (let [x, y, w, h] of await detect({ data: copy.data, ...sizeOf(copy.info) })) {
        // Back to the upright picture.
        if (turn === 90) [x, y, w, h] = [y, sh - x - w, h, w];
        if (turn === 270) [x, y, w, h] = [sw - y - h, x, h, w];
        const [left, right] = [x - w * MARGIN, x + w * (1 + MARGIN)];
        const [top, bottom] = [y - h * MARGIN, y + h * (1 + MARGIN)];
        covered.push([Math.max(0, Math.floor(left * ratio)), Math.max(0, Math.floor(top * ratio)),
          Math.min(width, Math.ceil(right * ratio)), Math.min(height, Math.ceil(bottom * ratio))]);
      }
    }
  }
  covered = covered.filter(([l, t, r, b]) => l < r && t < b); // inside the picture
  if (!covered.length) return refuse('no face detected, nothing was covered');
  for (const [left, top, right, bottom] of covered) {
    for (let y = top; y < bottom; y += 1) data.fill(0, (y * width + left) * 3, (y * width + right) * 3);
  }
  const image = await sharp(data, raw).jpeg({ quality: 90 }).toBuffer();
  return { image, covered, reason: null };
}

/**
 * A detector for `hideFaces`, from the ONNX file published by OpenCV Zoo.
 * `cv` is OpenCV, loaded by you: await (await import('@techstark/opencv-js')).default
 */
export async function yunet(modelPath, cv) {
  cv.FS_createDataFile('/', 'yunet.onnx', await readFile(modelPath), true, false, false);
  const size = new cv.Size(320, 320); // replaced for each picture
  const net = new cv.FaceDetectorYN('yunet.onnx', '', size, MIN_SCORE, 0.3, 5000, 0, 0);
  cv.FS_unlink('/yunet.onnx');
  return ({ data, width, height }) => {
    const [pixels, faces] = [cv.matFromArray(height, width, cv.CV_8UC3, data), new cv.Mat()];
    try {
      cv.cvtColor(pixels, pixels, cv.COLOR_RGB2BGR);
      net.setInputSize(new cv.Size(width, height));
      net.detect(pixels, faces);
      return Array.from({ length: faces.rows }, (_, i) => [...faces.data32F.slice(i * 15, i * 15 + 4)]);
    } finally { // this memory belongs to WebAssembly, not to the garbage collector
      pixels.delete();
      faces.delete();
    }
  };
}

const sizeOf = ({ width, height }) => ({ width, height });
const refuse = (reason) => ({ image: null, covered: [], reason });
