import test from 'node:test';
import assert from 'node:assert/strict';

import { BATCH, MAX_PAGES, checkDependencies } from './n0.js';

// Identifiants rendus par OSV.dev le 22 décembre 2026, trois au plus par version.
const OSV = {
  'PyPI pillow 9.0.0': ['GHSA-22hg-r758-rrw9', 'GHSA-254f-3936-288h', 'GHSA-27h8-gf7j-v5hc'],
  'PyPI Django 4.2.9': ['GHSA-2mcm-79hx-8fxw', 'GHSA-33mw-q7rj-mjwj'],
  'npm express 4.17.1': ['GHSA-qw6h-vgh9-j6wx', 'GHSA-rv95-896h-c2vc'],
  'npm @babel/traverse 7.23.0': ['GHSA-67hx-6x53-jw92'],
};

/** Double d'OSV.dev : ce qu'il ne connaît pas revient vide, comme le vrai. */
const osv = async (queries) => ({
  results: queries.map((q) => {
    const ids = OSV[[q.package.ecosystem, q.package.name, q.version].join(' ')];
    return ids ? { vulns: ids.map((id) => ({ id })) } : {};
  }),
});
const down = async () => { throw new Error('OSV ne répond pas'); };
const check = (text, fetchBatch = osv) => checkDependencies(text, fetchBatch);
const reasons = (report) => report.skipped.map((s) => [s.entry, s.reason]);
const spy = (sent) => async (queries) => { sent.push(...queries); return osv(queries); };

const LOCK = JSON.stringify({ lockfileVersion: 3, packages: {
  '': { name: 'app' },
  'node_modules/express': { version: '4.17.1', resolved: 'https://registry.npmjs.org/express/-/express-4.17.1.tgz' },
  'node_modules/express/node_modules/@babel/traverse': { version: '7.23.0' },
  'node_modules/ma-lib': { version: '1.0.0', resolved: 'git+ssh://git@github.com/x/y.git#abc' },
  'node_modules/atelier': { resolved: 'packages/atelier', link: true },
} });

test('cas nominal : requirements', async () => {
  assert.deepEqual(await check('Django==4.2.9\nasgiref==3.8.1\n'), {
    decision: 'affected', checked: 2, skipped: [],
    affected: [{ name: 'Django', version: '4.2.9', ids: ['GHSA-2mcm-79hx-8fxw', 'GHSA-33mw-q7rj-mjwj'] }],
  });
  assert.equal((await check('asgiref==3.8.1\n')).decision, 'none-reported');
});

test('cas nominal : package-lock', async () => {
  const report = await check(LOCK);
  assert.deepEqual(report.affected.map((a) => [a.name, a.version]), [['express', '4.17.1'], ['@babel/traverse', '7.23.0']]);
  assert.equal(report.checked, 2);
  assert.deepEqual(reasons(report), [['node_modules/ma-lib', 'address-not-recognised'], ['node_modules/atelier', 'local-folder']]);
});

const REGISTRY = [
  ['lodash', '4.17.20', null, 'https://registry.npmjs.org/lodash/-/lodash-4.17.20.tgz'],
  ['lodash', '4.17.20', null, 'https://registry.yarnpkg.com/lodash/-/lodash-4.17.20.tgz#b44a9b6297bcb698f1c51a3545a2b3b368d59c52'],
  ['@babel/traverse', '7.23.0', null, 'https://registry.npmjs.org/@babel/traverse/-/traverse-7.23.0.tgz'],
  ['@babel/traverse', '7.23.0', null, 'https://registry.npmjs.org/@babel%2ftraverse/-/traverse-7.23.0.tgz'],
  ['@babel/traverse', '7.23.0', null, 'https://depot.example/artifactory/api/npm/npm/@babel/traverse/-/@babel/traverse-7.23.0.tgz'],
  ['lodash', '4.17.20', null, 'http://localhost:4873/lodash/-/lodash-4.17.20.tgz?a=1'],
  ['ancien-lodash', '4.17.20', 'lodash', 'https://registry.npmjs.org/lodash/-/lodash-4.17.20.tgz'],
  ['lodash', '4.17.20', null, null],
];
const OTHER = [
  ['ma-lib', '1.0.0', 'https://gitlab.com/groupe/ma-lib/-/archive/v1.0.0/ma-lib-v1.0.0.tar.gz'],
  ['lodash', '4.17.20', 'https://npm.pkg.github.com/download/lodash/4.17.20/abc'],
  ['ma-lib', '1.0.0', 'https://codeload.github.com/groupe/ma-lib/tar.gz/abc'],
  ['ma-lib', '1.0.0', 'git+https://gitlab.com/x/ma-lib/-/ma-lib-1.0.0.tgz'],
  ['ma-lib', '1.0.0', 'file:../ma-lib/-/ma-lib-1.0.0.tgz'],
  ['ma-lib', '1.0.0', 'https://exemple.test/a.tgz?x=/ma-lib/-/ma-lib-1.0.0.tgz'],
  ['ma-lib', '1.0.0', 'https://registry.npmjs.org/ma-lib/-/ma-lib-2.0.0.tgz'],
  ['utils', '1.0.0', 'https://registry.npmjs.org/@autre/utils/-/utils-1.0.0.tgz'],
];

test('ordinaire : une archive de registre est vérifiée', async () => {
  for (const [folder, version, name, address] of REGISTRY) {
    const sent = [];
    const text = JSON.stringify({ packages: { [`node_modules/${folder}`]: { version, name, resolved: address } } });
    const report = await check(text, spy(sent));
    assert.deepEqual([report.checked, report.skipped], [1, []], address);
    assert.deepEqual([sent[0].package.name, sent[0].version], [name ?? folder, version]);
  }
});

test('une autre adresse n’est jamais dite vérifiée', async () => {
  for (const [folder, version, resolved] of OTHER) {
    const entry = `node_modules/${folder}`;
    assert.deepEqual(await check(JSON.stringify({ packages: { [entry]: { version, resolved } } })),
      { decision: 'incomplete', checked: 0, affected: [], skipped: [{ entry, reason: 'address-not-recognised' }] });
  }
});

test('le numéro est celui de la ligne du fichier', async () => {
  const text = '\nurllib3==1.26.4 \\\n    --hash=sha256:aaaa \\\n    --hash=sha256:bbbb\n    # via requests\n'
    + 'flask>=2\nrequests>=2 \\\n    --hash=sha256:cccc\ndjango===4.2.9\n';
  for (const source of [text, text.replaceAll('\n', '\r\n'), String.fromCharCode(0xfeff) + text]) {
    const report = await check(source);
    assert.equal(report.checked, 1);
    assert.deepEqual(reasons(report), [6, 7, 9].map((n) => [`line ${n}`, 'not-an-exact-pin']));
  }
});

test('un commentaire fini par une barre n’avale pas la ligne suivante', async () => {
  const report = await check('# chemin C:\\outils\\\npillow==9.0.0\n');
  assert.deepEqual([report.decision, report.checked], ['affected', 1]);
});

test('point de rupture : un fork publié sous un autre nom revient vide', async () => {
  assert.deepEqual(await check('pillow-simd==9.0.0.post1'), { decision: 'none-reported', checked: 1, affected: [], skipped: [] });
});

test('point de rupture : témoin, pillow à la même version est signalé', async () => {
  assert.equal((await check('pillow==9.0.0')).decision, 'affected');
});

test('un nom inconnu d’OSV revient vide aussi', async () => {
  assert.equal((await check('acme-billing-interne==2.0.0')).decision, 'none-reported');
});

test('le code ne compare aucune version, il les envoie telles qu’écrites', async () => {
  assert.ok('4.2.9' > '4.2.28'); // 4.2.9 précède 4.2.28, un tri de texte dit l'inverse
  const sent = [];
  await check('django==4.2.9\ndjango==4.2.28', spy(sent));
  assert.deepEqual(sent.map((q) => q.version), ['4.2.9', '4.2.28']);
});

test('une ligne sans version exacte n’est pas dite saine', async () => {
  const report = await check('-r base.txt\nrequests>=2.0\nflask\ndjango==4.2.*\ngit+https://jeton:secret@exemple.test/x.git\n');
  assert.equal(report.decision, 'incomplete');
  assert.equal(report.checked, 0);
  assert.deepEqual(reasons(report), [1, 2, 3, 4, 5].map((n) => [`line ${n}`, 'not-an-exact-pin']));
  assert.ok(!JSON.stringify(report).includes('secret'));
});

test('formes ordinaires de requirements', async () => {
  const sent = [];
  const text = "# web\r\nuvicorn[standard]==0.30.0  # serveur\r\n\r\npywin32==306 ; sys_platform == 'win32'\r\n"
    + 'urllib3==1.26.4 \\\r\n    --hash=sha256:aaaa \\\r\n    --hash=sha256:bbbb\r\ntorch [cpu] == 2.1.0+cpu\r\n';
  const report = await check(text, spy(sent));
  assert.deepEqual(sent.map((q) => [q.package.name, q.version]),
    [['uvicorn', '0.30.0'], ['pywin32', '306'], ['urllib3', '1.26.4'], ['torch', '2.1.0+cpu']]);
  assert.deepEqual(report.skipped, []);
});

test('une version illisible n’est pas envoyée', async () => {
  const report = await check('requests==abc');
  assert.equal(report.decision, 'incomplete');
  assert.deepEqual(reasons(report), [['requests abc', 'version-not-readable']]);
  assert.deepEqual(reasons(await check('{"packages":{"node_modules/a":{}}}')), [['a', 'version-not-readable']]);
});

test('un service muet n’est jamais un résultat propre', async () => {
  const wrong = [down, async () => ({}), async () => ({ results: [] }), async () => ({ results: [null] }),
    async () => ({ code: 3, message: 'invalid query' })];
  for (const fetchBatch of wrong) {
    const report = await check('django==4.2.9', fetchBatch);
    assert.deepEqual([report.decision, report.checked], ['incomplete', 0]);
    assert.deepEqual(reasons(report), [['django 4.2.9', 'service-not-read']]);
  }
});

test('une panne au second lot garde ce qui a été trouvé', async () => {
  const calls = [];
  const fetchBatch = async (queries) => { calls.push(queries.length); return calls.length === 1 ? osv(queries) : down(); };
  const text = 'pillow==9.0.0\n' + Array.from({ length: BATCH }, (_, i) => `p${i}==1.0\n`).join('');
  const report = await check(text, fetchBatch);
  assert.deepEqual(calls, [BATCH, 1]);
  assert.deepEqual([report.decision, report.checked], ['affected', BATCH]);
  assert.deepEqual(reasons(report), [[`p${BATCH - 1} 1.0`, 'service-not-read']]);
});

test('les pages suivantes sont demandées', async () => {
  const fetchBatch = async (queries) => {
    if (!('page_token' in queries[0])) return { results: [{ next_page_token: 'suite' }] };
    assert.equal(queries[0].page_token, 'suite');
    return { results: [{ vulns: [{ id: 'GHSA-aaaa' }] }] };
  };
  const report = await check('django==4.2.9', fetchBatch);
  assert.deepEqual(report.affected[0].ids, ['GHSA-aaaa']);
  assert.equal(report.checked, 1);
});

test('des pages sans fin sont dites incomplètes', async () => {
  let calls = 0;
  const report = await check('django==4.2.9', async () => { calls += 1; return { results: [{ next_page_token: 'encore' }] }; });
  assert.equal(calls, MAX_PAGES);
  assert.equal(report.decision, 'incomplete');
  assert.deepEqual(reasons(report), [['django 4.2.9', 'answer-incomplete']]);
});

test('un fichier qui n’est pas un verrou est refusé', async () => {
  for (const text of ['{"name":"app","dependencies":{"lodash":"^4.17.20"}}', '{"lockfileVersion":1,"dependencies":{}}',
    '{pas du json', '{"packages": 3}', `{${'"a":{'.repeat(100000)}`]) {
    const report = await check(text);
    assert.equal(report.decision, 'incomplete');
    assert.deepEqual(reasons(report), [['file', 'file-not-read']]);
  }
});

test('production : vide', async () => {
  for (const text of ['', '  \n\n', '# rien\n', '{"packages": {"": {}}}']) {
    const report = await check(text);
    assert.equal(report.decision, 'incomplete');
    assert.deepEqual(reasons(report), [['file', 'no-package-read']]);
  }
});

test('production : encodage inattendu', async () => {
  assert.equal((await check(`${String.fromCharCode(0xfeff)}pillow==9.0.0`)).decision, 'affected');
  const utf16 = [...'\u{feff}pillow==9.0.0\r\n'].map((c) => String.fromCharCode(c.charCodeAt(0) & 255, c.charCodeAt(0) >> 8)).join('');
  assert.equal((await check(utf16)).decision, 'incomplete');
  assert.equal((await check(`pillow==9.0.0${String.fromCharCode(0x200b)}`)).decision, 'incomplete');
  assert.equal((await check('bibliothèque==1.0 🚀')).decision, 'incomplete');
});

test('production : gros fichier et lignes hostiles', async () => {
  const start = performance.now();
  assert.equal((await check(Array.from({ length: 20000 }, (_, i) => `p${i}==1.0\n`).join(''))).checked, 20000);
  for (const line of [`a${' '.repeat(50000)}x`, `a==1${' '.repeat(50000)}x`, `a==${'1.'.repeat(20000)}!x`,
    `a==1${'rc'.repeat(20000)}!`, 'a['.repeat(20000), `a==1${' --hash=x'.repeat(5000)} y`]) {
    assert.equal((await check(line)).decision, 'incomplete');
  }
  assert.ok(performance.now() - start < 20000);
});

test('le client par défaut envoie noms et versions et rien d’autre', async () => {
  const real = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, options) => {
    seen.push([url, options.method, JSON.parse(options.body)]);
    return { ok: true, json: async () => ({ results: [{}] }) };
  };
  try {
    assert.equal((await checkDependencies('django==4.2.9  # client Durand')).decision, 'none-reported');
    globalThis.fetch = async () => ({ ok: false, status: 503 });
    assert.deepEqual(reasons(await checkDependencies('django==4.2.9')), [['django 4.2.9', 'service-not-read']]);
  } finally {
    globalThis.fetch = real;
  }
  assert.deepEqual(seen, [['https://api.osv.dev/v1/querybatch', 'POST', { queries: [
    { package: { ecosystem: 'PyPI', name: 'django' }, version: '4.2.9' }] }]]);
});
