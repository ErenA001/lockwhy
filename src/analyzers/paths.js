import { DEFAULT_MAX_PATHS, DFS_STEP_BUDGET, PATH_COUNT_CAP } from '../constants.js';
import { componentIndex, findSccs } from './cycles.js';

/**
 * Rebuilds the BFS shortest path to `targetId` from a parent map.
 * Built back-to-front with push + reverse (O(n)); repeated `unshift`
 * would be O(n^2) on very long chains.
 * @param {Map<string, string | null>} parent
 * @param {string} targetId
 * @returns {string[]} ids from root to target
 */
export function chainFromParents(parent, targetId) {
  const ids = [];
  let current = targetId;
  while (current !== null && current !== undefined) {
    ids.push(current);
    current = parent.get(current);
  }
  return ids.reverse();
}

/**
 * Enumerates simple (cycle-free) root->target paths with DFS.
 * Branches that cannot reach the target are pruned using reverse
 * reachability, and a step budget bounds worst-case work.
 * The DFS uses an explicit stack, so path depth is not limited by the
 * JavaScript call stack.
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
  const frames = [{ id: graph.rootId, next: 0, tried: new Set() }];
  let steps = 0;
  let stopped = false;

  while (frames.length > 0 && !stopped) {
    const frame = frames[frames.length - 1];
    const edges = graph.out.get(frame.id);

    if (frame.next >= edges.length) {
      frames.pop();
      onPath.delete(frame.id);
      trail.pop();
      continue;
    }

    const to = edges[frame.next].to;
    frame.next += 1;
    if (frame.tried.has(to) || !canReach.has(to) || onPath.has(to)) continue;
    frame.tried.add(to);

    steps += 1;
    if (steps > stepBudget) {
      stopped = true;
      break;
    }

    onPath.add(to);
    trail.push(to);
    if (to === targetId) {
      paths.push([...trail]);
      // Collect one extra path so we know whether the limit really truncated.
      if (paths.length > limit) stopped = true;
      onPath.delete(to);
      trail.pop();
      continue;
    }
    frames.push({ id: to, next: 0, tried: new Set() });
  }

  if (paths.length > limit) paths.length = limit;
  return { paths, truncated: stopped };
}

/**
 * Creates a memoized path counter. Counting happens on the SCC condensation
 * (a DAG), so cycles cannot cause infinite loops; inside a cycle, paths are
 * counted per way of *entering* the cycle. Results saturate at PATH_COUNT_CAP.
 * The post-order traversal uses an explicit stack, so very deep graphs
 * cannot overflow the call stack.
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

  /** Components with an edge into `component` (one entry per edge). */
  const predecessors = (component) => {
    const result = [];
    for (const member of components[component]) {
      for (const edge of graph.inc.get(member)) {
        const fromComponent = componentOf.get(edge.from);
        if (fromComponent !== component) result.push(fromComponent); // skip edges inside the cycle
      }
    }
    return result;
  };

  const ways = (start) => {
    if (start === rootComponent) return 1;
    if (memo.has(start)) return memo.get(start);

    const stack = [{ component: start, preds: predecessors(start), next: 0, total: 0 }];
    let result = 0;

    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      let descended = false;

      while (frame.next < frame.preds.length && frame.total < cap) {
        const pred = frame.preds[frame.next];
        if (pred === rootComponent) {
          frame.total += 1;
          frame.next += 1;
        } else if (memo.has(pred)) {
          frame.total += memo.get(pred);
          frame.next += 1;
        } else {
          stack.push({ component: pred, preds: predecessors(pred), next: 0, total: 0 });
          descended = true;
          break;
        }
      }
      if (descended) continue;

      const total = Math.min(frame.total, cap);
      memo.set(frame.component, total);
      stack.pop();
      if (stack.length === 0) {
        result = total;
      } else {
        const parent = stack[stack.length - 1];
        parent.total += total;
        parent.next += 1;
      }
    }
    return result;
  };

  return (id) => ways(componentOf.get(id));
}
