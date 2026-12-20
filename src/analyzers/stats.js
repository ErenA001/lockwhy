import { CATEGORY, DEFAULT_TOP_N } from '../constants.js';
import { bfsFrom, nodeLabel, packageNodes } from '../graph.js';
import { findCycles } from './cycles.js';

/**
 * Summary numbers about the dependency graph.
 * @param {import('../graph.js').Graph} graph
 * @param {{ top?: number }} [options]
 * @returns {object} JSON-serializable result
 */
export function computeStats(graph, options = {}) {
  const top = options.top ?? DEFAULT_TOP_N;
  const packages = packageNodes(graph);
  const total = packages.length;
  const direct = new Set(graph.out.get(graph.rootId).map((edge) => edge.to)).size;
  const { depth } = bfsFrom(graph);

  let maxDepth = 0;
  let deepest = null;
  let unreachable = 0;
  const categories = { [CATEGORY.PROD]: 0, [CATEGORY.DEV]: 0, [CATEGORY.OPTIONAL]: 0 };

  for (const node of packages) {
    categories[node.category] += 1;
    const d = depth.get(node.id);
    if (d === undefined) {
      unreachable += 1;
    } else if (d > maxDepth) {
      maxDepth = d;
      deepest = nodeLabel(node);
    }
  }

  const topDependedOn = packages
    .map((node) => ({
      id: node.id,
      name: node.name,
      version: node.version,
      label: nodeLabel(node),
      dependents: new Set(
        graph.inc
          .get(node.id)
          .map((edge) => edge.from)
          .filter((from) => from !== graph.rootId && from !== node.id),
      ).size,
    }))
    .filter((entry) => entry.dependents > 0)
    .sort((a, b) => b.dependents - a.dependents || a.label.localeCompare(b.label))
    .slice(0, top);

  return {
    lockfileVersion: graph.lockfileVersion,
    totalPackages: total,
    direct,
    transitive: total - direct,
    directRatio: total === 0 ? 0 : direct / total,
    maxDepth,
    deepest,
    categories,
    unreachable,
    unresolved: graph.unresolved.length,
    cycles: findCycles(graph).map((cycle) => cycle.labels),
    topDependedOn,
  };
}
