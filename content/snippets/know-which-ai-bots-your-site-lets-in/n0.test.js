import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditRobots, BOTS } from './n0.js';

const BOM = String.fromCharCode(0xfeff);
const CLOSED = 'User-agent: *\nDisallow: /\n';
const NOT_A_PATH = 'not a path: it must start with /';
const NAME_NOT_READ = 'User-agent name missing or not read in full';
const WEB_PAGE = 'this is a web page, not a rules file';

const of = (text, bot, path = '/', bots) => auditRobots(text, [path], bots).bots.find((b) => b.bot === bot);
const allowed = (text, path = '/', bot = 'GPTBot') => of(text, bot, path).pages[0].allowed;
const reasons = (text) => auditRobots(text).ignored.map((i) => [i.line, i.reason]);

// --- Point de rupture

test('point de rupture : la page dite fermée à ChatGPT-User n’est qu’une demande', () => {
  const entry = of(CLOSED, 'ChatGPT-User');
  assert.equal(entry.pages[0].allowed, false);
  assert.equal(entry.may_ignore, true);
});

test('point de rupture : témoin, GPTBot est rapporté sans réserve', () => {
  const entry = of(CLOSED, 'GPTBot');
  assert.equal(entry.pages[0].allowed, false);
  assert.equal(entry.may_ignore, false);
});

test('point de rupture : Perplexity-User est rapporté avec la réserve de Perplexity', () => {
  const entry = of(CLOSED, 'Perplexity-User');
  assert.equal(entry.pages[0].allowed, false);
  assert.equal(entry.may_ignore, true);
});

test('les réserves sont celles que les éditeurs écrivent', () => {
  const marked = auditRobots('').bots.filter((b) => b.may_ignore).map((b) => b.bot);
  assert.deepEqual(marked, ['ChatGPT-User', 'Perplexity-User', 'meta-externalfetcher', 'Amzn-User']);
});

// --- Groupes et priorités, RFC 9309

test('un groupe nommé remplace le groupe étoile', () => {
  const text = 'User-agent: *\nDisallow: /admin/\n\nUser-agent: GPTBot\nDisallow: /blog/\n';
  assert.equal(allowed(text, '/admin/x'), true);
  assert.equal(allowed(text, '/admin/x', 'ClaudeBot'), false);
  assert.equal(of(text, 'GPTBot').group, 'gptbot');
  assert.equal(of(text, 'ClaudeBot').group, '*');
  assert.equal(of('', 'GPTBot').group, null);
});

test('les groupes d’un même robot sont réunis', () => {
  const text = 'User-agent: GPTBot\nDisallow: /a\n\nUser-agent: GPTBot\nDisallow: /b\n';
  assert.deepEqual(['/a', '/b', '/c'].map((p) => allowed(text, p)), [false, false, true]);
});

test('plusieurs robots partagent un groupe malgré ligne vide et sitemap', () => {
  const text = 'User-agent: GPTBot\n\nSitemap: https://example.com/s.xml\nUser-agent: CCBot\nDisallow: /\n';
  assert.equal(allowed(text), false);
  assert.equal(allowed(text, '/', 'CCBot'), false);
});

test('la règle la plus longue l’emporte et Allow gagne à égalité', () => {
  const text = 'User-agent: *\nDisallow: /\nAllow: /blog/\n';
  assert.deepEqual(of(text, 'GPTBot', '/blog/a').pages[0], { path: '/blog/a', allowed: true, rule: 'Allow: /blog/' });
  assert.equal(allowed(text, '/tarifs'), false);
  assert.equal(allowed('User-agent: *\nDisallow: /p\nAllow: /p\n', '/p'), true);
  assert.equal(allowed('User-agent: *\nAllow: /p\nDisallow: /p\n', '/p'), true);
});

test('étoile et fin de chemin', () => {
  const text = 'User-agent: *\nDisallow: /*.pdf$\nDisallow: /*?tri=\n';
  assert.equal(allowed(text, '/a.pdf'), false);
  assert.equal(allowed(text, '/a.pdf?x=1'), true);
  assert.equal(allowed(text, '/liste?tri=prix'), false);
  assert.equal(allowed('User-agent: *\nDisallow: /a*a$\n', '/a'), true);
  assert.equal(allowed('User-agent: *\nDisallow: /fin$\n', '/fin'), false);
  assert.equal(allowed('User-agent: *\nDisallow: /fin$\n', '/final'), true);
});

test('robots.txt reste toujours ouvert', () => {
  assert.equal(allowed(CLOSED, '/robots.txt'), true);
});

test('Applebot non nommé suit Googlebot', () => {
  const text = 'User-agent: Googlebot\nDisallow: /prive/\n';
  assert.equal(of(text, 'Applebot').group, 'googlebot');
  assert.equal(allowed(text, '/prive/a', 'Applebot'), false);
  assert.equal(allowed(text, '/prive/a', 'Applebot-Extended'), true);
});

test('un nom voisin ne compte pas', () => {
  assert.equal(allowed('User-agent: Claude\nDisallow: /\n', '/', 'ClaudeBot'), true);
  assert.equal(allowed('User-agent: Applebot\nDisallow: /\n', '/', 'Applebot-Extended'), true);
  assert.equal(allowed('User-agent: GPTBot/1.0\nDisallow: /\n'), false);
});

test('Amzn-SearchBot n’est pas dans la table', () => {
  assert.equal('Amzn-SearchBot' in BOTS, false);
});

test('chaque robot de la table est rapporté et la table se remplace', () => {
  assert.deepEqual(auditRobots('').bots.map((b) => b.bot), Object.keys(BOTS));
  const own = { Bytespider: '?' };
  assert.equal(of('User-agent: Bytespider\nDisallow: /\n', 'Bytespider', '/', own).group, 'bytespider');
  assert.equal('Bytespider' in BOTS, false);
  assert.deepEqual(['Google-Extended', 'Applebot-Extended'].map((b) => BOTS[b]), ['control', 'control']);
});

// --- Lignes non lues

test('les lignes non lues sont rendues avec leur raison', () => {
  const text = 'Disallow: /x\nUser-agent: GPTBot\nDisalow: /\nDisallow: admin\nbonjour\nUser-agent: 123\n';
  assert.deepEqual(reasons(text), [
    [1, 'rule before any User-agent'],
    [3, 'line not understood'],
    [4, 'path does not start with / or *'],
    [5, 'line not understood'],
    [6, NAME_NOT_READ],
  ]);
  assert.equal(allowed(text), true);
});

test('un nom de robot lu en partie est signalé', () => {
  const text = 'User-agent: GPTBot, ClaudeBot\nDisallow: /\n';
  assert.deepEqual([allowed(text), allowed(text, '/', 'ClaudeBot')], [false, true]);
  for (const name of ['GPTBot, ClaudeBot', 'GPTBot,ClaudeBot', 'GPTBot/1.0,ClaudeBot', 'GPTBot ClaudeBot', '*bot', '*/1.0', '* GPTBot', '123', 'MJ12bot', '']) {
    assert.deepEqual(reasons(`User-agent: ${name}\nDisallow: /\n`), [[1, NAME_NOT_READ]], name);
  }
  assert.equal(allowed('User-agent: *bot\nDisallow: /\n'), true);
  for (const name of ['GPTBot', '*', 'GPTBot/1.0', 'meta-externalagent', 'GPTBot # entraînement']) {
    assert.deepEqual(reasons(`User-agent: ${name}\nDisallow: /\n`), [], name);
  }
});

test('un groupe réduit à Crawl-delay est réuni au suivant', () => {
  const text = 'User-agent: GPTBot\nCrawl-delay: 10\n\nUser-agent: *\nDisallow: /admin\n';
  assert.equal(allowed(text, '/admin'), false);
  assert.equal(of(text, 'GPTBot').group, 'gptbot');
});

test('les préférences d’entraînement ne sont pas évaluées', () => {
  const text = 'User-agent: GPTBot\nContent-Usage: train-ai=n\nAllow: /\n\nUser-agent: __usage_ai-training\nDisallow: /\n';
  assert.deepEqual(reasons(text), [[2, 'line not understood']]);
  assert.equal(allowed(text), true);
});

test('une page web n’est pas lue comme un fichier de règles', () => {
  assert.deepEqual(auditRobots('<!doctype html><title>Accueil</title>'), { bots: [], warnings: [WEB_PAGE], ignored: [] });
});

// --- Production

test('production : entrée ordinaire', () => {
  const text = 'User-agent: *\nDisallow: /wp-admin/\nAllow: /wp-admin/admin-ajax.php\n';
  const report = auditRobots(text, ['/', '/wp-admin/x', '/wp-admin/admin-ajax.php']);
  assert.deepEqual(report.bots[0].pages.map((p) => p.allowed), [true, false, true]);
});

test('production : entrée vide', () => {
  assert.equal(allowed(''), true);
  assert.equal(allowed('User-agent: *\nDisallow:\n'), true);
  assert.deepEqual(auditRobots(CLOSED, []).bots[0].pages, []);
});

test('production : encodage, marque d’ordre, fins de ligne, casse et accents', () => {
  assert.equal(allowed(BOM + 'user-AGENT : gptbot\r\ndisallow : /\r\n'), false);
  assert.equal(allowed('User-agent: GPTBot\rDisallow: /\r'), false);
  const text = 'User-agent: *\nDisallow: /privé/\n';
  assert.equal(allowed(text, '/priv%c3%a9/a'), false);
  assert.equal(allowed(text, '/privé/a'), false);
  assert.equal(allowed(text, '/privé/a'.normalize('NFD')), true);
  assert.equal(allowed('User-agent: *\nDisallow: /%7Ea\n', '/~a'), false);
  assert.equal(allowed('User-agent: *\nDisallow: /Tarifs\n', '/tarifs'), true);
});

test('production : un chemin invalide n’arrête pas les autres', () => {
  const { pages } = auditRobots(CLOSED, ['blog', 'https://example.com/a', '/a']).bots[0];
  assert.deepEqual(pages.map((p) => p.allowed), [null, null, false]);
  assert.equal(pages[0].reason, NOT_A_PATH);
});

test('production : un fichier de plus de 500 Kio est lu en entier', () => {
  assert.equal(allowed('#'.repeat(500 * 1024) + '\nUser-agent: *\nDisallow: /\n'), false);
});

test('production : entrée hostile et grande', () => {
  const start = Date.now();
  const stars = 'User-agent: *\nDisallow: /' + '*a'.repeat(20000) + 'b\n';
  assert.equal(allowed(stars, '/' + 'a'.repeat(20000)), true);
  const big = 'User-agent: *\n' + Array.from({ length: 20000 }, (_, i) => 'Disallow: /p' + i + '/\n').join('');
  assert.equal(auditRobots(big, Array(50).fill('/p9/x')).bots[0].pages[0].allowed, false);
  assert.equal(auditRobots('x\n'.repeat(100000)).ignored.length, 20);
  assert.ok(Date.now() - start < 30000);
});
