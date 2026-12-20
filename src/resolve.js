import { NODE_MODULES_SEGMENT } from './constants.js';

/**
 * Directory that contains the node_modules folder holding `id`.
 * "node_modules/a/node_modules/b" -> "node_modules/a"; "node_modules/a" -> "".
 * @param {string} id install path of a package
 * @returns {string}
 */
export function parentDir(id) {
  const index = id.lastIndexOf(NODE_MODULES_SEGMENT);
  return index <= 0 ? '' : id.slice(0, index - 1);
}

/**
 * Package name implied by an install path ("node_modules/@s/x" -> "@s/x").
 * Paths without node_modules (workspace folders) are returned unchanged.
 * @param {string} id
 * @returns {string}
 */
export function installName(id) {
  const index = id.lastIndexOf(NODE_MODULES_SEGMENT);
  return index === -1 ? id : id.slice(index + NODE_MODULES_SEGMENT.length);
}

/**
 * True when the package is installed directly under the root node_modules.
 * @param {string} id
 * @returns {boolean}
 */
export function isTopLevelInstall(id) {
  return id.startsWith(NODE_MODULES_SEGMENT) && parentDir(id) === '';
}

/**
 * Locations Node would check for `depName` when required from `fromId`,
 * nearest first (own node_modules, then each ancestor, finally the root).
 * @param {string} fromId install path of the requiring package ("" = root)
 * @param {string} depName
 * @returns {string[]}
 */
export function candidatePaths(fromId, depName) {
  const result = [];
  let base = fromId;
  for (;;) {
    result.push(base === '' ? `${NODE_MODULES_SEGMENT}${depName}` : `${base}/${NODE_MODULES_SEGMENT}${depName}`);
    if (base === '') return result;
    base = parentDir(base);
  }
}

/**
 * Mimics Node's resolution: first existing candidate wins.
 * @param {(id: string) => boolean} exists
 * @param {string} fromId
 * @param {string} depName
 * @returns {string | null} install path or null when nothing matches
 */
export function resolveInstallPath(exists, fromId, depName) {
  for (const candidate of candidatePaths(fromId, depName)) {
    if (exists(candidate)) return candidate;
  }
  return null;
}
