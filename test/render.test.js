import { test } from 'node:test';
import assert from 'node:assert/strict';
import { explainWhy } from '../src/analyzers/why.js';
import { findDuplicates } from '../src/analyzers/dupes.js';
import { computeStats } from '../src/analyzers/stats.js';
import { summarizeLicenses } from '../src/analyzers/licenses.js';
import { createStyle, renderDupes, renderLicenses, renderStats, renderWhy } from '../src/render.js';
import { loadFixtureGraph } from '../testkit/helpers.js';

const plain = createStyle(false);
const graph = loadFixtureGraph('v3-basic.json');

test('style helpers are no-ops when disabled and emit ANSI when enabled', () => {
  assert.equal(plain.red('x'), 'x');
  assert.match(createStyle(true).red('x'), /\u001b\[31mx\u001b\[39m/);
});

test('renderWhy prints a merged tree with the target marked', () => {
  const text = renderWhy(explainWhy(graph, 'shared@1.0.0'), plain);
  assert.match(text, /shared@1\.0\.0 \(prod\)/);
  assert.match(text, /3 path\(s\)/);
  assert.match(text, /Shortest \(2 hop\(s\)\): demo-app › a@1\.0\.0 › shared@1\.0\.0/);
  assert.match(text, /◀ target/);
  assert.match(text, /\[dev\]/);
  assert.doesNotMatch(text, /\u001b/);
});

test('renderDupes, renderStats and renderLicenses mention the key facts', () => {
  assert.match(renderDupes(findDuplicates(graph), plain), /potential savings: 1/);
  assert.match(renderStats(computeStats(graph), plain), /Packages\s+8/);
  const licenses = renderLicenses(summarizeLicenses(graph, { deny: ['GPL-3.0'] }), plain);
  assert.match(licenses, /Denied licenses found \(1\)/);
  assert.match(licenses, /dev-tool@1\.0\.0/);
});

test('renderDupes reports a clean lockfile', () => {
  assert.match(renderDupes({ groups: [], potentialSavings: 0 }, plain), /No duplicate/);
});
