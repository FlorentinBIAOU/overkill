import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { decide } from './n0.js';

const SKIP = ['docs/**', '*.md', '*.txt'];
const FLAGS = ['--raw', '--numstat', '-z', '--no-renames', '--no-relative', '--ignore-submodules=none'];

/** One file as git prints it: a raw record, and its line counts. */
const change = (path, { added = 1, deleted = 1, status = 'M', old = '100644', next = '100644' } = {}) =>
  [`:${old} ${next} 1111111 2222222 ${status}\0${path}\0`, `${added}\t${deleted}\t${path}\0`];
const diff = (...changes) => changes.map((c) => c[0]).join('') + changes.map((c) => c[1]).join('');
const why = (path, skip = SKIP, options = {}) => {
  const report = decide(diff(change(path, options)), skip);
  return report.reasons[0]?.reason ?? report.decision;
};

test('cas nominal', () => {
  assert.deepEqual(decide(diff(change('docs/guide.md', { added: 12, deleted: 3 }), change('README.md')), SKIP),
    { decision: 'can-skip', files: 2, lines: 17, reasons: [] });
  assert.deepEqual(decide(diff(change('src/auth.py')), SKIP), { decision: 'review', files: 1, lines: 2,
    reasons: [{ path: 'src/auth.py', reason: 'not-a-text-document' }] });
});

test('comparaison : une ligne grave contre une règle de taille', () => {
  const grave = decide(diff(change('src/auth.py')), SKIP);
  const harmless = decide(diff(change('docs/guide.md')), SKIP);
  const sizeRule = (r) => (r.lines <= 10 && r.files <= 3 ? 'can-skip' : 'review');
  assert.equal(sizeRule(grave), 'can-skip');
  assert.equal(grave.decision, 'review');
  assert.deepEqual([grave.files, grave.lines], [1, 2]);
  assert.deepEqual([harmless.files, harmless.lines], [1, 2]);
});

test('un test touché ne dispense de rien', () => {
  const report = decide(diff(change('src/auth.py'),
    change('tests/test_auth.py', { added: 30, deleted: 0, status: 'A', old: '000000' })), SKIP);
  assert.equal(report.decision, 'review');
  assert.equal(report.reasons.length, 2);
  assert.equal(why('tests/test_auth.py', SKIP, { status: 'D', next: '000000' }), 'not-a-text-document');
});

test('point de rupture : une commande remplacée dans le README passe', () => {
  assert.equal(decide(diff(change('README.md')), SKIP).decision, 'can-skip');
  assert.equal(why('install.sh'), 'not-a-text-document');
});

test('noms gardés quels que soient les motifs', () => {
  for (const path of ['.github/workflows/notes.md', 'CLAUDE.md', 'docs/AGENTS.md', 'requirements.txt',
    'requirements/prod.txt', 'dev-requirements.txt', 'CMakeLists.txt', 'LICENSE.md', 'public/robots.txt',
    '.claude/skills/a/SKILL.md', 'constraints.txt', 'llms.txt', 'runtime.txt', 'app/packages.txt',
    '.windsurf/rules/a.md', '.clinerules/a.md', '.kiro/steering/a.md', '.junie/guidelines.md',
    '.cursor/rules/a.md', 'AGENTS.override.md', 'prompts/system.md', 'docs/.notes/a.md']) {
    assert.equal(why(path, ['**']), 'guarded-name', path);
  }
});

test('docs ne suffit pas pour du code ou une image', () => {
  for (const path of ['docs/conf.py', 'docs/page.mdx', 'docs/index.html', 'docs/logo.svg', 'docs/a.png', 'docs/Makefile']) {
    assert.equal(why(path, ['docs/**']), 'not-a-text-document', path);
  }
});

test('motifs', () => {
  assert.equal(why('notes/a.md', ['docs/**']), 'not-in-the-skip-list');
  assert.equal(why('a/b/c.md', ['*.md']), 'can-skip');
  assert.equal(why('docs/a/b.md', ['docs/*']), 'not-in-the-skip-list');
  assert.equal(why('docs/a/b.md', ['docs/**/*.md']), 'can-skip');
  assert.equal(why('docs/b.md', ['docs/**/*.md']), 'can-skip');
  assert.equal(why('src/docs/b.md', ['/docs/**']), 'not-in-the-skip-list');
  assert.equal(why('docs/a.md', []), 'not-in-the-skip-list');
  assert.equal(why('docsXa.md', ['docs?a.md']), 'can-skip');
});

test('une exclusion renvoie tout en relecture', () => {
  const refused = [{ path: null, reason: 'exclusion-not-supported' }];
  for (const [skip, path] of [
    [['*.txt', '!notes.txt'], 'notes.txt'], [['*.md', '!SECURITY.md'], 'SECURITY.md'],
    [['docs/**', '!docs/legal/**'], 'docs/legal/cgv.md'], [['docs/**', '!docs/legal/'], 'docs/legal/cgv.md'],
    [['!docs/legal/**', 'docs/**'], 'docs/guide.md'], [['*.md', ' !SECURITY.md\r'], 'SECURITY.md'],
    [['*.md', '\u{feff}!SECURITY.md'], 'SECURITY.md'], [['*.md', '^SECURITY.md'], 'SECURITY.md'],
    [['*.md', '-SECURITY.md'], 'SECURITY.md'], [['*.md', ':!SECURITY.md'], 'SECURITY.md'],
    [['*.md', ':(top,exclude)SECURITY.md'], 'SECURITY.md']]) {
    const report = decide(diff(change(path)), skip);
    assert.equal(report.decision, 'review', String(skip));
    assert.deepEqual(report.reasons, refused, String(skip));
  }
  assert.equal(why('runtime.txt', ['*.txt', '!runtime.txt']), 'exclusion-not-supported');
  assert.equal(why('SECURITY.md', ['*.md']), 'can-skip'); // the same file, without the exclusion
  assert.equal(why('docs/legal/cgv.md', ['docs/*', 'docs/guides/**']), 'not-in-the-skip-list'); // narrower patterns
});

test('un motif non géré ne dispense de rien', () => {
  for (const pattern of ['docs/', './docs/**', '*.{md,txt}', 'docs/[ab].md', 'docs/!(b).md', 'docs/**\r', '# docs/**', '']) {
    assert.equal(why('docs/a.md', [pattern]), 'not-in-the-skip-list', pattern);
  }
});

test('un seul motif donné en texte', () => {
  assert.equal(why('docs/a.md', 'docs/**'), 'can-skip');
  assert.equal(why('notes/a.md', 'docs/**'), 'not-in-the-skip-list');
});

test('types de fichier et états', () => {
  assert.equal(why('docs/l.md', SKIP, { status: 'A', old: '000000', next: '120000' }), 'not-a-plain-file');
  assert.equal(why('docs/r.md', SKIP, { next: '100755' }), 'not-a-plain-file');
  assert.equal(why('docs/m.md', SKIP, { old: '160000', next: '160000' }), 'not-a-plain-file');
  assert.equal(why('docs/a.md', SKIP, { status: 'T', next: '120000' }), 'unexpected-status');
  assert.equal(why('docs/a.md', SKIP, { status: 'U', old: '000000', next: '000000' }), 'unexpected-status');
  assert.equal(why('docs/a.md', SKIP, { added: '-', deleted: '-' }), 'lines-not-counted');
  assert.equal(why('docs/a.md', SKIP, { status: 'D', next: '000000' }), 'can-skip');
});

test('limite de lignes', () => {
  assert.equal(decide(diff(change('docs/a.md', { added: 200, deleted: 0 })), SKIP).decision, 'can-skip');
  assert.deepEqual(decide(diff(change('docs/a.md', { added: 200, deleted: 1 })), SKIP).reasons,
    [{ path: null, reason: 'over-the-line-limit' }]);
  assert.equal(decide(diff(change('docs/a.md', { added: 1, deleted: 0 })), SKIP, 0).decision, 'review');
});

test('production : vide et illisible', () => {
  assert.deepEqual(decide('', SKIP), { decision: 'nothing-checked', files: 0, lines: 0, reasons: [] });
  const whole = diff(change('docs/a.md'));
  const unreadable = { decision: 'review', files: 0, lines: 0,
    reasons: [{ path: null, reason: 'input-not-understood' }] };
  for (const text of ['diff --git a/x b/x\n', whole.slice(0, -1), change('docs/a.md')[0], change('docs/a.md')[1],
    `\u{feff}${whole}`, 'fatal: bad revision\n', ':100644 100644 1 2 R090\0a.py\0a.md\x001\t1\ta.md\0']) {
    assert.deepEqual(decide(text, SKIP), unreadable, JSON.stringify(text));
  }
});

test('production : encodages', () => {
  assert.equal(why('docs/é x.md'), 'can-skip');
  assert.equal(why('docs/e\u{301}.md', ['docs/é.md']), 'can-skip');
  assert.equal(why('docs/a.md\u{200b}'), 'not-a-text-document');
  assert.equal(why('docs/a.md\n'), 'not-a-text-document');
  assert.equal(why('docs/A.MD', ['docs/**']), 'can-skip');
  assert.equal(why('Docs/a.md', ['docs/**']), 'not-in-the-skip-list');
  assert.equal(decide(Buffer.from(diff(change('docs/é.md')), 'utf8'), SKIP).decision, 'can-skip');
  assert.equal(decide(Buffer.from(diff(change('docs/café.md')), 'latin1'), SKIP).decision, 'can-skip');
});

test('production : énorme et hostile', () => {
  const big = diff(...Array.from({ length: 20000 }, (_, i) => change(`src/f${i}.py`)));
  const start = performance.now();
  assert.equal(decide(big, SKIP).reasons.length, 20001);
  assert.equal(why(`${'a/'.repeat(5000)}x.py`, ['docs/**/a/**/*.md']), 'not-a-text-document');
  assert.equal(why(`docs/${'a/'.repeat(2000)}x.txt`, ['docs/**/a/**/*.md']), 'not-in-the-skip-list');
  assert.ok(performance.now() - start < 30000);
});

test('vraie sortie de git', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'review-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid',
    '-c', 'commit.gpgsign=false', ...args]);
  const put = (path, text) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  };
  const commit = () => { git('add', '-A'); git('commit', '-qm', 'x'); };
  git('init', '-q');
  put('src/auth.py', 'if user.is_admin:\n    grant()\n');
  put('docs/é x.md', 'one\n');
  commit();
  put('docs/é x.md', 'two\n');
  commit();
  assert.equal(decide(git('diff', ...FLAGS, 'HEAD~1...HEAD'), SKIP).decision, 'can-skip');
  git('mv', 'src/auth.py', 'docs/auth.md'); // moving code into docs still shows the code leaving
  commit();
  assert.deepEqual(decide(git('diff', ...FLAGS, 'HEAD~1...HEAD'), SKIP).reasons,
    [{ path: 'src/auth.py', reason: 'not-a-text-document' }]);
});
