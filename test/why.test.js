import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainWhy, parseSpec } from '../src/analyzers/why.js';
import { chainFromParents } from '../src/analyzers/paths.js';
import { PATH_COUNT_CAP } from '../src/constants.js';
import { PackageNotFoundError, UsageError } from '../src/errors.js';
import { graphOf, layeredLock, loadFixtureGraph, lockV3 } from '../testkit/helpers.js';

const names = (path) => path.map((step) => step.name);

test('parseSpec handles plain, versioned and scoped specs', () => {
  assert.deepEqual(parseSpec('lodash'), { name: 'lodash', version: null });
  assert.deepEqual(parseSpec('lodash@4.17.21'), { name: 'lodash', version: '4.17.21' });
  assert.deepEqual(parseSpec('@s/x'), { name: '@s/x', version: null });
  assert.deepEqual(parseSpec('@s/x@1.0.0'), { name: '@s/x', version: '1.0.0' });
  assert.throws(() => parseSpec('  '), UsageError);
});

test('finds all paths, shortest first, with a correct total', () => {
  const graph = loadFixtureGraph('v3-basic.json');
  const result = explainWhy(graph, 'shared@1.0.0');
  const [target] = result.targets;
  assert.equal(result.targets.length, 1);
  assert.equal(target.totalPaths, 3);
  assert.equal(target.paths.length, 3);
  assert.equal(target.shortestLength, 2);
  assert.deepEqual(names(target.paths[0]), ['demo-app', 'a', 'shared']);
  assert.deepEqual(names(target.paths[2]), ['demo-app', 'a', 'c', 'shared']);
  assert.equal(target.truncated, false);
});

test('a version filter picks the nested installation', () => {
  const graph = loadFixtureGraph('v3-basic.json');
  const [target] = explainWhy(graph, 'shared@2.0.0').targets;
  assert.deepEqual(names(target.paths[0]), ['demo-app', 'b', 'shared']);
  assert.equal(target.totalPaths, 1);
});

test('without a version every installed version is explained', () => {
  const graph = loadFixtureGraph('v3-basic.json');
  const result = explainWhy(graph, 'shared');
  assert.deepEqual(result.targets.map((t) => t.version), ['1.0.0', '2.0.0']);
});

test('records edge kinds and direct dependencies', () => {
  const graph = loadFixtureGraph('v3-basic.json');
  const [dev] = explainWhy(graph, 'dev-tool').targets;
  assert.equal(dev.direct, true);
  assert.equal(dev.paths[0][1].kind, 'dev');
});

test('unknown packages raise PackageNotFoundError with a hint', () => {
  const graph = loadFixtureGraph('v3-basic.json');
  assert.throws(
    () => explainWhy(graph, 'nope'),
    (error) => error instanceof PackageNotFoundError && error.exitCode === 6,
  );
  assert.throws(() => explainWhy(graph, 'shared@9.9.9'), /1\.0\.0, 2\.0\.0/);
});

test('cycles do not hang and paths stay simple', () => {
  const graph = loadFixtureGraph('cycle.json');
  const [c] = explainWhy(graph, 'c').targets;
  assert.equal(c.paths.length, 1);
  assert.deepEqual(names(c.paths[0]), ['cycle-app', 'a', 'b', 'c']);
  assert.equal(c.totalPaths, 1);
  const [b] = explainWhy(graph, 'b').targets;
  assert.deepEqual(names(b.paths[0]), ['cycle-app', 'a', 'b']);
});

test('orphan lockfile entries are reported as unreachable', () => {
  const graph = graphOf(lockV3({}, { 'node_modules/lonely': { version: '1.0.0' } }));
  const [target] = explainWhy(graph, 'lonely').targets;
  assert.equal(target.reachable, false);
  assert.deepEqual(target.paths, []);
  assert.equal(target.totalPaths, 0);
});

test('path counting is exact for moderate graphs', () => {
  const graph = graphOf(layeredLock(20));
  const [target] = explainWhy(graph, 'target').targets;
  assert.equal(target.totalPaths, 2 ** 20);
  assert.equal(target.paths.length, 20); // default limit
  assert.equal(target.truncated, true);
});

test('exponential graphs saturate the count and respect the path limit', () => {
  const graph = graphOf(layeredLock(40)); // 2^40 paths
  const [target] = explainWhy(graph, 'target', { maxPaths: 5 }).targets;
  assert.equal(target.totalPaths, PATH_COUNT_CAP);
  assert.equal(target.paths.length, 5);
  assert.equal(target.truncated, true);
});

test('very deep chains do not overflow the stack in counting or enumeration', () => {
  const length = 20000;
  const packages = {};
  for (let i = 0; i < length; i += 1) {
    packages[`node_modules/p${i}`] = {
      version: '1.0.0',
      dependencies: i < length - 1 ? { [`p${i + 1}`]: '*' } : {},
    };
  }
  const graph = graphOf(lockV3({ p0: '*' }, packages));
  const [target] = explainWhy(graph, `p${length - 1}`).targets;
  assert.equal(target.reachable, true);
  assert.equal(target.totalPaths, 1);
  assert.equal(target.paths.length, 1);
  assert.equal(target.paths[0].length, length + 1); // root + chain
  assert.equal(target.shortestLength, length);
  assert.equal(target.truncated, false);
});

test('chainFromParents returns ids from root to target', () => {
  const parent = new Map([
    ['', null],
    ['a', ''],
    ['b', 'a'],
  ]);
  assert.deepEqual(chainFromParents(parent, 'b'), ['', 'a', 'b']);
  assert.deepEqual(chainFromParents(parent, ''), ['']);
});
