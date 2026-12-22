import assert from 'node:assert/strict';
import { test } from 'node:test';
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
  assert.equal(reasons(report)['203.0.113.5'], 'several pages, no static file, no referrer');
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
    '203.0.113.3': 'read robots.txt and loaded no static file' });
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
