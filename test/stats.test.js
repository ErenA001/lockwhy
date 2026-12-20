import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeStats } from '../src/analyzers/stats.js';
import { graphOf, loadFixtureGraph, lockV3 } from '../testkit/helpers.js';

test('computes counts, depth, categories and top dependents', () => {
  const stats = computeStats(loadFixtureGraph('v3-basic.json'));
  assert.equal(stats.totalPackages, 8);
  assert.equal(stats.direct, 4);
  assert.equal(stats.transitive, 4);
  assert.equal(stats.directRatio, 0.5);
  assert.equal(stats.maxDepth, 3);
  assert.equal(stats.deepest, 'nolic@1.0.0');
  assert.deepEqual(stats.categories, { prod: 6, dev: 1, optional: 1 });
  assert.equal(stats.unreachable, 0);
  assert.deepEqual(stats.cycles, []);
  assert.equal(stats.topDependedOn[0].label, 'shared@1.0.0');
  assert.equal(stats.topDependedOn[0].dependents, 3);
});

test('the top list length is configurable', () => {
  const stats = computeStats(loadFixtureGraph('v3-basic.json'), { top: 1 });
  assert.equal(stats.topDependedOn.length, 1);
});

test('cycles are listed with sorted labels', () => {
  const stats = computeStats(loadFixtureGraph('cycle.json'));
  assert.deepEqual(stats.cycles, [['a@1.0.0', 'b@1.0.0']]);
});

test('an empty project yields zeros without dividing by zero', () => {
  const stats = computeStats(graphOf(lockV3({}, {})));
  assert.equal(stats.totalPackages, 0);
  assert.equal(stats.directRatio, 0);
  assert.equal(stats.maxDepth, 0);
  assert.equal(stats.deepest, null);
});

test('orphan entries count as unreachable', () => {
  const stats = computeStats(graphOf(lockV3({}, { 'node_modules/lonely': { version: '1.0.0' } })));
  assert.equal(stats.unreachable, 1);
});
