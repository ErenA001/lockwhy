import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from '../src/graph.js';
import { parseLockfile } from '../src/parser.js';

/** Absolute path of the fixtures directory. */
export const FIXTURES_DIR = fileURLToPath(new URL('../fixtures/', import.meta.url));

/**
 * @param {string} name file name inside fixtures/
 * @returns {string} absolute path
 */
export function fixturePath(name) {
  return join(FIXTURES_DIR, name);
}

/**
 * @param {string} name
 * @returns {string} raw file content
 */
export function readFixture(name) {
  return readFileSync(fixturePath(name), 'utf8');
}

/**
 * @param {string} name
 * @returns {import('../src/graph.js').Graph}
 */
export function loadFixtureGraph(name) {
  return buildGraph(parseLockfile(readFixture(name)));
}

/**
 * Builds a lockfileVersion 3 object for synthetic tests.
 * @param {Record<string, string>} rootDeps root "dependencies"
 * @param {Record<string, object>} packages entries keyed by install path
 * @param {Record<string, unknown>} [rootExtra] extra root fields
 * @returns {object}
 */
export function lockV3(rootDeps, packages, rootExtra = {}) {
  return {
    name: 'test-root',
    lockfileVersion: 3,
    packages: { '': { name: 'test-root', dependencies: rootDeps, ...rootExtra }, ...packages },
  };
}

/**
 * Graph from an in-memory lock object.
 * @param {object} lock
 * @returns {import('../src/graph.js').Graph}
 */
export function graphOf(lock) {
  return buildGraph(parseLockfile(JSON.stringify(lock)));
}

/**
 * Fake I/O for CLI tests. `files` serves in-memory lockfiles by path;
 * everything else is read from disk.
 * @param {{ files?: Record<string, string> }} [options]
 */
export function makeIo({ files = {} } = {}) {
  const out = [];
  const err = [];
  const io = {
    stdout: { write: (text) => out.push(text) },
    stderr: { write: (text) => err.push(text) },
    readFile: (path) => (path in files ? files[path] : readFileSync(path, 'utf8')),
    color: false,
  };
  return { io, stdout: () => out.join(''), stderr: () => err.join('') };
}

/**
 * Diamond-shaped graph with 2^layers root->target paths.
 * @param {number} layers
 * @returns {object}
 */
export function layeredLock(layers) {
  const packages = {};
  for (let i = 0; i < layers; i += 1) {
    const deps = i === layers - 1 ? { target: '*' } : { [`l${i + 1}a`]: '*', [`l${i + 1}b`]: '*' };
    for (const side of ['a', 'b']) {
      packages[`node_modules/l${i}${side}`] = { version: '1.0.0', dependencies: deps };
    }
  }
  packages['node_modules/target'] = { version: '1.0.0' };
  return lockV3({ l0a: '*', l0b: '*' }, packages);
}
