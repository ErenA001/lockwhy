import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bfsFrom, nodeLabel } from '../src/graph.js';
import { graphOf, loadFixtureGraph, lockV3 } from '../testkit/helpers.js';

test('v3 graph has resolved edges, categories and nested resolution', () => {
  const graph = loadFixtureGraph('v3-basic.json');
  assert.equal(graph.nodes.size, 9); // 8 packages + root
  assert.deepEqual(graph.unresolved, []);
  assert.equal(graph.nodes.get('node_modules/dev-tool').category, 'dev');
  assert.equal(graph.nodes.get('node_modules/opt').category, 'optional');
  const bTargets = graph.out.get('node_modules/b').map((edge) => edge.to);
  assert.deepEqual(bTargets, ['node_modules/b/node_modules/shared']);
  const cTargets = graph.out.get('node_modules/c').map((edge) => edge.to);
  assert.ok(cTargets.includes('node_modules/shared'));
});

test('v1 graph infers root dependencies from packages nobody requires', () => {
  const graph = loadFixtureGraph('v1-basic.json');
  const rootNames = graph.out.get('').map((edge) => edge.name).sort();
  assert.deepEqual(rootNames, ['a', 'b', 'dev-only']);
  assert.equal(graph.out.get('node_modules/b')[0].to, 'node_modules/b/node_modules/shared');
});

test('missing prod dependencies are reported, missing optional ones are not', () => {
  const missing = graphOf(lockV3({ gone: '^1.0.0' }, {}));
  assert.equal(missing.unresolved.length, 1);
  assert.equal(missing.unresolved[0].name, 'gone');

  const optional = graphOf(lockV3({}, {}, { optionalDependencies: { gone: '^1.0.0' } }));
  assert.equal(optional.unresolved.length, 0);
});

test('workspace links resolve to the real package folder', () => {
  const graph = graphOf(
    lockV3(
      { 'ws-lib': '*' },
      {
        'node_modules/ws-lib': { resolved: 'packages/ws-lib', link: true },
        'packages/ws-lib': { name: 'ws-lib', version: '1.0.0', dependencies: { dep: '^1.0.0' } },
        'node_modules/dep': { version: '1.0.0' },
      },
    ),
  );
  assert.equal(graph.nodes.size, 3);
  assert.equal(graph.out.get('')[0].to, 'packages/ws-lib');
  assert.equal(graph.out.get('packages/ws-lib')[0].to, 'node_modules/dep');
});

test('bfsFrom returns shortest depths and nodeLabel formats names', () => {
  const graph = loadFixtureGraph('v3-basic.json');
  const { depth } = bfsFrom(graph);
  assert.equal(depth.get('node_modules/shared'), 2);
  assert.equal(depth.get('node_modules/nolic'), 3);
  assert.equal(nodeLabel(graph.nodes.get('node_modules/a')), 'a@1.0.0');
  assert.equal(nodeLabel(graph.nodes.get('')), 'demo-app');
});
