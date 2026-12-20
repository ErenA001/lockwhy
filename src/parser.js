import {
  DEFAULT_ROOT_NAME,
  DEPENDENCY_FIELDS,
  EDGE_KIND,
  ROOT_ID,
  SUPPORTED_LOCKFILE_VERSIONS,
} from './constants.js';
import { InvalidLockfileError, UnsupportedVersionError } from './errors.js';
import { installName } from './resolve.js';

/**
 * @typedef {{ name: string, range: string, kind: string }} RawDependency
 * @typedef {{
 *   id: string, name: string, version: string | null, license: string | null,
 *   dev: boolean, optional: boolean, devOptional: boolean,
 *   link: string | null, deps: RawDependency[]
 * }} RawPackage
 * @typedef {{
 *   lockfileVersion: number, rootName: string,
 *   rootDeps: RawDependency[] | null, packages: RawPackage[]
 * }} ParsedLockfile
 */

/**
 * @param {unknown} value
 * @returns {value is Record<string, any>}
 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Normalizes the many shapes of a license field to a single string.
 * @param {unknown} value
 * @returns {string | null}
 */
export function normalizeLicense(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  if (isPlainObject(value)) return normalizeLicense(value.type);
  if (Array.isArray(value)) {
    const parts = value.map(normalizeLicense).filter((part) => part !== null);
    return parts.length > 0 ? parts.join(' OR ') : null;
  }
  return null;
}

/**
 * Reads dependency blocks of a lockfile entry into a flat, de-duplicated list.
 * @param {Record<string, any>} entry
 * @returns {RawDependency[]}
 */
function collectDeps(entry) {
  /** @type {Map<string, RawDependency>} */
  const seen = new Map();
  for (const [field, kind] of DEPENDENCY_FIELDS) {
    const block = entry[field];
    if (!isPlainObject(block)) continue;
    for (const [name, range] of Object.entries(block)) {
      if (!seen.has(name)) seen.set(name, { name, range: String(range), kind });
    }
  }
  return [...seen.values()];
}

/**
 * @param {string} id
 * @param {Record<string, any>} entry
 * @returns {RawPackage}
 */
function toRaw(id, entry) {
  const link = entry.link === true && typeof entry.resolved === 'string' ? entry.resolved : null;
  return {
    id,
    name: typeof entry.name === 'string' ? entry.name : installName(id),
    version: typeof entry.version === 'string' ? entry.version : null,
    license: normalizeLicense(entry.license),
    dev: entry.dev === true,
    optional: entry.optional === true,
    devOptional: entry.devOptional === true,
    link,
    deps: link === null ? collectDeps(entry) : [],
  };
}

/**
 * lockfileVersion 2/3: flat `packages` map keyed by install path.
 * @param {Record<string, any>} lock
 * @returns {ParsedLockfile}
 */
function parseModern(lock) {
  let rootName = typeof lock.name === 'string' ? lock.name : DEFAULT_ROOT_NAME;
  /** @type {RawDependency[] | null} */
  let rootDeps = null;
  /** @type {RawPackage[]} */
  const packages = [];

  for (const [key, entry] of Object.entries(lock.packages)) {
    if (!isPlainObject(entry)) {
      throw new InvalidLockfileError(`packages["${key}"] must be an object`);
    }
    if (key === ROOT_ID) {
      if (typeof entry.name === 'string') rootName = entry.name;
      rootDeps = collectDeps(entry);
      continue;
    }
    packages.push(toRaw(key, entry));
  }
  return { lockfileVersion: lock.lockfileVersion, rootName, rootDeps, packages };
}

/**
 * Recursively flattens the nested v1 `dependencies` tree into install paths.
 * @param {Record<string, any>} block
 * @param {string} parentId
 * @param {RawPackage[]} out
 */
function walkLegacy(block, parentId, out) {
  for (const [name, entry] of Object.entries(block)) {
    if (!isPlainObject(entry)) {
      throw new InvalidLockfileError(`dependencies entry "${name}" must be an object`);
    }
    const id = parentId === ROOT_ID ? `node_modules/${name}` : `${parentId}/node_modules/${name}`;
    const deps = isPlainObject(entry.requires)
      ? Object.entries(entry.requires).map(([depName, range]) => ({
          name: depName,
          range: String(range),
          kind: EDGE_KIND.PROD,
        }))
      : [];
    out.push({
      id,
      name,
      version: typeof entry.version === 'string' ? entry.version : null,
      license: null, // v1 lockfiles do not record licenses
      dev: entry.dev === true,
      optional: entry.optional === true,
      devOptional: false,
      link: null,
      deps,
    });
    if (isPlainObject(entry.dependencies)) walkLegacy(entry.dependencies, id, out);
  }
}

/**
 * lockfileVersion 1: nested tree, no record of the root's own dependencies.
 * @param {Record<string, any>} lock
 * @returns {ParsedLockfile}
 */
function parseLegacy(lock) {
  /** @type {RawPackage[]} */
  const packages = [];
  walkLegacy(lock.dependencies, ROOT_ID, packages);
  return {
    lockfileVersion: lock.lockfileVersion,
    rootName: typeof lock.name === 'string' ? lock.name : DEFAULT_ROOT_NAME,
    rootDeps: null, // inferred later by the graph builder
    packages,
  };
}

/**
 * Parses lockfile text (v1, v2 or v3) into a format-independent structure.
 * @param {string} text raw file content
 * @returns {ParsedLockfile}
 * @throws {InvalidLockfileError | UnsupportedVersionError}
 */
export function parseLockfile(text) {
  let lock;
  try {
    lock = JSON.parse(text);
  } catch (cause) {
    throw new InvalidLockfileError(`Lockfile is not valid JSON: ${cause.message}`);
  }
  if (!isPlainObject(lock)) {
    throw new InvalidLockfileError('Lockfile must be a JSON object');
  }
  if (lock.lockfileVersion === undefined) {
    throw new InvalidLockfileError('Missing "lockfileVersion" field');
  }
  if (!SUPPORTED_LOCKFILE_VERSIONS.includes(lock.lockfileVersion)) {
    throw new UnsupportedVersionError(
      `Unsupported lockfileVersion ${JSON.stringify(lock.lockfileVersion)} ` +
        `(supported: ${SUPPORTED_LOCKFILE_VERSIONS.join(', ')})`,
    );
  }
  if (isPlainObject(lock.packages)) return parseModern(lock);
  if (isPlainObject(lock.dependencies)) return parseLegacy(lock);
  throw new InvalidLockfileError('Lockfile has neither a "packages" nor a "dependencies" section');
}
