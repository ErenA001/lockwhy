import { test } from 'node:test';
import assert from 'node:assert/strict';
import { componentIndex, findCycles, findSccs } from '../src/analyzers/cycles.js';
import { graphOf, loadFixtureGraph, lockV3 } from '../testkit/helpers.js';

test('Tarjan finds the {a, b} component', () => {
  const graph = loadFixtureGraph('cycle.json');
  const sizes = findSccs(graph).map((component) => component.length).sort();
  assert.deepEqual(sizes, [1, 1, 2]);
  const index = componentIndex(findSccs(graph));
  assert.equal(index.get('node_modules/a'), index.get('node_modules/b'));
  assert.notEqual(index.get('node_modules/a'), index.get('node_modules/c'));
});

test('findCycles reports only real cycles', () => {
  assert.equal(findCycles(loadFixtureGraph('cycle.json')).length, 1);
  assert.equal(findCycles(loadFixtureGraph('v3-basic.json')).length, 0);
});

test('a package depending on itself is a cycle', () => {
  const graph = graphOf(
    lockV3({ x: '*' }, { 'node_modules/x': { version: '1.0.0', dependencies: { x: '*' } } }),
  );
  const cycles = findCycles(graph);
  assert.equal(cycles.length, 1);
  assert.deepEqual(cycles[0].members, ['node_modules/x']);
});

test('very long chains do not overflow the stack (iterative Tarjan)', () => {
  const length = 3000;
  const packages = {};
  for (let i = 0; i < length; i += 1) {
    packages[`node_modules/p${i}`] = {
      version: '1.0.0',
      dependencies: i < length - 1 ? { [`p${i + 1}`]: '*' } : {},
    };
  }
  const graph = graphOf(lockV3({ p0: '*' }, packages));
  assert.equal(findSccs(graph).length, length + 1); // chain + root, all singletons
});
