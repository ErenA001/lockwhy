import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isDenied,
  normalizeLicenseId,
  parseDenyList,
  summarizeLicenses,
} from '../src/analyzers/licenses.js';
import { loadFixtureGraph } from '../testkit/helpers.js';

test('groups packages by license and counts missing ones as UNKNOWN', () => {
  const result = summarizeLicenses(loadFixtureGraph('v3-basic.json'));
  const counts = Object.fromEntries(result.licenses.map((l) => [l.license, l.count]));
  assert.deepEqual(counts, {
    MIT: 3,
    'Apache-2.0': 1,
    'GPL-3.0': 1,
    ISC: 1,
    UNKNOWN: 1,
    '(MIT OR GPL-3.0)': 1,
  });
  assert.equal(result.licenses[0].license, 'MIT');
  assert.equal(result.passed, true);
});

test('--deny flags only packages that cannot choose an allowed alternative', () => {
  const result = summarizeLicenses(loadFixtureGraph('v3-basic.json'), { deny: ['GPL-3.0'] });
  assert.equal(result.passed, false);
  assert.deepEqual(result.violations.map((v) => v.name), ['dev-tool']);
});

test('deny matching is case-insensitive and ignores -only / + suffixes', () => {
  const result = summarizeLicenses(loadFixtureGraph('v3-basic.json'), { deny: ['gpl-3.0-only'] });
  assert.deepEqual(result.violations.map((v) => v.name), ['dev-tool']);
  assert.equal(normalizeLicenseId('GPL-3.0+'), 'gpl-3.0');
});

test('missing licenses can be denied explicitly', () => {
  const result = summarizeLicenses(loadFixtureGraph('v3-basic.json'), { deny: ['UNKNOWN'] });
  assert.deepEqual(result.violations.map((v) => v.name), ['nolic']);
});

test('isDenied evaluates OR / AND expressions', () => {
  const deny = new Set(['gpl-3.0']);
  assert.equal(isDenied('(MIT OR GPL-3.0)', deny), false);
  assert.equal(isDenied('MIT AND GPL-3.0', deny), true);
  assert.equal(isDenied('GPL-3.0 OR GPL-3.0-only', deny), true);
  assert.equal(isDenied('MIT', deny), false);
});

test('parseDenyList accepts repeated and comma-separated values', () => {
  assert.deepEqual(parseDenyList(['GPL-3.0, AGPL-3.0', 'LGPL', '']), ['GPL-3.0', 'AGPL-3.0', 'LGPL']);
});
