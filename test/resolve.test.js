import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  candidatePaths,
  installName,
  isTopLevelInstall,
  parentDir,
  resolveInstallPath,
} from '../src/resolve.js';

test('candidatePaths walks from the nearest node_modules up to the root', () => {
  assert.deepEqual(candidatePaths('node_modules/a/node_modules/b', 'c'), [
    'node_modules/a/node_modules/b/node_modules/c',
    'node_modules/a/node_modules/c',
    'node_modules/c',
  ]);
});

test('candidatePaths handles the root and scoped packages', () => {
  assert.deepEqual(candidatePaths('', 'x'), ['node_modules/x']);
  assert.deepEqual(candidatePaths('node_modules/@s/a', 'x'), ['node_modules/@s/a/node_modules/x', 'node_modules/x']);
});

test('workspace folders fall back to the root node_modules', () => {
  assert.deepEqual(candidatePaths('packages/foo', 'x'), ['packages/foo/node_modules/x', 'node_modules/x']);
});

test('resolveInstallPath prefers the nearest installation', () => {
  const installed = new Set(['node_modules/shared', 'node_modules/b/node_modules/shared']);
  const exists = (id) => installed.has(id);
  assert.equal(resolveInstallPath(exists, 'node_modules/b', 'shared'), 'node_modules/b/node_modules/shared');
  assert.equal(resolveInstallPath(exists, 'node_modules/a', 'shared'), 'node_modules/shared');
  assert.equal(resolveInstallPath(exists, '', 'missing'), null);
});

test('path helpers', () => {
  assert.equal(parentDir('node_modules/a'), '');
  assert.equal(parentDir('node_modules/a/node_modules/b'), 'node_modules/a');
  assert.equal(installName('node_modules/@s/x'), '@s/x');
  assert.equal(installName('packages/foo'), 'packages/foo');
  assert.equal(isTopLevelInstall('node_modules/a'), true);
  assert.equal(isTopLevelInstall('node_modules/a/node_modules/b'), false);
});
