/**
 * Live tryout: who collected the catalogue?
 *
 * A log is too long to type, so each line gives a visitor and the product
 * numbers opened, in order: "1-60" is a run, "3x20" is page 3 opened 20 times.
 * The lines become visits, and the real snippet judges them.
 */
import { findScrapers } from '../../snippets/spot-a-visitor-scraping-a-whole-catalogue/n0.js';

const SIZE = 200;
const CATALOGUE = Array.from({ length: SIZE }, (_, i) => `/p/${i + 1}`);

const T = {
  fr: {
    reasons: {
      'on your list of known visitors': 'sur votre liste de visiteurs connus',
      'too few different pages to tell': 'trop peu de pages différentes pour se prononcer',
      'views gather on a few pages': 'les vues se concentrent sur quelques pages',
      'opened at least half of the catalogue, evenly': 'a ouvert au moins la moitié du catalogue, uniformément',
      'opened pages mostly in catalogue order, evenly': 'a suivi l’ordre du catalogue, uniformément',
      'neither half of the catalogue nor its order': 'ni la moitié du catalogue, ni son ordre',
    },
    columns: ['Visiteur', 'Pages différentes', 'Vues', 'Constat'],
    label: (n) => (n ? `${n} visiteur(s) à regarder` : 'Aucun visiteur signalé'),
    unread: 'Écrivez une ligne par visiteur : un nom, deux-points, puis des numéros de page de 1 à 200.',
  },
  en: {
    reasons: {
      'on your list of known visitors': 'on your list of known visitors',
      'too few different pages to tell': 'too few different pages to tell',
      'views gather on a few pages': 'views gather on a few pages',
      'opened at least half of the catalogue, evenly': 'opened at least half of the catalogue, evenly',
      'opened pages mostly in catalogue order, evenly': 'followed the catalogue order, evenly',
      'neither half of the catalogue nor its order': 'neither half of the catalogue nor its order',
    },
    columns: ['Visitor', 'Different pages', 'Views', 'Finding'],
    label: (n) => (n ? `${n} visitor(s) to look at` : 'No visitor flagged'),
    unread: 'Write one line per visitor: a name, a colon, then page numbers from 1 to 200.',
  },
};

function visitsFrom(text) {
  const visits = [];
  for (const line of text.slice(0, 5000).split('\n')) {
    const colon = line.lastIndexOf(':');
    if (colon < 1) continue;
    const visitor = line.slice(0, colon).trim();
    for (const [, from, to, times] of line.slice(colon + 1).matchAll(/(\d{1,3})(?:-(\d{1,3}))?(?:x(\d{1,3}))?/g)) {
      for (let n = Number(from); n <= Number(to ?? from); n += 1) {
        for (let k = 0; k < Number(times ?? 1); k += 1) visits.push([visitor, visits.length, `/p/${n}`]);
      }
    }
  }
  return visits;
}

const spread = Array.from({ length: 10 }, (_, i) => `198.51.100.${i + 1} : ${i * 20 + 1}-${i * 20 + 20}`).join('\n');

export default {
  level: 'N0',
  note: {
    fr: 'Un catalogue de 200 pages. Une ligne par visiteur : « 1-60 » veut dire les pages 1 à 60 dans l’ordre, « 3x20 » la page 3 ouverte vingt fois.',
    en: 'A catalogue of 200 pages. One line per visitor: “1-60” means pages 1 to 60 in order, “3x20” means page 3 opened twenty times.',
  },
  run(input, lang) {
    const t = T[lang];
    const { visitors } = findScrapers(visitsFrom(input), CATALOGUE);
    if (visitors.length === 0) return { error: t.unread };
    return {
      verdict: { label: t.label(visitors.filter((row) => row.suspect).length), detail: '' },
      rows: {
        columns: t.columns,
        rows: visitors.map((row) => [row.visitor, String(row.pages), String(row.views), { v: t.reasons[row.reason], caught: row.suspect }]),
      },
    };
  },
  cases: [
    {
      label: { fr: 'Un visiteur ordinaire, un aspirateur', en: 'An ordinary visitor, a scraper' },
      input: '203.0.113.4 : 12, 14, 12, 57, 3\n198.51.100.7 : 1-200',
    },
    {
      label: { fr: 'Un bureau derrière une même adresse', en: 'An office behind one address' },
      input: { fr: 'Bureau : 3x20, 7x15, 12x9, 20-79', en: 'Office : 3x20, 7x15, 12x9, 20-79' },
    },
    {
      label: { fr: 'Arrêté tôt, mais dans l’ordre', en: 'Stopped early, but in order' },
      input: '198.51.100.7 : 1-60\n203.0.113.9 : 80, 4, 33',
    },
    {
      label: { fr: 'Le même relevé réparti sur dix adresses', en: 'The same collection spread over ten addresses' },
      input: spread,
      fails: true,
      why: {
        fr: 'Les 200 pages sont parties, mais chaque adresse n’en a ouvert que 20 : prise seule, aucune ne se distingue d’un visiteur.',
        en: 'All 200 pages are gone, but each address opened only 20: taken alone, none stands out from a visitor.',
      },
    },
  ],
};
