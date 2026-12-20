import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { VERSION } from '../src/constants.js';
import { fixturePath } from '../testkit/helpers.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const SRC = join(ROOT, 'src');
const BIN = join(ROOT, 'bin', 'lockwhy.js');

test('every source module loads and exports something', async () => {
  const files = readdirSync(SRC, { recursive: true }).filter((file) => String(file).endsWith('.js'));
  assert.ok(files.length >= 10);
  for (const file of files) {
    const module = await import(pathToFileURL(join(SRC, String(file))).href);
    assert.ok(Object.keys(module).length > 0, `${file} has no exports`);
  }
});

test('package.json is ESM, uses node --test and matches VERSION', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.scripts.test, 'node --test');
  assert.equal(pkg.version, VERSION);
});

test('the real binary runs as a subprocess', () => {
  const version = spawnSync(process.execPath, [BIN, '--version'], { encoding: 'utf8' });
  assert.equal(version.status, 0);
  assert.equal(version.stdout.trim(), VERSION);

  const stats = spawnSync(process.execPath, [BIN, 'stats', '--file', fixturePath('v3-basic.json'), '--json'], {
    encoding: 'utf8',
  });
  assert.equal(stats.status, 0);
  assert.equal(JSON.parse(stats.stdout).totalPackages, 8);

  const missing = spawnSync(process.execPath, [BIN, 'why', 'nope', '--file', fixturePath('v3-basic.json')], {
    encoding: 'utf8',
  });
  assert.equal(missing.status, 6);
});
