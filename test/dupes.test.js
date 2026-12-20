import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findDuplicates } from '../src/analyzers/dupes.js';
import { graphOf, loadFixtureGraph, lockV3 } from '../testkit/helpers.js';

test('reports packages installed in several versions with their dependents', () => {
  const result = findDuplicates(loadFixtureGraph('v3-basic.json'));
  assert.equal(result.groups.length, 1);
  assert.equal(result.potentialSavings, 1);
  const [group] = result.groups;
  assert.equal(group.name, 'shared');
  assert.equal(group.versionCount, 2);
  assert.deepEqual(group.versions.map((v) => v.version), ['1.0.0', '2.0.0']);
  assert.deepEqual(
    group.versions[0].dependents.map((d) => d.label),
    ['a@1.0.0', 'c@1.0.0', 'dev-tool@1.0.0'],
  );
  assert.deepEqual(group.versions[1].dependents.map((d) => [d.label, d.range]), [['b@1.0.0', '^2.0.0']]);
});

test('no duplicates in a clean lockfile', () => {
  const result = findDuplicates(loadFixtureGraph('v2-basic.json'));
  assert.deepEqual(result, { groups: [], potentialSavings: 0 });
});

test('the same version installed twice is not a duplicate', () => {
  const graph = graphOf(
    lockV3(
      { a: '*', x: '*' },
      {
        'node_modules/a': { version: '1.0.0', dependencies: { x: '^1.0.0' } },
        'node_modules/a/node_modules/x': { version: '1.0.0' },
        'node_modules/x': { version: '1.0.0' },
      },
    ),
  );
  assert.equal(findDuplicates(graph).groups.length, 0);
});

test('v1 lockfiles are analysed too', () => {
  const result = findDuplicates(loadFixtureGraph('v1-basic.json'));
  assert.equal(result.groups[0].name, 'shared');
  assert.equal(result.potentialSavings, 1);
});
