import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLicense, parseLockfile } from '../src/parser.js';
import { InvalidLockfileError, UnsupportedVersionError } from '../src/errors.js';
import { EXIT_CODES } from '../src/constants.js';
import { lockV3, readFixture } from '../testkit/helpers.js';

test('parses lockfile v3 into raw packages and root dependencies', () => {
  const parsed = parseLockfile(readFixture('v3-basic.json'));
  assert.equal(parsed.lockfileVersion, 3);
  assert.equal(parsed.rootName, 'demo-app');
  assert.equal(parsed.packages.length, 8);
  assert.deepEqual(
    parsed.rootDeps.map((dep) => [dep.name, dep.kind]),
    [['a', 'prod'], ['b', 'prod'], ['opt', 'optional'], ['dev-tool', 'dev']],
  );
  const nested = parsed.packages.find((p) => p.id === 'node_modules/b/node_modules/shared');
  assert.equal(nested.name, 'shared');
  assert.equal(nested.version, '2.0.0');
});

test('derives scoped package names from install paths', () => {
  const lock = lockV3({ '@s/x': '*' }, { 'node_modules/@s/x': { version: '1.0.0' } });
  const parsed = parseLockfile(JSON.stringify(lock));
  assert.equal(parsed.packages[0].name, '@s/x');
});

test('flattens the nested v1 tree into install paths and leaves root deps unknown', () => {
  const parsed = parseLockfile(readFixture('v1-basic.json'));
  assert.equal(parsed.rootDeps, null);
  const ids = parsed.packages.map((p) => p.id);
  assert.ok(ids.includes('node_modules/b/node_modules/shared'));
  assert.equal(parsed.packages.find((p) => p.id === 'node_modules/dev-only').dev, true);
});

test('v2 lockfiles use the flat packages section', () => {
  const parsed = parseLockfile(readFixture('v2-basic.json'));
  assert.equal(parsed.lockfileVersion, 2);
  assert.deepEqual(parsed.packages.map((p) => p.id), ['node_modules/y', 'node_modules/z']);
  assert.notEqual(parsed.rootDeps, null);
});

test('invalid JSON raises InvalidLockfileError with its own exit code', () => {
  assert.throws(
    () => parseLockfile('{oops'),
    (error) => error instanceof InvalidLockfileError && error.exitCode === EXIT_CODES.INVALID_LOCKFILE,
  );
});

test('rejects non-object JSON and missing lockfileVersion', () => {
  assert.throws(() => parseLockfile('[]'), InvalidLockfileError);
  assert.throws(() => parseLockfile('null'), InvalidLockfileError);
  assert.throws(() => parseLockfile('{"packages":{}}'), InvalidLockfileError);
});

test('unsupported lockfileVersion raises UnsupportedVersionError', () => {
  assert.throws(
    () => parseLockfile('{"lockfileVersion":4,"packages":{}}'),
    (error) => error instanceof UnsupportedVersionError && error.exitCode === EXIT_CODES.UNSUPPORTED_VERSION,
  );
});

test('rejects a lockfile with neither packages nor dependencies', () => {
  assert.throws(() => parseLockfile('{"lockfileVersion":3}'), InvalidLockfileError);
});

test('normalizeLicense handles strings, objects, arrays and junk', () => {
  assert.equal(normalizeLicense(' MIT '), 'MIT');
  assert.equal(normalizeLicense({ type: 'ISC' }), 'ISC');
  assert.equal(normalizeLicense(['MIT', { type: 'Apache-2.0' }]), 'MIT OR Apache-2.0');
  assert.equal(normalizeLicense(''), null);
  assert.equal(normalizeLicense(42), null);
  assert.equal(normalizeLicense(undefined), null);
});
