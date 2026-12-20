import { UNKNOWN_LICENSE } from '../constants.js';
import { nodeLabel, packageNodes } from '../graph.js';

/**
 * Lower-cases an SPDX id and drops "-only", "-or-later" and "+" suffixes so
 * that `--deny GPL-3.0` also matches "GPL-3.0-only" and "GPL-3.0+".
 * @param {string} id
 * @returns {string}
 */
export function normalizeLicenseId(id) {
  return id
    .trim()
    .toLowerCase()
    .replace(/\+$/, '')
    .replace(/-(or-later|only)$/, '');
}

/**
 * Splits `--deny` values (repeatable, comma separated) into clean ids.
 * @param {string[]} values
 * @returns {string[]}
 */
export function parseDenyList(values) {
  return values
    .flatMap((value) => value.split(','))
    .map((value) => value.trim())
    .filter((value) => value !== '');
}

/**
 * Simplified SPDX evaluation: parentheses are ignored, "A OR B" is denied only
 * if every alternative is denied, "A AND B" is denied if any term is denied.
 * @param {string} expression
 * @param {Set<string>} denySet normalized denied ids
 * @returns {boolean}
 */
export function isDenied(expression, denySet) {
  const alternatives = expression.replace(/[()]/g, ' ').split(/\s+OR\s+/i);
  return alternatives.every((alternative) =>
    alternative.split(/\s+AND\s+/i).some((term) => denySet.has(normalizeLicenseId(term))),
  );
}

/**
 * Groups packages by license and checks them against a deny list.
 * @param {import('../graph.js').Graph} graph
 * @param {{ deny?: string[] }} [options]
 * @returns {object} JSON-serializable result
 */
export function summarizeLicenses(graph, options = {}) {
  const deny = options.deny ?? [];
  const denySet = new Set(deny.map(normalizeLicenseId));
  const packages = packageNodes(graph);

  /** @type {Map<string, string[]>} */
  const groups = new Map();
  const violations = [];

  for (const node of packages) {
    const license = node.license ?? UNKNOWN_LICENSE;
    const list = groups.get(license) ?? [];
    list.push(nodeLabel(node));
    groups.set(license, list);
    if (denySet.size > 0 && isDenied(license, denySet)) {
      violations.push({ id: node.id, name: node.name, version: node.version, label: nodeLabel(node), license });
    }
  }

  const licenses = [...groups.entries()]
    .map(([license, labels]) => ({ license, count: labels.length, packages: labels.sort() }))
    .sort((a, b) => b.count - a.count || a.license.localeCompare(b.license));

  return {
    totalPackages: packages.length,
    deny,
    licenses,
    violations,
    passed: violations.length === 0,
  };
}
