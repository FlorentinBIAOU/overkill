import test from 'node:test';
import assert from 'node:assert/strict';

import { checkLicences, readLock } from './n0.js';

const OK = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'MIT-CMU'];
const reason = (licence, accepted = OK, aliases = {}) =>
  checkLicences([{ name: 'lib', version: '1.0.0', licence }], accepted, aliases).flagged[0]?.reason ?? 'accepted';

test('cas nominal', () => {
  const report = checkLicences([
    { name: 'click', version: '8.5.0', licence: 'BSD-3-Clause' },
    { name: 'tld', version: '0.13.2', licence: 'MPL-1.1 OR GPL-2.0-only OR LGPL-2.1-or-later' },
  ], OK);
  assert.deepEqual(report, { decision: 'to-review', checked: 2, flagged: [
    { name: 'tld', version: '0.13.2', licence: 'MPL-1.1 OR GPL-2.0-only OR LGPL-2.1-or-later',
      reason: 'not-in-the-accepted-list' }] });
  assert.equal(checkLicences([{ licence: 'MIT' }], OK).decision, 'all-accepted');
});

test('entrées ordinaires des métadonnées', () => {
  assert.equal(reason('Apache-2.0 OR BSD-3-Clause'), 'accepted');
  assert.equal(reason('Apache-2.0 AND CNRI-Python'), 'not-in-the-accepted-list');
  assert.equal(reason('(MPL-2.0 OR Apache-2.0)'), 'accepted');
  assert.equal(reason('MIT or MPL-2.0'), 'accepted');
  assert.equal(reason('BSD'), 'not-in-the-accepted-list');
  assert.equal(reason('BSD 3-Clause License'), 'not-an-spdx-expression');
  assert.equal(reason('Apache License, Version 2.0'), 'not-an-spdx-expression');
  assert.equal(reason('SEE LICENSE IN LICENSE'), 'not-an-spdx-expression');
  assert.equal(reason('MIT/Apache-2.0'), 'not-an-spdx-expression');
  assert.equal(reason('UNLICENSED'), 'not-in-the-accepted-list');
});

test('ET avant OU, et parenthèses', () => {
  assert.equal(reason('MIT OR GPL-3.0-only AND AGPL-3.0-only'), 'accepted');
  assert.equal(reason('(MIT OR GPL-3.0-only) AND AGPL-3.0-only'), 'not-in-the-accepted-list');
  assert.equal(reason('mit and isc'), 'accepted');
});

test('exception et version ultérieure exigent la ligne exacte', () => {
  const withException = 'GPL-2.0-only WITH Classpath-exception-2.0';
  assert.equal(reason(withException, ['GPL-2.0-only']), 'not-in-the-accepted-list');
  assert.equal(reason(withException, [withException]), 'accepted');
  assert.equal(reason('Apache-2.0+'), 'not-in-the-accepted-list');
  assert.equal(reason('Apache-2.0+', ['Apache-2.0+']), 'accepted');
});

test('alias écrit par l’équipe', () => {
  assert.equal(reason('MIT License'), 'not-an-spdx-expression');
  assert.equal(reason('MIT License', OK, { 'mit license': 'MIT' }), 'accepted');
  assert.equal(reason('', OK, { '': 'MIT' }), 'no-licence-found');
});

test('production : vide', () => {
  assert.deepEqual(checkLicences([], OK), { decision: 'nothing-checked', checked: 0, flagged: [] });
  for (const licence of [undefined, null, '', '   ', 'UNKNOWN', 'NOASSERTION']) {
    assert.equal(reason(licence), 'no-licence-found');
  }
  assert.equal(reason('MIT', []), 'not-in-the-accepted-list');
});

test('production : grand volume et entrées hostiles', () => {
  const many = Array.from({ length: 50_000 }, (_, i) => ({ name: String(i), licence: 'MIT OR ISC' }));
  assert.equal(checkLicences(many, OK).decision, 'all-accepted');
  assert.equal(reason('('.repeat(100_000)), 'not-an-spdx-expression');
  assert.equal(reason('('.repeat(200)), 'not-an-spdx-expression');
  for (const broken of ['MIT OR', 'OR MIT', 'MIT ISC', '(MIT', 'MIT)', 'MIT WITH', 'GPL-3.0 OR Apache 2.0']) {
    assert.equal(reason(broken), 'not-an-spdx-expression', broken);
  }
  assert.equal(reason({ type: 'MIT' }), 'not-an-spdx-expression');
});

test('production : valeurs aux limites', () => {
  const expression = `MIT OR ${'A'.repeat(193)}`;
  assert.equal(expression.length, 200);
  assert.equal(reason(expression), 'accepted');
  assert.equal(reason(`${expression}A`), 'not-an-spdx-expression');
});

test('production : encodage', () => {
  assert.equal(reason('\u00a0MIT\u00a0'), 'accepted');
  assert.equal(reason('M\u200bIT'), 'not-an-spdx-expression');
  assert.equal(reason('Licence propriétaire 🔒'), 'not-an-spdx-expression');
});

test('lecture d’un package-lock.json', () => {
  const lock = JSON.stringify({ lockfileVersion: 3, packages: {
    '': { name: 'app', license: 'MIT' },
    'node_modules/dompurify': { version: '3.5.2', license: '(MPL-2.0 OR Apache-2.0)' },
    'node_modules/a/node_modules/@scope/b': { version: '1.0.0' },
    'node_modules/atelier': { resolved: 'packages/atelier', link: true },
    'packages/atelier': { name: 'atelier', version: '0.1.0', license: 'UNLICENSED' },
  } });
  assert.deepEqual(readLock(`\uFEFF${lock}`), [
    { name: 'dompurify', version: '3.5.2', licence: '(MPL-2.0 OR Apache-2.0)' },
    { name: '@scope/b', version: '1.0.0', licence: undefined },
    { name: 'atelier', version: '0.1.0', licence: 'UNLICENSED' },
  ]);
  assert.equal(checkLicences(readLock('{"lockfileVersion":1,"dependencies":{}}'), OK).decision, 'nothing-checked');
  assert.throws(() => readLock('not json'), SyntaxError);
});

test('point de rupture : la déclaration passe, les fichiers ne sont pas lus', () => {
  const pillow = [{ name: 'pillow', version: '12.3.0', licence: 'MIT-CMU' }];
  assert.equal(checkLicences(pillow, ['MIT-CMU']).decision, 'all-accepted');
  assert.equal(reason('FTL', ['MIT-CMU']), 'not-in-the-accepted-list'); // witness
});
