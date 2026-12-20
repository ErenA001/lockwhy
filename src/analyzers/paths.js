import { DEFAULT_MAX_PATHS, DFS_STEP_BUDGET, PATH_COUNT_CAP } from '../constants.js';
import { componentIndex, findSccs } from './cycles.js';

/**
 * Rebuilds the BFS shortest path to `targetId` from a parent map.
 * @param {Map<string, string | null>} parent
 * @param {string} targetId
 * @returns {string[]} ids from root to target
 */
export function chainFromParents(parent, targetId) {
  const ids = [];
  let current = targetId;
  while (current !== null && current !== undefined) {
    ids.unshift(current);
    current = parent.get(current);
  }
  return ids;
}

/**
 * Enumerates simple (cycle-free) root->target paths with DFS.
 * Branches that cannot reach the target are pruned using reverse
 * reachability, and a step budget bounds worst-case work.
 * @param {import('../graph.js').Graph} graph
 * @param {string} targetId
 * @param {{ limit?: number, stepBudget?: number }} [options]
 * @returns {{ paths: string[][], truncated: boolean }}
 */
export function enumeratePaths(graph, targetId, options = {}) {
  const limit = options.limit ?? DEFAULT_MAX_PATHS;
  const stepBudget = options.stepBudget ?? DFS_STEP_BUDGET;

  const canReach = new Set([targetId]);
  const queue = [targetId];
  for (let head = 0; head < queue.length; head += 1) {
    for (const edge of graph.inc.get(queue[head])) {
      if (canReach.has(edge.from)) continue;
      canReach.add(edge.from);
      queue.push(edge.from);
    }
  }
  if (!canReach.has(graph.rootId)) return { paths: [], truncated: false };

  /** @type {string[][]} */
  const paths = [];
  const onPath = new Set([graph.rootId]);
  const trail = [graph.rootId];
  let steps = 0;
  let stopped = false;

  const visit = (id) => {
    if (id === targetId) {
      paths.push([...trail]);
      // Collect one extra path so we know whether the limit really truncated.
      if (paths.length > limit) stopped = true;
      return;
    }
    const tried = new Set();
    for (const edge of graph.out.get(id)) {
      if (stopped) return;
      if (tried.has(edge.to) || !canReach.has(edge.to) || onPath.has(edge.to)) continue;
      tried.add(edge.to);
      steps += 1;
      if (steps > stepBudget) {
        stopped = true;
        return;
      }
      onPath.add(edge.to);
      trail.push(edge.to);
      visit(edge.to);
      trail.pop();
      onPath.delete(edge.to);
    }
  };

  visit(graph.rootId);
  if (paths.length > limit) paths.length = limit;
  return { paths, truncated: stopped };
}

/**
 * Creates a memoized path counter. Counting happens on the SCC condensation
 * (a DAG), so cycles cannot cause infinite loops; inside a cycle, paths are
 * counted per way of *entering* the cycle. Results saturate at PATH_COUNT_CAP.
 * @param {import('../graph.js').Graph} graph
 * @param {number} [cap]
 * @returns {(id: string) => number} number of root->id paths
 */
export function createPathCounter(graph, cap = PATH_COUNT_CAP) {
  const components = findSccs(graph);
  const componentOf = componentIndex(components);
  const rootComponent = componentOf.get(graph.rootId);
  /** @type {Map<number, number>} */
  const memo = new Map();

  const ways = (component) => {
    if (component === rootComponent) return 1;
    if (memo.has(component)) return memo.get(component);
    let total = 0;
    for (const member of components[component]) {
      for (const edge of graph.inc.get(member)) {
        const fromComponent = componentOf.get(edge.from);
        if (fromComponent === component) continue; // edge inside the cycle
        total += ways(fromComponent);
        if (total >= cap) {
          total = cap;
          break;
        }
      }
      if (total >= cap) break;
    }
    memo.set(component, total);
    return total;
  };

  return (id) => ways(componentOf.get(id));
}
