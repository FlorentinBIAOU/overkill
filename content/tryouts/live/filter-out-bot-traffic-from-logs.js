/** Live tryout: which lines of this log are people? */
import { splitTraffic } from '../../snippets/filter-out-bot-traffic-from-logs/n0.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0) Chrome/139.0 Safari/537.36';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';
const line = (address, path, agent = CHROME, referrer = '-') =>
  `${address} - - [22/Dec/2026:10:00:00 +0100] "GET ${path} HTTP/1.1" 200 512 "${referrer}" "${agent}"`;
const person = [line('192.0.2.10', '/'), line('192.0.2.10', '/style.css'), line('192.0.2.10', '/tarifs', CHROME, 'https://exemple.test/')];
const silent = [1, 2, 3, 4, 5].map((i) => line('203.0.113.5', `/article/${i}`));

const T = {
  fr: {
    reasons: {
      'sends no user agent': 'aucun nom de navigateur',
      'name on the list of robots': 'nom sur la liste des robots',
      'only HEAD requests': 'uniquement des requêtes HEAD',
      'read robots.txt and loaded no static file': 'a lu robots.txt sans charger de fichier',
      'several pages, no static file, no referrer': 'plusieurs pages, aucun fichier, aucune page d’origine',
      'nothing marks it as a robot': 'rien ne le désigne comme robot',
    },
    columns: ['Adresse', 'Pages', 'Constat'],
    label: (p) => `${p.kept} page(s) comptée(s), ${p.removed} retirée(s)`,
    noFiles: 'Aucun fichier statique dans ce journal : la règle des pages sans fichier n’a pas été appliquée.',
    unread: 'Aucune ligne lisible : collez des lignes au format « combined ».',
  },
  en: {
    reasons: {
      'sends no user agent': 'sends no user agent',
      'name on the list of robots': 'name on the list of robots',
      'only HEAD requests': 'only HEAD requests',
      'read robots.txt and loaded no static file': 'read robots.txt and loaded no static file',
      'several pages, no static file, no referrer': 'several pages, no static file, no referrer',
      'nothing marks it as a robot': 'nothing marks it as a robot',
    },
    columns: ['Address', 'Pages', 'Finding'],
    label: (p) => `${p.kept} page(s) counted, ${p.removed} removed`,
    noFiles: 'No static file in this log: the rule on pages without files was not applied.',
    unread: 'No readable line: paste lines in the “combined” format.',
  },
};

export default {
  level: 'N0',
  note: {
    fr: 'Des lignes de journal au format « combined ». Les adresses sont des adresses de documentation.',
    en: 'Log lines in the “combined” format. The addresses are documentation addresses.',
  },
  run(input, lang) {
    const t = T[lang];
    const report = splitTraffic(input.slice(0, 20000));
    if (report.visitors.length === 0) return { error: t.unread };
    return {
      verdict: { label: t.label(report.pages), detail: report.filesLogged ? '' : t.noFiles },
      rows: {
        columns: t.columns,
        rows: report.visitors.map((r) => [r.address, String(r.pages), { v: t.reasons[r.reason], caught: r.robot }]),
      },
    };
  },
  cases: [
    {
      label: { fr: 'Une personne et un moteur', en: 'A person and a search engine' },
      input: [...person, line('198.51.100.7', '/', GOOGLEBOT)].join('\n'),
    },
    {
      label: { fr: 'Un script sous un nom de navigateur', en: 'A script under a browser’s name' },
      input: [...person, ...silent].join('\n'),
    },
    {
      label: { fr: 'Le même, qui charge la feuille de style', en: 'The same one, loading the style sheet' },
      input: [...person, line('203.0.113.5', '/style.css'), ...silent].join('\n'),
      fails: true,
      why: {
        fr: 'Son nom est celui d’un navigateur et il a chargé un fichier : rien dans le journal ne le sépare d’une personne.',
        en: 'It gives a browser’s name and loaded a file: nothing in the log separates it from a person.',
      },
    },
  ],
};
