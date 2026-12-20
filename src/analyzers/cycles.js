import { nodeLabel } from '../graph.js';

/**
 * Tarjan's strongly connected components, written iteratively so very deep
 * graphs cannot overflow the call stack.
 * @param {import('../graph.js').Graph} graph
 * @returns {string[][]} components as lists of node ids
 */
export function findSccs(graph) {
  /** @type {Map<string, number>} */
  const index = new Map();
  /** @type {Map<string, number>} */
  const low = new Map();
  const onStack = new Set();
  /** @type {string[]} */
  const stack = [];
  /** @type {string[][]} */
  const components = [];
  let counter = 0;

  const discover = (id) => {
    index.set(id, counter);
    low.set(id, counter);
    counter += 1;
    stack.push(id);
    onStack.add(id);
  };

  for (const start of graph.nodes.keys()) {
    if (index.has(start)) continue;
    discover(start);
    const work = [{ id: start, next: 0 }];

    while (work.length > 0) {
      const frame = work[work.length - 1];
      const edges = graph.out.get(frame.id);

      if (frame.next < edges.length) {
        const target = edges[frame.next].to;
        frame.next += 1;
        if (!index.has(target)) {
          discover(target);
          work.push({ id: target, next: 0 });
        } else if (onStack.has(target)) {
          low.set(frame.id, Math.min(low.get(frame.id), index.get(target)));
        }
        continue;
      }

      if (low.get(frame.id) === index.get(frame.id)) {
        const component = [];
        let member;
        do {
          member = stack.pop();
          onStack.delete(member);
          component.push(member);
        } while (member !== frame.id);
        components.push(component);
      }
      work.pop();
      if (work.length > 0) {
        const parent = work[work.length - 1];
        low.set(parent.id, Math.min(low.get(parent.id), low.get(frame.id)));
      }
    }
  }
  return components;
}

/**
 * Maps every node id to the index of its component.
 * @param {string[][]} components
 * @returns {Map<string, number>}
 */
export function componentIndex(components) {
  const map = new Map();
  components.forEach((component, i) => {
    for (const id of component) map.set(id, i);
  });
  return map;
}

/**
 * Components that really contain a cycle (size > 1, or a self-dependency).
 * @param {import('../graph.js').Graph} graph
 * @returns {Array<{ members: string[], labels: string[] }>}
 */
export function findCycles(graph) {
  const result = [];
  for (const component of findSccs(graph)) {
    const selfLoop = graph.out.get(component[0]).some((edge) => edge.to === component[0]);
    if (component.length === 1 && !selfLoop) continue;
    const members = [...component].sort();
    result.push({
      members,
      labels: members.map((id) => nodeLabel(graph.nodes.get(id))).sort(),
    });
  }
  return result.sort((a, b) => (a.members[0] < b.members[0] ? -1 : 1));
}
