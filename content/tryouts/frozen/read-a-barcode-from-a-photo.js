/**
 * Essai figé — lire un code-barres sur une photo.
 *
 * La « photo » est dessinée ici à partir d'un numéro inventé, puis lue par le
 * vrai extrait.
 */
import sharp from 'sharp';

import { readBarcode } from '../../snippets/read-a-barcode-from-a-photo/n0.js';

const WIDTHS = ['3211', '2221', '2122', '1411', '1132', '1231', '1114', '1312', '1213', '3112'];
const PARITY = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const MAIN = '2001234567893';
const NEIGHBOUR = '2009998887776';

// One black rectangle per run of dark modules, three pixels per module.
function label(code) {
  const part = (d, side) => {
    const widths = [...WIDTHS[d]];
    if (side === 'G') widths.reverse();
    return widths.map((w, n) => String((n + (side === 'R' ? 1 : 0)) % 2).repeat(Number(w))).join('');
  };
  const left = [...code.slice(1, 7)].map((d, n) => part(Number(d), PARITY[Number(code[0])][n]));
  const right = [...code.slice(7)].map((d) => part(Number(d), 'R'));
  const bits = `101${left.join('')}01010${right.join('')}101`;
  const bars = [...bits.matchAll(/1+/g)].map((m) => `<rect x="${36 + 3 * m.index}" y="20" width="${3 * m[0].length}" height="110"/>`);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="357" height="150"><rect width="357" height="150" fill="white"/>${bars.join('')}</svg>`);
}

async function photograph(kind) {
  if (kind === 'neighbour') {
    const blurred = await sharp(label(MAIN)).blur(6).png().toBuffer();
    const sharpOne = await sharp(label(NEIGHBOUR)).png().toBuffer();
    return sharp({ create: { width: 357, height: 300, channels: 3, background: 'white' } })
      .composite([{ input: blurred, top: 0, left: 0 }, { input: sharpOne, top: 150, left: 0 }]).png().toBuffer();
  }
  const image = sharp(label(MAIN));
  if (kind === 'tilted') return image.rotate(25, { background: 'white' }).png().toBuffer();
  if (kind === 'dim') return image.linear(0.3, 0).png().toBuffer();
  if (kind === 'blurred') return image.blur(6).png().toBuffer();
  return image.png().toBuffer();
}

const T = {
  fr: { read: 'Code lu', unread: 'Non lu', alt: 'L’image dessinée donnée au code' },
  en: { read: 'Code read', unread: 'Unread', alt: 'The drawn picture given to the code' },
};

export default {
  level: 'N0',

  note: {
    fr: 'Les images sont dessinées à la construction du site, avec des numéros inventés : ce ne sont pas des photos.',
    en: 'The pictures are drawn when the site is built, with invented numbers: they are not photographs.',
  },

  async run(input, lang) {
    const photo = await photograph(input.trim());
    const result = await readBarcode(photo);
    const { width, height } = await sharp(photo).metadata();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
      + `<image width="${width}" height="${height}" href="data:image/png;base64,${photo.toString('base64')}"/></svg>`;
    return {
      verdict: result.ok ? { label: T[lang].read, detail: result.code } : { label: T[lang].unread, detail: result.reason },
      image: { svg, alt: T[lang].alt },
    };
  },

  cases: [
    {
      label: { fr: 'Une étiquette bien cadrée', en: 'A well framed label' },
      input: 'straight',
      shown: { fr: 'Le code 2001234567893, droit et net', en: 'Code 2001234567893, straight and sharp' },
    },
    {
      label: { fr: 'De travers', en: 'Tilted' },
      input: 'tilted',
      shown: { fr: 'La même étiquette penchée', en: 'The same label, tilted' },
    },
    {
      label: { fr: 'Mal éclairée', en: 'Badly lit' },
      input: 'dim',
      shown: { fr: 'La même étiquette très sombre', en: 'The same label, very dark' },
    },
    {
      label: { fr: 'Floue', en: 'Blurred' },
      input: 'blurred',
      shown: { fr: 'La même étiquette floue', en: 'The same label, blurred' },
      fails: true,
      why: {
        fr: 'Les barres fines se sont fondues : aucune ligne ne lit de code, et rien n’est deviné.',
        en: 'The narrow bars have melted together: no line reads a code, and nothing is guessed.',
      },
    },
    {
      label: { fr: 'L’étiquette voisine', en: 'The neighbouring label' },
      input: 'neighbour',
      shown: { fr: 'L’étiquette visée est floue, sa voisine nette', en: 'The intended label is blurred, its neighbour sharp' },
      fails: true,
      why: {
        fr: 'Le numéro rendu est celui de la voisine, 2009998887776. Sa clé est juste, et le code ne peut pas savoir laquelle vous visiez.',
        en: 'The number returned is the neighbour’s, 2009998887776. Its check digit is right, and the code cannot know which one you meant.',
      },
    },
  ],
};
