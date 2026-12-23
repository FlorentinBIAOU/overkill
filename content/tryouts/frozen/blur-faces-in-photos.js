/**
 * Essai figé — couvrir les visages d'une photo.
 *
 * Aucun vrai visage : la photo est un dessin fait ici, où une pastille orange tient
 * lieu de visage. Le code est le vrai extrait ; YuNet est remplacé par un double qui
 * ne reconnaît que l'orange, dans la copie qu'on lui donne, réduite ou tournée.
 */
import sharp from 'sharp';

import { hideFaces } from '../../snippets/blur-faces-in-photos/n2.js';

const COLORS = { face: '#f08020', profile: '#2060c0' };

// Each line is « kind x y radius », in a 480 x 270 frame.
function draw(input) {
  const people = input.split('\n').map((line) => line.trim().split(/\s+/)).filter(([kind]) => kind in COLORS);
  const shapes = people.map(([kind, ...numbers]) => {
    const [x, y, r] = numbers.map(Number);
    return `<rect x="${x - r}" y="${y + r}" width="${2 * r}" height="${3 * r}" fill="#707070"/>`
      + `<circle cx="${x}" cy="${y}" r="${r}" fill="${COLORS[kind]}"/>`;
  });
  return Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270">'
    + `<rect width="480" height="270" fill="#dfe8ee"/>${shapes.join('')}</svg>`);
}

// The stand-in for YuNet: one rectangle per separate orange patch.
function detect({ data, width, height }) {
  const patches = [];
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 3;
      if (data[i] < 200 || data[i + 1] > 160 || data[i + 2] > 80) continue;
      const near = patches.find((p) => x >= p[0] - 12 && x <= p[2] + 12 && y <= p[3] + 4);
      if (!near) patches.push([x, y, x, y]);
      else [near[0], near[2], near[3]] = [Math.min(near[0], x), Math.max(near[2], x), y];
    }
  }
  return patches.map(([l, t, r, b]) => [l, t, r - l + 1, b - t + 1]);
}

const T = {
  fr: { done: 'Copie produite', detail: 'à regarder avant de publier', none: 'Aucune image rendue', alt: 'Le dessin rendu par le code, avec ses aplats noirs' },
  en: { done: 'Copy produced', detail: 'to be looked at before publishing', none: 'No picture returned', alt: 'The drawing returned by the code, with its black blocks' },
};

export default {
  level: 'N2',

  note: {
    fr: 'Une pastille tient lieu de visage. Le détecteur YuNet est remplacé par un double qui ne reconnaît que les pastilles orange : cet essai montre ce que le code fait des rectangles, pas ce que YuNet sait trouver.',
    en: 'A disc stands for a face. The YuNet detector is replaced by a double that only recognises orange discs: this tryout shows what the code does with the rectangles, not what YuNet can find.',
  },

  async run(input, lang, cas) {
    // A phone held sideways stores the pixels turned, and a tag that says so.
    const stored = sharp(draw(input)).rotate(cas?.turned ? 270 : 0);
    const photo = await stored.jpeg().withMetadata({ orientation: cas?.turned ? 6 : 1 }).toBuffer();
    const { image, reason } = await hideFaces(photo, detect);
    if (!image) return { verdict: { label: T[lang].none, detail: reason } };
    const { width, height } = await sharp(image).metadata();
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`
      + `<image width="${width}" height="${height}" href="data:image/jpeg;base64,${image.toString('base64')}"/></svg>`;
    return { verdict: { label: T[lang].done, detail: T[lang].detail }, image: { svg, alt: T[lang].alt } };
  },

  cases: [
    {
      label: { fr: 'Une personne de face', en: 'One person facing the camera' },
      input: 'face 240 100 40',
      shown: { fr: 'Un dessin avec une pastille orange', en: 'A drawing with one orange disc' },
    },
    {
      label: { fr: 'Trois personnes, dont une au fond', en: 'Three people, one in the back' },
      input: 'face 90 110 36\nface 250 90 34\nface 400 60 9',
      shown: { fr: 'Trois pastilles orange, dont une petite', en: 'Three orange discs, one of them small' },
    },
    {
      label: { fr: 'Une photo prise téléphone tourné', en: 'A photo taken with the phone turned' },
      input: 'face 240 100 40',
      turned: true,
      shown: { fr: 'Le premier dessin, enregistré couché avec sa balise d’orientation', en: 'The first drawing, stored sideways with its orientation tag' },
    },
    {
      label: { fr: 'Une photo où rien n’est trouvé', en: 'A photo where nothing is found' },
      input: 'paysage',
      shown: { fr: 'Un dessin sans personne', en: 'A drawing with nobody in it' },
    },
    {
      label: { fr: 'Un profil au bout de la rangée', en: 'A profile at the end of the row' },
      input: 'face 120 100 38\nprofile 370 100 38',
      shown: { fr: 'Une pastille orange, et une bleue que le double ne reconnaît pas', en: 'One orange disc, and a blue one the double does not recognise' },
      fails: true,
      why: {
        fr: 'Le détecteur n’a rendu qu’un rectangle : l’autre personne reste visible, et la copie est rendue comme les autres. Le code ne peut pas signaler un visage qu’il n’a pas vu.',
        en: 'The detector returned a single rectangle: the other person stays visible, and the copy comes back like any other. The code cannot report a face it has not seen.',
      },
    },
  ],
};
