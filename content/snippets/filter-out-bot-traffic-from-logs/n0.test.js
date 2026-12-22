import assert from 'node:assert/strict';
import { test } from 'node:test';
import essai from '../../tryouts/live/filter-out-bot-traffic-from-logs.js';
import { splitTraffic } from './n0.js';

const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0 Safari/537.36';
const CUBOT = 'Mozilla/5.0 (Linux; Android 10; CUBOT X30) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36';
const GOOGLEBOT = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

const line = (address, path, agent = CHROME, referrer = '-', method = 'GET', status = 200) =>
  `${address} - - [22/Dec/2026:10:00:00 +0100] "${method} ${path} HTTP/1.1" ${status} 512 "${referrer}" "${agent}"`;
const person = (address = '192.0.2.10', agent = CHROME) => [line(address, '/', agent),
  line(address, '/style.css', agent), line(address, '/tarifs', agent, 'https://exemple.test/')];
const silent = (address, count, referrer = '-') =>
  Array.from({ length: count }, (_, i) => line(address, `/article/${i}`, CHROME, referrer));
const split = (lines, options) => splitTraffic(lines.join('\n'), options);
const reasons = (report) => Object.fromEntries(report.visitors.map((r) => [r.address, r.reason]));

test('cas nominal : une personne et un moteur', () => {
  const report = split([...person(), line('198.51.100.7', '/', GOOGLEBOT)]);
  assert.deepEqual(report.pages, { kept: 2, removed: 1 });
  assert.deepEqual(reasons(report), { '192.0.2.10': 'nothing marks it as a robot', '198.51.100.7': 'name on the list of robots' });
  assert.deepEqual([report.unreadable, report.filesLogged], [0, true]);
});

test('point de rupture : un navigateur piloté qui charge les fichiers est compté', () => {
  const robot = [line('203.0.113.5', '/style.css'), ...silent('203.0.113.5', 200)];
  assert.deepEqual(split(robot).pages, { kept: 200, removed: 0 });
});

test('point de rupture : témoin, le même sans fichier est retiré', () => {
  const report = split([...person(), ...silent('203.0.113.5', 200)]);
  assert.deepEqual(report.pages, { kept: 2, removed: 200 });
  assert.equal(reasons(report)['203.0.113.5'], 'several pages, no static file loaded, no referrer');
});

test('angle mort : une page d’origine, ou quatre pages par adresse', () => {
  assert.deepEqual(split([...person(), ...silent('203.0.113.5', 50, 'https://exemple.test/')]).pages, { kept: 52, removed: 0 });
  const spread = Array.from({ length: 40 }, (_, i) => silent(`203.0.113.${i}`, 4)).flat();
  assert.deepEqual(split([...person(), ...spread]).pages, { kept: 162, removed: 0 });
});

test('limite : cinq pages sans fichier', () => {
  assert.equal(split([...person(), ...silent('203.0.113.5', 4)]).pages.removed, 0);
  assert.equal(split([...person(), ...silent('203.0.113.5', 5)]).pages.removed, 5);
});

test('une visite revenue avec son cache reste comptée', () => {
  assert.equal(split([...person(), ...silent('192.0.2.20', 8, 'https://exemple.test/')]).pages.removed, 0);
});

test('journal sans fichier statique : la règle n’est pas appliquée et c’est dit', () => {
  const report = split(silent('203.0.113.5', 50));
  assert.equal(report.filesLogged, false);
  assert.deepEqual(report.pages, { kept: 50, removed: 0 });
});

test('les trois autres conduites', () => {
  const report = split([line('203.0.113.1', '/', '-'), line('203.0.113.2', '/', CHROME, '-', 'HEAD'),
    line('203.0.113.3', '/robots.txt'), line('203.0.113.3', '/')]);
  assert.deepEqual(reasons(report), { '203.0.113.1': 'sends no user agent', '203.0.113.2': 'only HEAD requests',
    '203.0.113.3': 'asked for robots.txt and loaded no static file' });
});

test('un curieux qui ouvre robots.txt avec un navigateur reste compté', () => {
  assert.deepEqual(split([...person(), line('192.0.2.10', '/robots.txt')]).pages, { kept: 2, removed: 0 });
});

test('le téléphone CUBOT n’est pas un robot, et okhttp non plus', () => {
  assert.equal(split([...person('192.0.2.11', CUBOT), line('192.0.2.12', '/', 'okhttp/4.12.0')]).pages.removed, 0);
});

test('les noms manqués au premier essai sont retirés', () => {
  const names = ['Java/21', 'Feedly/1.0', 'Mozilla/5.0 (compatible; Zabbix)'];
  assert.deepEqual(split(names.map((name, i) => line(`203.0.113.${i}`, '/', name))).pages, { kept: 0, removed: 3 });
});

test('la liste de l’appelant remplace celle par défaut', () => {
  const hit = line('203.0.113.6', '/', 'MonSurveillant/1.0');
  assert.equal(split([hit]).pages.removed, 0);
  assert.equal(split([hit], { agents: ['monsurveillant'] }).pages.removed, 1);
});

test('point de rupture : un nom absent de la liste est compté', () => {
  const absent = 'Mozilla/5.0 (compatible; Google-InspectionTool/1.0)';
  const report = split([...person(), line('198.51.100.7', '/', absent), line('198.51.100.8', '/', GOOGLEBOT)]);
  assert.deepEqual(report.pages, { kept: 3, removed: 1 });
});

test('point de rupture : un lecteur aux fichiers en cache est retiré', () => {
  // Referrer-Policy: no-referrer, fichiers en cache : cinq pages, toutes retirées.
  assert.deepEqual(split([...person(), ...silent('192.0.2.20', 4)]).pages, { kept: 6, removed: 0 });
  for (const count of [5, 6]) {
    const report = split([...person(), ...silent('192.0.2.20', count)]);
    assert.deepEqual(report.pages, { kept: 2, removed: count });
    assert.equal(reasons(report)['192.0.2.20'], 'several pages, no static file loaded, no referrer');
  }
  // Témoins : la page d'origine transmise, ou un fichier revalidé.
  assert.deepEqual(split([...person(), ...silent('192.0.2.20', 6, 'https://exemple.test/')]).pages, { kept: 8, removed: 0 });
  const checked = line('192.0.2.20', '/style.css', CHROME, '-', 'GET', 304);
  assert.deepEqual(split([...person(), checked, ...silent('192.0.2.20', 6)]).pages, { kept: 8, removed: 0 });
});

test('une application okhttp est retirée à partir de cinq appels', () => {
  const calls = (count) => split([...person(),
    ...Array.from({ length: count }, (_, i) => line('192.0.2.12', `/api/commandes/${i}`, 'okhttp/4.12.0'))]).pages;
  assert.deepEqual(calls(4), { kept: 6, removed: 0 });
  assert.deepEqual(calls(6), { kept: 2, removed: 6 });
});

test('un lecteur en cache qui ouvre robots.txt est retiré dès la première page', () => {
  const report = split([line('192.0.2.20', '/'), line('192.0.2.20', '/robots.txt')]);
  assert.deepEqual([report.pages, report.filesLogged], [{ kept: 0, removed: 1 }, false]);
});

test('les fichiers statiques ne sont pas des pages', () => {
  const visit = (paths, options) => split(paths.map((path) => line('192.0.2.1', path)), options).pages.kept;
  assert.equal(visit(['/', '/a.css', '/fonts/inter.ttf', '/site.webmanifest', '/manifest.json', '/video/accueil.mp4', '/a.js.map', '/LOGO.PNG?v=2']), 1);
  // Annoncé : seule la fin du chemin décide.
  const others = ['/tarifs.pdf', '/feed.xml', '/api/panier', '/wiki/node.js'];
  assert.equal(visit(others), 3);
  assert.equal(visit(others, { files: ['.pdf', '.xml'] }), 2);
});

test('un fichier refusé, absent ou déplacé n’est pas chargé', () => {
  for (const status of [301, 302, 403, 404, 500]) {
    const robot = [line('203.0.113.5', '/wp-includes/x.js', CHROME, '-', 'GET', status), ...silent('203.0.113.5', 20)];
    assert.deepEqual(split([...person(), ...robot]).pages, { kept: 2, removed: 20 });
    assert.equal(split(robot).filesLogged, false);
  }
});

test('un fichier chargé en entier, en partie ou revalidé', () => {
  for (const status of [200, 206, 304]) {
    const report = split([line('192.0.2.1', '/video/accueil.mp4', CHROME, '-', 'GET', status), ...silent('192.0.2.1', 6)]);
    assert.deepEqual([report.pages.kept, report.filesLogged], [6, true]);
  }
  assert.equal(split([line('192.0.2.1', '/style.css', CHROME, '-', 'HEAD'), line('192.0.2.1', '/')]).filesLogged, false);
});

test('des noms ordinaires de robots sont sur la liste', () => {
  const names = ['Python-urllib/3.12', 'GoogleOther', 'Mediapartners-Google', 'ChatGPT-User/1.0', 'StatusCake'];
  assert.deepEqual(split(names.map((name, i) => line(`203.0.113.${i}`, '/', name))).pages, { kept: 0, removed: 5 });
});

test('production : une longue liste et un nom qui revient', () => {
  const hits = Array.from({ length: 50000 }, (_, i) => line(`198.51.${Math.floor(i / 250)}.${i % 250}`, '/'));
  const agents = Array.from({ length: 600 }, (_, k) => `inconnu-${k}[a-z]+/`);
  const start = performance.now();
  assert.equal(split(hits, { agents }).pages.kept, 50000);
  assert.ok(performance.now() - start < 20000);
});

test('zone d’essai : les cas répondent comme annoncé, le dernier échoue', () => {
  const expected = {
    fr: ['2 page(s) comptée(s), 1 retirée(s)', '2 page(s) comptée(s), 5 retirée(s)', '7 page(s) comptée(s), 0 retirée(s)', '2 page(s) comptée(s), 6 retirée(s)'],
    en: ['2 page(s) counted, 1 removed', '2 page(s) counted, 5 removed', '7 page(s) counted, 0 removed', '2 page(s) counted, 6 removed'],
  };
  for (const lang of ['fr', 'en']) {
    for (const eol of ['\n', '\r\n']) {
      const said = essai.cases.map((c) => essai.run(c.input.replaceAll('\n', eol), lang).verdict);
      assert.deepEqual(said.map((v) => v.label), expected[lang]);
      assert.ok(said.every((v) => v.detail === ''));
    }
    assert.ok(essai.run('', lang).error);
  }
  assert.ok(essai.cases.at(-1).fails);
});

test('zone d’essai : chaque raison du code est traduite', () => {
  const lines = [...essai.cases.flatMap((c) => c.input.split('\n')), line('203.0.113.1', '/', '-'),
    line('203.0.113.2', '/', CHROME, '-', 'HEAD'), line('203.0.113.3', '/robots.txt')];
  const cells = essai.run(lines.join('\n'), 'fr').rows.rows.map((row) => row[2].v);
  assert.ok(cells.every((cell) => typeof cell === 'string' && cell !== ''));
  assert.equal(new Set(cells).size, 6);
});

test('zone d’essai : la suite non lue et les lignes illisibles sont dites', () => {
  const long = Array.from({ length: 1000 }, (_, i) => line('192.0.2.1', `/page/${i}`)).join('\n');
  const { label, detail } = essai.run(long, 'fr').verdict;
  const read = Number.parseInt(label, 10);
  assert.ok(read > 0 && read < 1000);
  assert.ok(detail.includes(`${1000 - read} ligne(s) de la suite n’ont pas été lues`));
  assert.ok(!detail.includes('illisible'));
  assert.ok(essai.run(long, 'en').verdict.detail.includes(`the ${1000 - read} line(s) after that were not read`));
  const common = Array(5).fill('192.0.2.1 - - [22/Dec/2026:10:00:00 +0100] "GET / HTTP/1.1" 200 512');
  const mixed = [line('192.0.2.1', '/'), ...common].join('\n');
  assert.equal(essai.run(mixed, 'fr').verdict.label, '1 page(s) comptée(s), 0 retirée(s)');
  assert.ok(essai.run(mixed, 'fr').verdict.detail.includes('5 ligne(s) illisible(s), hors du compte'));
  assert.ok(essai.run(mixed, 'en').verdict.detail.includes('5 unreadable line(s), left out of the count'));
  // Rien de lisible dans la partie lue : la suite non lue est dite quand même.
  assert.ok(essai.run(`${`${common[0]}\n`.repeat(400)}${line('192.0.2.1', '/')}`, 'fr').error.includes('n’ont pas été lues'));
});

test('production : entrée vide', () => {
  assert.deepEqual(splitTraffic(''), { pages: { kept: 0, removed: 0 }, visitors: [], unreadable: 0, filesLogged: false });
});

test('production : lignes illisibles comptées et les autres lues', () => {
  const common = '192.0.2.1 - - [22/Dec/2026:10:00:00 +0100] "GET / HTTP/1.1" 200 512';
  const report = split([common, `vhost.test:443 ${line('192.0.2.1', '/')}`, 'x'.repeat(20000), line('192.0.2.2', '/')]);
  assert.deepEqual([report.unreadable, report.pages.kept], [3, 1]);
});

test('production : encodage, marque d’ordre, fins Windows et NFD', () => {
  const agent = ('Éclaireur 🤖' + String.fromCharCode(0x200b) + ' BOT').normalize('NFD');
  const report = splitTraffic(`${String.fromCharCode(0xfeff)}${line('192.0.2.1', '/', agent)}\r\n\r\n`);
  assert.deepEqual([report.unreadable, report.pages.removed], [0, 1]);
});

test('production : grand journal et ligne hostile', () => {
  const hits = Array.from({ length: 100000 }, (_, i) => line(`198.51.100.${i % 250}`, `/a/${i}`));
  hits.push(`192.0.2.9 - - [x] "GET / H" 200 1 "${'\\'.repeat(15000)}`);
  const start = performance.now();
  assert.equal(split(hits).unreadable, 1);
  assert.ok(performance.now() - start < 20000);
});
