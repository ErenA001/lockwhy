import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareVersions } from '../src/versions.js';

test('compares numerically, not lexically', () => {
  assert.equal(compareVersions('1.10.0', '1.2.0'), 1);
  assert.equal(compareVersions('1.2.0', '1.10.0'), -1);
  assert.equal(compareVersions('2.0.0', '2.0.0'), 0);
});

test('prereleases sort before releases and build metadata is ignored', () => {
  assert.equal(compareVersions('1.0.0-beta.1', '1.0.0'), -1);
  assert.equal(compareVersions('1.0.0', '1.0.0-beta.1'), 1);
  assert.equal(compareVersions('1.0.0+build5', '1.0.0'), 0);
});

test('null versions sort first and weird strings never throw', () => {
  assert.equal(compareVersions(null, '1.0.0'), -1);
  assert.equal(compareVersions('1.0.0', undefined), 1);
  assert.doesNotThrow(() => compareVersions('git+https://x/y.git', '1.0.0'));
});
