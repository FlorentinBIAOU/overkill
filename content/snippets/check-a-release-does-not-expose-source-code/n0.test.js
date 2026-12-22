import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { inspectDirectory, inspectRelease, MAX_BYTES } from './n0.js';

const COMMENT = '// Margin applied before the public price: do not publish.';
const CODE = COMMENT + '\nexport function price(cost) {\n  return cost * 1.4;\n}\n';
const BOM = String.fromCharCode(0xfeff);
const ENV = 'environment file';
const VCS = 'version control data';
const SOURCE = 'source file, by its extension';
const FULL = 'source map carrying original source';
const NAMES = 'source map without original source';
const BAD_MAP = 'map file that is not a readable source map';
const BAD_INLINE = 'inline source map that could not be read';
const NOTHING = 'no file to check';
const UNREAD = 'content not checked';

const sourceMap = (contents = [CODE], extra = {}) => JSON.stringify({
  version: 3, sources: ['../src/pricing.ts'], mappings: 'AAAA', ...extra,
  ...(contents === null ? {} : { sourcesContent: contents }),
});
const dataUrl = (text) => 'data:application/json;base64,' + Buffer.from(text).toString('base64');
const bytes = (text) => (typeof text === 'string' ? Buffer.from(text) : text);
const pairs = (result) => result.findings.map((f) => [f.path, f.reason]);
const reasons = (...files) => pairs(inspectRelease(files.map(([path, text]) => [path, bytes(text)])));
const one = (path, text = '') => reasons([path, text]).map(([, reason]) => reason);
const temporary = (body) => {
  const root = mkdtempSync(join(tmpdir(), 'release-'));
  try {
    body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

// --- Point de rupture

test('point de rupture : un original sous un nom ordinaire passe', () => {
  const result = inspectRelease([['lib/pricing.js', bytes(CODE)], ['package.json', bytes('{}')]]);
  assert.deepEqual(result, { ok: true, checked: 2, findings: [] });
});

test('point de rupture : témoin, les mêmes lignes en ts ou dans une carte', () => {
  assert.deepEqual(one('lib/pricing.ts', CODE), [SOURCE]);
  assert.deepEqual(one('lib/pricing.js.map', sourceMap()), [FULL]);
});

// --- Affirmations

test('le paquet ordinaire : env, carte et source', () => {
  assert.deepEqual(reasons(
    ['package.json', '{}'], ['.env', 'API_TOKEN=example'], ['out/a.js', 'price()\n//# sourceMappingURL=a.js.map\n'],
    ['out/a.js.map', sourceMap()], ['src/pricing.ts', CODE],
  ), [['.env', ENV], ['out/a.js.map', FULL], ['src/pricing.ts', SOURCE]]);
});

test('la carte se reconnaît au contenu et non au nom', () => {
  for (const path of ['a.js.map', 'a.json', 'chunk-7f3a', 'a.txt']) assert.deepEqual(one(path, sourceMap()), [FULL]);
  assert.deepEqual(one('data.json', '{"sources": ["press release"]}'), []);
});

test('une carte sans sourcesContent liste les noms', () => {
  for (const contents of [null, [], [null, '  ']]) assert.deepEqual(one('a.map', sourceMap(contents)), [NAMES]);
  // The shape InfoQ describes: a map pointing at originals stored elsewhere.
  assert.deepEqual(one('cli.js.map', sourceMap(null, { sourceRoot: 'https://example.invalid/src/' })), [NAMES]);
});

test("la marque d'ordre des octets est tolérée", () => {
  assert.deepEqual(one('a.map', BOM + sourceMap()), [FULL]);
});

test('non vu : carte indexée et préfixe, sauf nom en map', () => {
  const indexed = JSON.stringify({ version: 3, sections: [{ map: JSON.parse(sourceMap()) }] });
  for (const text of [indexed, ")]}'\n" + sourceMap()]) {
    assert.deepEqual(one('a.json', text), []);
    assert.deepEqual(one('a.map', text), [BAD_MAP]);
  }
});

test("un fichier map qui n'est pas une carte est dit tel", () => {
  for (const text of ['', 'not json', '[1]', '{"layers": []}', '{"sources": 3, "mappings": ""}']) {
    assert.deepEqual(one('level.map', text), [BAD_MAP]);
  }
});

test('les cartes écrites dans le fichier sont décodées', () => {
  for (const [name, line] of [['a.js', '//# sourceMappingURL='], ['a.css', '/*# sourceMappingURL='], ['a.mjs', 'f();//# sourceMappingURL=']]) {
    const end = name.endsWith('css') ? ' */' : '';
    assert.deepEqual(one(name, 'x\n' + line + dataUrl(sourceMap()) + end + '\r\n'), [FULL]);
  }
  assert.deepEqual(one('a.js', '//# sourceMappingURL=' + dataUrl(sourceMap(null))), [NAMES]);
  for (const payload of ['data:application/json;base64,!!!', 'data:application/json;base64,aGVsbG8=', 'data:application/json,%7B%7D']) {
    assert.deepEqual(one('a.js', '//# sourceMappingURL=' + payload), [BAD_INLINE]);
  }
});

test('non vu : un lien vers une carte et une chaîne de code', () => {
  for (const url of ['https://example.invalid/a.js.map', 'a.js.map']) assert.deepEqual(one('a.js', '//# sourceMappingURL=' + url), []);
  for (const code of ['const c = "//# sourceMappingURL=data:" + url;', 'eval("x\\n//# sourceMappingURL=data:x\\n");']) {
    assert.deepEqual(one('a.js', code), []);
  }
});

test('le dossier git est signalé une seule fois', () => {
  assert.deepEqual(reasons(['site/.git/HEAD', 'ref'], ['site/.git/config', 'x'], ['a/.HG/x', '']),
    [['a/.HG', VCS], ['site/.git', VCS]]);
  assert.deepEqual([...one('.gitignore'), ...one('.github/workflows/ci.yml')], []);
});

test("fichiers d'environnement et leurs modèles", () => {
  for (const name of ['.env', '.env.production', 'config/prod.env', '.ENV']) assert.deepEqual(one(name), [ENV]);
  for (const name of ['.env.example', '.env.sample', '.env.template', 'env.js']) assert.deepEqual(one(name), []);
});

test('extensions de source', () => {
  for (const name of ['a.ts', 'a.tsx', 'a.jsx', 'App.vue', 'A.svelte', 'style.scss']) assert.deepEqual(one(name), [SOURCE]);
  assert.deepEqual([...one('index.d.ts'), ...one('index.d.mts')], []);
  const packet = Buffer.concat([Buffer.from('G'), Buffer.alloc(187)]);
  assert.deepEqual(one('segment0.ts', Buffer.concat([packet, packet])), [SOURCE]);
});

test('non vu : copies de sauvegarde et archives', () => {
  for (const name of ['server.js.bak', 'config.php~', 'site.zip', 'backup.tar.gz', 'app.js.gz']) {
    assert.deepEqual(one(name, Buffer.from([31, 139])), []);
  }
});

test("python : le py d'une roue n'est pas signalé", () => {
  assert.deepEqual(reasons(['pkg/__init__.py', CODE], ['pkg/py.typed', ''], ['pkg-1.0.dist-info/METADATA', 'Name: pkg']), []);
});

test("un secret en dur n'est pas cherché", () => {
  assert.deepEqual(one('dist/app.js', 'const key = "example-not-a-real-value";'), []);
});

// --- Dossier

const build = (root) => {
  for (const [path, text] of [['.env', 'A=1'], ['dist/app.js', 'x'], ['dist/app.js.map', sourceMap()], ['.git/HEAD', 'ref']]) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
};
const EXPECTED = [['.env', ENV], ['.git', VCS], ['dist/app.js.map', FULL]];
const snapshot = (root) => readdirSync(root, { recursive: true }).sort().map((p) => [p, statSync(join(root, p)).mtimeMs]);

test('un dossier est lu sans être modifié', () => temporary((root) => {
  build(root);
  const before = snapshot(root);
  const result = inspectDirectory(root);
  assert.deepEqual(pairs(result), EXPECTED);
  assert.equal(result.ok, false);
  assert.equal(result.checked, 4);
  assert.deepEqual(snapshot(root), before);
}));

test("ce qui n'est pas lu est signalé", () => temporary((root) => {
  writeFileSync(join(root, 'big.js'), 'x'.repeat(11));
  writeFileSync(join(root, 'fits.js'), 'x'.repeat(10));
  symlinkSync('/nonexistent', join(root, 'link.js'));
  symlinkSync('/', join(root, 'linked-folder'));
  execFileSync('mkfifo', [join(root, 'pipe')]);
  assert.deepEqual(pairs(inspectDirectory(root, 10)), ['big.js', 'link.js', 'linked-folder', 'pipe'].map((n) => [n, UNREAD]));
  assert.deepEqual(reasons(['a.js', null]), [['a.js', UNREAD]]);
  assert.equal(MAX_BYTES, 20_000_000);
}));

test("un fichier ou un dossier illisible n'est pas déclaré propre", { skip: process.getuid?.() === 0 }, () => temporary((root) => {
  writeFileSync(join(root, 'closed.js'), 'x');
  chmodSync(join(root, 'closed.js'), 0);
  mkdirSync(join(root, 'locked'), { mode: 0 });
  assert.deepEqual(pairs(inspectDirectory(root)), [['closed.js', UNREAD], ['locked', UNREAD]]);
  chmodSync(join(root, 'locked'), 0o700);
}));

// --- Production

test("production : rien à lire n'est pas un succès", () => temporary((root) => {
  assert.deepEqual(inspectRelease([]), { ok: false, checked: 0, findings: [{ path: '', reason: NOTHING }] });
  assert.deepEqual(pairs(inspectDirectory(root)), [['', NOTHING]]);
  assert.deepEqual(pairs(inspectDirectory(join(root, 'no-such-build'))), [['.', UNREAD]]);
}));

test('production : entrées ordinaires', () => {
  assert.deepEqual(reasons(...[
    'index.html', 'assets/index-4f2a.js', 'assets/style.css', 'favicon.ico', 'robots.txt',
    '.well-known/security.txt', 'README.md', 'LICENSE', 'package.json', 'fonts/inter.woff2'].map((p) => [p, 'x'])), []);
});

test('production : volume et entrées hostiles', () => {
  const start = Date.now();
  assert.deepEqual(reasons(...Array.from({ length: 3000 }, (_, i) => [`assets/${i}.js`, 'f();\n'.repeat(200)])), []);
  for (const text of ['//# sourceMappingURL='.repeat(100_000), '//# sourceMappingURL=a' + ' '.repeat(1_000_000) + 'x', '\n'.repeat(1_000_000)]) {
    one('a.js', text);
  }
  assert.deepEqual(one('a.map', '{"a":'.repeat(200_000)), [BAD_MAP]);
  assert.ok(Date.now() - start < 30_000);
});

test('production : encodages inattendus', () => {
  const name = 'dist/réglages 🚀.js.map'.normalize('NFD');
  assert.deepEqual(reasons([name, sourceMap()]), [[name, FULL]]);
  assert.deepEqual(one('A.JS.MAP', sourceMap()), [FULL]);
  assert.deepEqual(one('a.js', Buffer.from([255, 254, 0, ...Buffer.from('//# sourceMappingURL='), 255])), []);
});
