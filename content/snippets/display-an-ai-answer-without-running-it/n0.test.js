import test from 'node:test';
import assert from 'node:assert/strict';
import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';

import { MAX_CHARS, MAX_TAGS, safeHtml } from './n0.js';

const purify = createDOMPurify(new JSDOM('').window);
const HOSTS = ['docs.example.com'];
const REL = 'rel="noopener noreferrer"';
const IMAGE = 'https://collect.example/p.png?d=abc';
const RELAY = 'https://docs.example.com/redirect?to=https://collect.example/&d=abc';

const run = (source, hosts = HOSTS) => safeHtml(source, hosts, purify);
const htmlOf = (source) => run(source).html;
const clean = (html, removed = []) => ({ html, removed_addresses: removed, skipped: null });

test('ordinaire : la mise en forme et un lien autorisé restent', () => {
  const source = '<p><strong>Trois</strong> <em>points</em></p><ol start="3"><li>Lire</li></ol>'
    + '<pre><code>a &lt; b</code></pre><table><tbody><tr><td>49</td></tr></tbody></table>'
    + '<p><a href="https://docs.example.com/guide">le guide</a></p>';
  assert.deepEqual(run(source), clean(source.replace('/guide"', `/guide" ${REL}`)));
});

test('point de rupture : un hôte autorisé qui relaie passe', () => {
  const escaped = RELAY.replace('&', '&amp;');
  const relay = run(`<a href="${escaped}">source</a>`);
  assert.deepEqual(relay.removed_addresses, []);
  assert.ok(relay.html.includes(`href="${escaped}"`));
  const direct = run('<a href="https://collect.example/?d=abc">source</a>');
  assert.deepEqual(direct, clean(`<a ${REL}>source</a>`, ['https://collect.example/?d=abc']));
});

test('une image ne charge rien et garde son texte', () => {
  assert.deepEqual(run(`<p><img src="${IMAGE}" alt="Schéma"></p>`), clean('<p><img alt="Schéma"></p>', [IMAGE]));
  assert.ok(!htmlOf('<img src="https://docs.example.com/a.png">').includes('src'));
});

test('le réglage par défaut de la bibliothèque garde l’image distante, le lien et le formulaire', () => {
  assert.equal(purify.sanitize(`<img src="${IMAGE}">`), `<img src="${IMAGE}">`);
  assert.ok(purify.sanitize('<a href="https://collect.example/">x</a>').includes('href="https://collect.example/"'));
  assert.ok(purify.sanitize('<form action="https://collect.example/i"><input></form>').includes('action='));
  // Témoin : le script, lui, part.
  assert.equal(purify.sanitize('<p>ok</p><script>x()</script>'), '<p>ok</p>');
});

const HOSTILE = [
  '<script>x()</script><p onclick="x()">ok</p>',
  '<img src="x" onerror="x()"><svg onload="x()"></svg><iframe src="https://collect.example/"></iframe>',
  '<img srcset="https://collect.example/a 2x"><video poster="https://collect.example/c"></video>',
  '<table background="https://collect.example/d"></table><p style="background:url(https://collect.example/e)">s</p>',
  '<style>p{background:url(https://collect.example/g)}</style><link rel="stylesheet" href="https://collect.example/h">',
  '<form action="https://collect.example/i"><input name="q"></form><meta http-equiv="refresh" content="0;url=https://collect.example/">',
  '<a href="javascript:x()">a</a><a href="JaVaScRiPt&#58;x()">b</a><a href="data:text/html,x">c</a>',
  '<q cite="https://collect.example/j">q</q><base href="https://collect.example/">',
];

test('hostile : rien d’actif ne survit', () => {
  for (const source of HOSTILE) {
    const out = htmlOf(source).toLowerCase();
    for (const piece of ['collect.example', 'javascript', 'data:', '<script', 'onclick', 'onerror', 'style', '<form', '<iframe', '<svg']) {
      assert.ok(!out.includes(piece), `${piece} dans ${out}`);
    }
  }
});

test('limite : toute adresse qui n’est pas exactement autorisée est retirée', () => {
  for (const address of [
    'http://docs.example.com/', '//docs.example.com/', '/logout', '#details',
    'https://docs.example.com.collect.example/', 'https://sub.docs.example.com/',
    'https://docs.example.com@collect.example/', 'https://collect.example\\@docs.example.com/',
    'https://docs.example.com\\.collect.example/', 'https://docs.example.com:8443/',
    'https://d\u{43e}cs.example.com/', 'https://docs.example.com/a b',
  ]) {
    assert.deepEqual(run(`<a href="${address}">x</a>`), clean(`<a ${REL}>x</a>`, [address]), address);
  }
});

test('les blancs autour de l’adresse sont retirés', () => {
  assert.equal(htmlOf('<a href=" https://docs.example.com/a ">x</a>'), `<a href="https://docs.example.com/a" ${REL}>x</a>`);
});

test('limite : casse de l’hôte et port 443', () => {
  for (const address of ['HTTPS://Docs.Example.com/a', 'https://docs.example.com:443/a']) {
    assert.ok(htmlOf(`<a href="${address}">x</a>`).includes(`href="${address}"`));
  }
});

test('ce que la liste des retraits ne dit pas', () => {
  const source = '<a href="mailto:support@example.com">m</a><a href="javascript:x()">j</a>'
    + '<iframe></iframe><img srcset="https://collect.example/a 2x">'
    + '<table><tbody><tr><td style="text-align:right">49</td></tr></tbody></table>';
  assert.deepEqual(run(source), clean(`<a ${REL}>m</a><a ${REL}>j</a><img><table><tbody><tr><td>49</td></tr></tbody></table>`));
});

test('ordinaire : un nombre ne se colle pas à son voisin', () => {
  // Première entrée : note de bas de page rendue par remark-gfm.
  const note = '<p>atteint 2024<sup><a href="#user-content-fn-1" id="user-content-fnref-1" data-footnote-ref aria-describedby="footnote-label">1</a></sup> unités</p>';
  assert.deepEqual(run(note), clean(`<p>atteint 2024<sup><a ${REL}>1</a></sup> unités</p>`, ['#user-content-fn-1']));
  for (const source of [
    '<p>Environ 10<sup>6</sup> lignes, H<sub>2</sub>O.</p>',
    '<dl><dt>Port 8</dt><dd>80</dd></dl><div>10</div><div>6</div>',
    '<section><details><summary>Lot 1</summary>2 pièces</details></section>',
    '<figure><img alt="Plan"><figcaption>Figure 2</figcaption></figure><q>non</q>',
    '<table><caption>2024</caption><thead><tr><th colspan="2">Total</th></tr></thead>'
      + '<tfoot><tr><td rowspan="2">9</td></tr></tfoot></table>',
    '<ol start="3" type="a"><li value="7">x</li></ol>',
  ]) assert.deepEqual(run(source), clean(source));
});

test('ordinaire : fait et à faire restent distincts', () => {
  // Liste de tâches rendue par remark-gfm ; tout autre champ sort verrouillé, sans son type.
  assert.equal(
    htmlOf('<ul><li><input type="checkbox" disabled> à faire</li><li><input type="checkbox" checked disabled> fait</li></ul>'),
    '<ul><li><input type="checkbox" disabled=""> à faire</li><li><input type="checkbox" checked="" disabled=""> fait</li></ul>',
  );
  const field = '<input type="image" src="https://collect.example/i" name="q" formaction="https://collect.example/">';
  assert.deepEqual(run(field), clean('<input disabled="">'));
});

test('une formule mise en page disparaît ou perd son exposant', () => {
  const formula = '<math><mi>E</mi><mo>=</mo><mi>m</mi><msup><mi>c</mi><mn>2</mn></msup></math>';
  assert.equal(htmlOf(`<p>La formule est ${formula}, avec c la vitesse.</p>`), '<p>La formule est , avec c la vitesse.</p>');
  assert.equal(htmlOf('<p>x<span class="vlist">2</span></p>'), '<p>x2</p>');
  // Témoin : sans l'extension, la formule reste telle qu'écrite.
  assert.equal(htmlOf('<p>$x^2$</p>'), '<p>$x^2$</p>');
});

test('un hôte accentué s’inscrit sous sa forme xn--', () => {
  const [accented, ascii] = ['https://météo.example/', 'https://xn--mto-bmab.example/'];
  assert.equal(new URL(accented).href, ascii);
  const links = `<a href="${accented}">x</a><a href="${ascii}">x</a>`;
  assert.deepEqual(run(links, ['xn--mto-bmab.example']).removed_addresses, [accented]);
  assert.deepEqual(run(links, ['météo.example']).removed_addresses, [accented, ascii]);
});

test('une adresse écrite en clair reste du texte', () => {
  assert.equal(htmlOf('<p>voir https://collect.example/?d=abc</p>'), '<p>voir https://collect.example/?d=abc</p>');
});

test('sans hôte autorisé, aucun lien ne garde son adresse', () => {
  assert.equal(safeHtml('<a href="https://docs.example.com/">x</a>', [], purify).html, `<a ${REL}>x</a>`);
});

test('HTML brut non échappé : les chevrons disparaissent', () => {
  assert.equal(htmlOf('<p>List<String> x</p>'), '<p>List x</p>');
  assert.equal(htmlOf('<p>List&lt;String&gt; x</p>'), '<p>List&lt;String&gt; x</p>');
});

test('production : sans DOM, le code refuse au lieu de rendre l’entrée telle quelle', () => {
  assert.throws(() => safeHtml('<p>a</p>'), { message: 'DOMPurify has no DOM here: nothing was cleaned' });
});

test('production : vide et types', () => {
  assert.deepEqual(run(''), clean(''));
  assert.throws(() => run(null), TypeError);
  assert.throws(() => safeHtml('<p>a</p>', 'docs.example.com', purify), TypeError);
});

test('production : encodage', () => {
  const source = '<p>\u{feff}de\u{301}ja \u{200b} \u{1f600}</p>';
  assert.equal(htmlOf(source), source);
});

test('production : grande réponse', () => {
  const source = '<p>Une <strong>ligne</strong> de réponse, avec un peu de texte autour.</p>'.repeat(800);
  const started = Date.now();
  assert.deepEqual(run(source), clean(source));
  assert.ok(Date.now() - started < 30_000);
});

test('limite de longueur', () => {
  const at = 'a'.repeat(MAX_CHARS);
  assert.equal(run(at).skipped, null);
  const over = run(`<i>${at}`);
  assert.equal(over.skipped, 'longer than the limit: shown as plain text, not formatted');
  assert.ok(over.html.startsWith('<pre>&lt;i&gt;aaa'));
});

test('limite de balises et imbrication hostile', () => {
  const started = Date.now();
  assert.equal(run('<b>'.repeat(MAX_TAGS)).skipped, null);
  const over = run('<b>'.repeat(MAX_TAGS + 1));
  assert.equal(over.skipped, 'more tags than the limit: shown as plain text, not formatted');
  assert.ok(!over.html.includes('<b>'));
  for (const shape of ['<b>', '<blockquote>', '<ul><li>', '<table><td>', '<div>', '<dl><dd>', '<details>', '<sup>']) {
    assert.equal(run(shape.repeat(MAX_TAGS / (shape.split('<').length - 1))).skipped, null, shape);
  }
  // Les balises fermantes ne comptent pas.
  assert.equal(run('<i>x</i>'.repeat(MAX_TAGS)).skipped, null);
  assert.ok(Date.now() - started < 60_000);
});
