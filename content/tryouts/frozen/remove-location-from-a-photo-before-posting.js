/**
 * Frozen tryout — remove the location from a photo.
 *
 * The snippet takes bytes, and the field takes text: each line of the input names
 * one block of a small synthetic JPEG built here, at build time, and handed to
 * the real snippet. The coordinates are those of the Eiffel Tower, a public place.
 * A « sign » line stands for what is visible in the picture: it adds no block,
 * because visible things live in the compressed pixels, which are never read.
 */
import { stripLocation } from '../../snippets/remove-location-from-a-photo-before-posting/n0.js';

const segment = (marker, body) => {
  const content = Buffer.from(body, 'latin1');
  return Buffer.concat([Buffer.from([0xff, marker, 0, content.length + 2]), content]);
};

// Orientation 6 and a pointer to a GPS directory: 48° 51' 30" N.
const EXIF = 'Exif\0\0MM\0*\0\0\0\x08\0\x02'
  + '\x01\x12\0\x03\0\0\0\x01\0\x06\0\0'
  + '\x88\x25\0\x04\0\0\0\x01\0\0\0\x26' + '\0\0\0\0'
  + '\0\x01\0\x02\0\x05\0\0\0\x03\0\0\0\x38' + '\0\0\0\0'
  + '\0\0\0\x30\0\0\0\x01\0\0\0\x33\0\0\0\x01\0\0\0\x1e\0\0\0\x01';

const BLOCKS = {
  exif: segment(0xe1, EXIF),
  xmp: segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0<x exif:GPSLatitude="48,51.5N"/>'),
  iptc: segment(0xed, 'Photoshop 3.0\0City: Paris'),
  comment: segment(0xfe, '48.8582 N 2.2945 E'),
  icc: segment(0xe2, 'ICC_PROFILE\0\x01\x01demo'),
};
// A one-component scan: enough structure for the snippet, which never decodes it.
const PICTURE = Buffer.concat([segment(0xda, '\x01\x01\0\0\x3f\0'), Buffer.from([0x2a, 0x7f, 0xff, 0xd9])]);
const VIDEO = Buffer.from('\0\0\0\x18ftypmp42 xyz+48.8582+002.2945/', 'latin1');

const T = {
  fr: {
    columns: ['Ce que la photo porte', 'Dans le fichier rendu'],
    names: { exif: 'Bloc EXIF (GPS, orientation 6)', xmp: 'Bloc XMP (GPS)', iptc: 'Ville en IPTC', comment: 'Coordonnées en commentaire', icc: 'Profil de couleur', video: 'Vidéo collée après l’image', sign: 'Plaque de rue visible à l’image' },
    gone: 'retiré', kept: 'conservé',
    done: 'Copie produite', turned: (n) => `orientation ${n} conservée, données de l’image recopiées`,
    refused: 'Refusé, aucune copie',
  },
  en: {
    columns: ['What the photo carries', 'In the returned file'],
    names: { exif: 'EXIF block (GPS, orientation 6)', xmp: 'XMP block (GPS)', iptc: 'City in IPTC', comment: 'Coordinates in a comment', icc: 'Colour profile', video: 'Video appended after the picture', sign: 'Street sign visible in the picture' },
    gone: 'removed', kept: 'kept',
    done: 'Copy produced', turned: (n) => `orientation ${n} kept, picture data copied over`,
    refused: 'Refused, no copy',
  },
};

export default {
  level: 'N0',

  note: {
    fr: 'La photo est un petit fichier synthétique fabriqué à la construction du site, puis traité par l’extrait tel quel. Chaque ligne du champ nomme un bloc qu’elle contient ; « sign » désigne ce qu’on voit à l’image.',
    en: 'The photo is a small synthetic file built when the site is built, then processed by the snippet as it is. Each line of the field names a block it holds; “sign” stands for what can be seen in the picture.',
  },

  run(input, lang) {
    const t = T[lang];
    const lines = input.split('\n').map((l) => l.trim()).filter((l) => l in t.names);
    const head = lines.includes('heic') ? '\0\0\0\x18ftypheic' : '\xff\xd8';
    const photo = Buffer.concat([Buffer.from(head, 'latin1'),
      ...lines.map((l) => BLOCKS[l]).filter(Boolean), PICTURE,
      lines.includes('video') ? VIDEO : Buffer.alloc(0)]);
    const result = stripLocation(photo);
    if (!result.ok) return { verdict: { label: t.refused, detail: result.reason } };
    const out = result.image.toString('latin1');
    const rows = lines.map((l) => {
      const part = l === 'video' ? VIDEO : BLOCKS[l];
      const kept = l === 'sign' || out.includes(part.toString('latin1'));
      return [t.names[l], { v: kept ? t.kept : t.gone, caught: !kept }];
    });
    return {
      rows: { columns: t.columns, rows },
      verdict: { label: t.done, detail: t.turned(result.orientation) },
    };
  },

  cases: [
    { label: { fr: 'Une photo de téléphone', en: 'A phone photo' }, input: 'exif\nicc' },
    { label: { fr: 'La position rangée à quatre endroits', en: 'The location stored in four places' }, input: 'exif\nxmp\niptc\ncomment' },
    { label: { fr: 'Une photo suivie d’une vidéo', en: 'A photo followed by a video' }, input: 'exif\nvideo' },
    { label: { fr: 'Rien à retirer', en: 'Nothing to remove' }, input: 'icc' },
    {
      label: { fr: 'Une plaque de rue dans le cadre', en: 'A street sign in the frame' },
      input: 'exif\nsign',
      fails: true,
      why: {
        fr: 'Les coordonnées sont parties, mais la plaque fait partie de l’image, que ce code recopie sans la regarder. La copie est annoncée réussie alors que le lieu se lit toujours.',
        en: 'The coordinates are gone, but the sign is part of the picture, which this code copies without looking at it. The copy is reported as a success while the place can still be read.',
      },
    },
  ],
};
