import test from 'node:test';
import assert from 'node:assert/strict';

import { MAX_NAME, MIN_AGE_DAYS, MIN_RELEASES, checkPackage, oneSlipApart } from './n0.js';

const JOUR = '2026-12-22';

/*
 * Les registres, remplacés par un double local. La date de la première version,
 * le nombre de versions et la mention de retrait sont ceux que npm et PyPI
 * rendaient le 22 décembre 2026 ; le reste de chaque document est reconstruit
 * dans la forme réelle de leurs réponses. [première, versions, compléments]
 */
const NPM = {
  express: ['2010-12-29', 290],
  '@types/react': ['2016-05-17', 718],
  preact: ['2015-09-11', 293],
  'babel-core': ['2015-02-15', 257],
  'react-codeshift': ['2026-01-14', 1],
  loadsh: ['2018-09-13', 4, { deprecated: 'This is a typosquat on the popular Lodash package.' }],
  request: ['2011-01-22', 126, { deprecated: 'request has been deprecated' }],
  crossenv: ['2017-08-01', 4, { latest: '0.0.2-security' }],
  'huggingface-cli': ['2026-04-09', 1, { latest: '0.0.1-security' }],
};
const PYPI = {
  requests: ['2011-02-14', 160],
  jwt: ['2014-04-16', 18],
  fitz: ['2026-08-11', 1],
  bs4: ['2016-03-03', 3],
  'python-dotenv': ['2014-09-08', 52],
};

function npm(name, first, count, { latest = `1.0.${count - 1}`, deprecated, created = first } = {}) {
  const versions = {};
  const time = { created: `${created}T10:00:00.000Z`, modified: `${JOUR}T00:00:00.000Z` };
  for (let i = 0; i < count; i += 1) {
    const version = i === count - 1 ? latest : `1.0.${i}`;
    versions[version] = { name, version, ...(deprecated && { deprecated }) };
    time[version] = `${first}T10:00:00.000Z`;
  }
  return { _id: name, name, 'dist-tags': { latest }, versions, time };
}

function pypi(name, first, count, { status = 'active', yanked = false } = {}) {
  const versions = Array.from({ length: count }, (_, i) => `1.0.${i}`);
  return {
    name,
    meta: { 'api-version': '1.4' },
    'project-status': { status },
    versions,
    files: versions.map((v) => ({ filename: `${name}-${v}.tar.gz`, 'upload-time': `${first}T10:00:00.000000Z`, yanked })),
  };
}

function registre(vues = []) {
  return async (url, accept) => {
    vues.push([url, accept]);
    const surNpm = url.startsWith('https://registry.npmjs.org/');
    const nom = surNpm ? decodeURIComponent(url.slice(27)) : url.slice('https://pypi.org/simple/'.length, -1);
    const fiche = (surNpm ? NPM : PYPI)[nom];
    if (!fiche) return null;
    return (surNpm ? npm : pypi)(nom, ...fiche);
  };
}
const sert = (document) => async () => document;
const controle = (nom, reg, connus = [], fetchDocument = registre()) => (
  checkPackage(nom, reg, connus, { today: JOUR, fetchDocument }));

test("point de rupture : jwt, ancien et suivi, passe alors que ce n'est pas PyJWT", async () => {
  assert.deepEqual(await controle('jwt', 'pypi', ['pyjwt']), {
    decision: 'no-objection', reasons: [], firstRelease: '2014-04-16', ageDays: 4633, releases: 18, near: null,
  });
});

test('point de rupture : témoin, fitz et sa version unique vont à la relecture', async () => {
  assert.deepEqual(await controle('fitz', 'pypi', ['pymupdf']), {
    decision: 'review', reasons: ['few-releases'], firstRelease: '2026-08-11', ageDays: 133, releases: 1, near: null,
  });
});

test("un nom que le registre ne connaît pas n'est pas installable", async () => {
  assert.deepEqual(await controle('huggingface-cli', 'pypi'), {
    decision: 'missing', reasons: ['not-in-registry'], firstRelease: null, ageDays: null, releases: null, near: null,
  });
});

test('exister ne suffit pas, et un délai de quatre-vingt-dix jours seul non plus', async () => {
  const rapport = await controle('react-codeshift', 'npm');
  assert.ok(rapport.ageDays > MIN_AGE_DAYS);
  assert.equal(rapport.decision, 'review');
  assert.deepEqual(rapport.reasons, ['few-releases']);
});

test("un paquet que npm a retiré et remplacé par une version vide n'a rien à installer", async () => {
  // crossenv porte aussi un 1.0.0 et un 1.0.1 : c'est la version servie qui décide.
  for (const nom of ['crossenv', 'huggingface-cli']) {
    const rapport = await controle(nom, 'npm', ['cross-env']);
    assert.deepEqual([rapport.decision, rapport.reasons], ['missing', ['no-release-to-install']]);
  }
});

test("la première version est lue parmi celles qu'on peut encore installer", async () => {
  const document = npm('repris', '2026-12-01', 5, { created: '2015-01-01' });
  document.time['0.0.1'] = '2015-01-01T10:00:00.000Z'; // dépubliée : dans time, plus dans versions
  const rapport = await controle('repris', 'npm', [], sert(document));
  assert.equal(rapport.firstRelease, '2026-12-01');
  assert.deepEqual(rapport.reasons, ['first-release-recent']);
});

test("un paquet entièrement dépublié ou retiré n'a rien à installer", async () => {
  const depublie = { _id: 'react-hook-forms', name: 'react-hook-forms', time: { created: '2020-08-17T07:31:42.664Z', unpublished: {} } };
  for (const [reg, document] of [['npm', depublie], ['pypi', pypi('pil', '2010-01-01', 0, { status: 'archived' })],
    ['pypi', pypi('retire', '2015-01-01', 9, { yanked: true })],
    ['pypi', pypi('quarantaine', '2015-01-01', 0, { status: 'quarantined' })]]) {
    const rapport = await controle('un-nom', reg, [], sert(document));
    assert.deepEqual([rapport.decision, rapport.reasons], ['missing', ['no-release-to-install']]);
  }
});

test('un paquet déprécié ou archivé va à la relecture', async () => {
  assert.deepEqual((await controle('request', 'npm')).reasons, ['deprecated-or-archived']);
  for (const [status, attendu] of [['archived', ['deprecated-or-archived']], ['deprecated', ['deprecated-or-archived']], ['active', []]]) {
    assert.deepEqual((await controle('ancien', 'pypi', [], sert(pypi('ancien', '2015-01-01', 9, { status })))).reasons, attendu);
  }
});

test("un nom à une frappe d'un paquet connu est signalé, un paquet connu ne l'est pas", async () => {
  const loadsh = await controle('loadsh', 'npm', ['express', 'lodash']);
  assert.deepEqual([loadsh.near, loadsh.reasons], ['lodash', ['deprecated-or-archived', 'close-to-known-name']]);
  assert.equal((await controle('babel-core', 'npm', ['@babel/core'])).near, '@babel/core');
  const preact = await controle('preact', 'npm', ['react']);
  assert.deepEqual([preact.decision, preact.near], ['review', 'react']);
  assert.equal((await controle('preact', 'npm', ['react', 'preact'])).decision, 'no-objection');
  assert.equal((await controle('preact', 'npm', [])).decision, 'no-objection');
  assert.equal((await controle('Python.DotEnv', 'pypi', ['python_dotenv'])).near, null);
});

test("une frappe d'écart : ajout, oubli, remplacement, inversion, et rien de plus", () => {
  for (const [a, b, attendu] of [['lodash', 'lodash', true], ['lodash', 'loadsh', true], ['axios', 'axois', true],
    ['request', 'requests', true], ['react', 'preact', true], ['lodash', 'lodesh', true], ['aab', 'ab', true],
    ['lodash', 'ladosh', false], ['pyjwt', 'jwt', false], ['express', 'exprs', false], ['', '', true]]) {
    assert.equal(oneSlipApart(a, b), attendu, `${a} ${b}`);
    assert.equal(oneSlipApart(b, a), attendu, `${b} ${a}`);
  }
});

test('sous cinq lettres la proximité ne dit rien', async () => {
  assert.equal((await controle('nuxt', 'npm', ['next'], sert(npm('nuxt', '2016-01-01', 9)))).near, null);
  assert.equal((await controle('axois', 'npm', ['axios'], sert(npm('axois', '2016-01-01', 9)))).near, 'axios');
});

test('seul le nom part, chez le registre public', async () => {
  const vues = [];
  await controle('@types/react', 'npm', ['paquet-interne'], registre(vues));
  await controle('Python.DotEnv', 'pypi', ['paquet-interne'], registre(vues));
  assert.deepEqual(vues, [
    ['https://registry.npmjs.org/@types%2Freact', 'application/json'],
    ['https://pypi.org/simple/python-dotenv/', 'application/vnd.pypi.simple.v1+json'],
  ]);
});

test("un registre muet ou illisible n'approuve jamais", async () => {
  const enPanne = async () => { throw new Error('connection reset'); };
  for (const reg of ['npm', 'pypi']) {
    const lectures = [enPanne, sert({}), sert([]), sert('<html>'), sert({ name: 'x', versions: { 1: {} }, time: {} })];
    for (const lecture of lectures) {
      const rapport = await controle('express', reg, [], lecture);
      assert.deepEqual([rapport.decision, rapport.reasons], ['unchecked', ['registry-not-read']]);
    }
  }
});

test('le client par défaut lit une réponse, un 404 et une panne', async (t) => {
  const reponses = [new Response(JSON.stringify(npm('express', '2010-12-29', 290))),
    new Response('{"error":"Not found"}', { status: 404 }), new Response('', { status: 503 })];
  const vues = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => { vues.push([url, options.headers.Accept]); return reponses.shift(); });
  const decisions = [];
  for (let i = 0; i < 3; i += 1) decisions.push((await checkPackage('express', 'npm', [], { today: JOUR })).decision);
  assert.deepEqual(decisions, ['no-objection', 'missing', 'unchecked']);
  assert.deepEqual(vues[0], ['https://registry.npmjs.org/express', 'application/json']);
});

test('production : entrées banales, des paquets installés tous les jours', async () => {
  for (const [nom, reg] of [['express', 'npm'], ['@types/react', 'npm'], ['requests', 'pypi'], ['bs4', 'pypi'], ['python-dotenv', 'pypi']]) {
    assert.equal((await controle(nom, reg, ['lodash', 'numpy'])).decision, 'no-objection', nom);
  }
});

test("production : ce qui n'est pas un nom seul n'est ni nettoyé ni demandé", async () => {
  const vues = [];
  for (const nom of ['', ' ', ' express', 'express\n', 'react@18', 'uvicorn[standard]', 'requests==2.32', '--force', '~/x', '../x',
    'https://example.com/x.tgz', 'a?b', 'a/b', 'e\u{301}xpress', 'ex\u{200b}press', 'ехpress', '🐈', null, undefined, 4, {},
    'a'.repeat(MAX_NAME + 1), 'a'.repeat(1_000_000)]) {
    for (const reg of ['npm', 'pypi']) {
      const rapport = await controle(nom, reg, [], registre(vues));
      assert.deepEqual([rapport.decision, rapport.reasons], ['unchecked', ['not-a-bare-package-name']]);
    }
  }
  assert.deepEqual(vues, []);
  assert.equal((await controle('a'.repeat(MAX_NAME), 'npm')).decision, 'missing');
});

test('production : valeurs aux limites', async () => {
  for (const [premiere, age, attendu] of [['2026-12-23', -1, ['first-release-recent']], ['2026-12-22', 0, ['first-release-recent']],
    ['2026-09-24', 89, ['first-release-recent']], ['2026-09-23', 90, []], ['2026-09-22', 91, []]]) {
    const rapport = await controle('un-nom', 'npm', [], sert(npm('un-nom', premiere, 9)));
    assert.deepEqual([rapport.ageDays, rapport.reasons], [age, attendu]);
  }
  for (const [n, attendu] of [[MIN_RELEASES - 1, ['few-releases']], [MIN_RELEASES, []], [MIN_RELEASES + 1, []]]) {
    assert.deepEqual((await controle('un-nom', 'pypi', [], sert(pypi('un-nom', '2015-01-01', n)))).reasons, attendu);
  }
});

test('production : un document énorme et une longue liste de noms connus', async () => {
  const connus = Array.from({ length: 20_000 }, (_, i) => `paquet-${'a'.repeat(150)}-${i}`);
  const debut = performance.now();
  const rapport = await controle(`paquet-${'a'.repeat(150)}`, 'npm', connus, sert(npm('x', '2015-01-01', 50_000)));
  assert.equal(rapport.releases, 50_000);
  assert.ok(performance.now() - debut < 60_000);
});

test("production : un appel mal écrit lève, un nom refusé n'arrête pas les suivants", async () => {
  await assert.rejects(controle('express', 'rubygems'), RangeError);
  await assert.rejects(controle('express', 'toString'), RangeError);
  await assert.rejects(controle('express', 'npm', 'express'), RangeError);
  await assert.rejects(checkPackage('express', 'npm', [], { today: 'hier', fetchDocument: registre() }), RangeError);
  const lot = [];
  for (const nom of ['express', null, 'inconnu-au-registre', 'react-codeshift', '@types/react']) lot.push((await controle(nom, 'npm')).decision);
  assert.deepEqual(lot, ['no-objection', 'unchecked', 'missing', 'review', 'no-objection']);
});
