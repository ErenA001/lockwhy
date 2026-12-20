import { DEFAULT_MAX_PATHS } from '../constants.js';
import { PackageNotFoundError, UsageError } from '../errors.js';
import { bfsFrom, nodeLabel, packageNodes } from '../graph.js';
import { compareVersions } from '../versions.js';
import { chainFromParents, createPathCounter, enumeratePaths } from './paths.js';

/**
 * Splits "name", "name@1.2.3" or "@scope/name@1.2.3".
 * @param {string} spec
 * @returns {{ name: string, version: string | null }}
 */
export function parseSpec(spec) {
  if (typeof spec !== 'string' || spec.trim() === '') {
    throw new UsageError('Package name must not be empty');
  }
  const trimmed = spec.trim();
  const at = trimmed.lastIndexOf('@');
  if (at > 0) {
    return { name: trimmed.slice(0, at), version: trimmed.slice(at + 1) || null };
  }
  return { name: trimmed, version: null };
}

/**
 * @param {import('../graph.js').Graph} graph
 * @param {string[]} ids
 * @returns {Array<{ id: string, name: string, version: string | null, kind: string | null }>}
 */
function toSteps(graph, ids) {
  return ids.map((id, i) => {
    const node = graph.nodes.get(id);
    let kind = null;
    if (i > 0) {
      const edge = graph.out.get(ids[i - 1]).find((candidate) => candidate.to === id);
      kind = edge ? edge.kind : null;
    }
    return { id, name: node.name, version: node.version, kind };
  });
}

/**
 * @param {import('../graph.js').Graph} graph
 * @param {string} spec
 * @param {{ name: string, version: string | null }} query
 * @returns {PackageNotFoundError}
 */
function notFound(graph, spec, query) {
  const versions = packageNodes(graph)
    .filter((node) => node.name === query.name)
    .map((node) => node.version);
  // Sorted so the hint is deterministic and independent of lockfile order.
  const unique = [...new Set(versions)].sort(compareVersions);
  const hint = unique.length > 0 ? ` (installed versions of "${query.name}": ${unique.join(', ')})` : '';
  return new PackageNotFoundError(`Package "${spec}" is not in the lockfile${hint}`);
}

/**
 * Explains why a package is installed: every dependency path from the root
 * (shortest first), plus the total number of paths.
 * @param {import('../graph.js').Graph} graph
 * @param {string} spec "name" or "name@version"
 * @param {{ maxPaths?: number }} [options]
 * @returns {object} JSON-serializable result
 * @throws {PackageNotFoundError | UsageError}
 */
export function explainWhy(graph, spec, options = {}) {
  const maxPaths = options.maxPaths ?? DEFAULT_MAX_PATHS;
  const query = parseSpec(spec);
  const targets = packageNodes(graph)
    .filter((node) => node.name === query.name && (query.version === null || node.version === query.version))
    .sort((a, b) => compareVersions(a.version, b.version));
  if (targets.length === 0) throw notFound(graph, spec, query);

  const { parent } = bfsFrom(graph);
  const countPaths = createPathCounter(graph);
  const rootTargets = new Set(graph.out.get(graph.rootId).map((edge) => edge.to));

  const entries = targets.map((node) => {
    const reachable = parent.has(node.id);
    let paths = [];
    let truncated = false;
    let totalPaths = 0;

    if (reachable) {
      const shortest = chainFromParents(parent, node.id);
      const enumerated = enumeratePaths(graph, node.id, { limit: maxPaths });
      const others = [...enumerated.paths].sort((a, b) => a.length - b.length);
      const seen = new Set([shortest.join('\u0000')]);
      const merged = [shortest];
      for (const ids of others) {
        const key = ids.join('\u0000');
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(ids);
      }
      paths = merged.slice(0, maxPaths).map((ids) => toSteps(graph, ids));
      totalPaths = countPaths(node.id);
      truncated = enumerated.truncated || merged.length > maxPaths;
    }

    return {
      id: node.id,
      name: node.name,
      version: node.version,
      label: nodeLabel(node),
      category: node.category,
      reachable,
      direct: rootTargets.has(node.id),
      totalPaths,
      truncated,
      shortestLength: paths.length > 0 ? paths[0].length - 1 : null,
      paths,
    };
  });

  return { query: spec, matches: entries.length, targets: entries };
}
