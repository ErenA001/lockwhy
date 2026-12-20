import { CATEGORY, EDGE_KIND, ROOT_ID } from './constants.js';
import { installName, isTopLevelInstall, resolveInstallPath } from './resolve.js';

/**
 * @typedef {{
 *   id: string, name: string, version: string | null, license: string | null,
 *   category: string, isRoot: boolean
 * }} PackageNode
 * @typedef {{ from: string, to: string, name: string, range: string, kind: string }} Edge
 * @typedef {{
 *   lockfileVersion: number, rootId: string,
 *   nodes: Map<string, PackageNode>, out: Map<string, Edge[]>, inc: Map<string, Edge[]>,
 *   unresolved: Array<{ from: string, name: string, range: string, kind: string }>
 * }} Graph
 */

/**
 * "name@version" (or just the name when there is no version).
 * @param {{ name: string, version: string | null }} node
 * @returns {string}
 */
export function nodeLabel(node) {
  return node.version ? `${node.name}@${node.version}` : node.name;
}

/**
 * All nodes except the synthetic root.
 * @param {Graph} graph
 * @returns {PackageNode[]}
 */
export function packageNodes(graph) {
  return [...graph.nodes.values()].filter((node) => !node.isRoot);
}

/**
 * @param {import('./parser.js').RawPackage} raw
 * @returns {PackageNode}
 */
function toNode(raw) {
  let category = CATEGORY.PROD;
  if (raw.optional) category = CATEGORY.OPTIONAL;
  else if (raw.dev || raw.devOptional) category = CATEGORY.DEV;
  return {
    id: raw.id,
    name: raw.name,
    version: raw.version,
    license: raw.license,
    category,
    isRoot: false,
  };
}

/**
 * v1 lockfiles do not store the root's dependencies. Heuristic: top-level
 * packages nobody else requires are the root's direct dependencies; if there
 * are none (everything is in a cycle) all top-level packages are used.
 * @param {Map<string, PackageNode>} nodes
 * @param {Map<string, Edge[]>} inc
 * @returns {import('./parser.js').RawDependency[]}
 */
function inferRootDeps(nodes, inc) {
  const topLevel = [...nodes.values()].filter((node) => !node.isRoot && isTopLevelInstall(node.id));
  const orphans = topLevel.filter((node) => inc.get(node.id).length === 0);
  const chosen = orphans.length > 0 ? orphans : topLevel;
  return chosen.map((node) => {
    let kind = EDGE_KIND.PROD;
    if (node.category === CATEGORY.DEV) kind = EDGE_KIND.DEV;
    else if (node.category === CATEGORY.OPTIONAL) kind = EDGE_KIND.OPTIONAL;
    return { name: installName(node.id), range: '*', kind };
  });
}

/**
 * Turns a parsed lockfile into a resolved dependency graph. Dependency
 * names are resolved to concrete install paths with Node's lookup rules.
 * @param {import('./parser.js').ParsedLockfile} parsed
 * @returns {Graph}
 */
export function buildGraph(parsed) {
  /** @type {Map<string, PackageNode>} */
  const nodes = new Map();
  /** @type {Map<string, Edge[]>} */
  const out = new Map();
  /** @type {Map<string, Edge[]>} */
  const inc = new Map();
  /** @type {Map<string, string>} */
  const aliases = new Map(); // workspace symlink path -> real folder
  const unresolved = [];

  const register = (node) => {
    nodes.set(node.id, node);
    out.set(node.id, []);
    inc.set(node.id, []);
  };

  register({
    id: ROOT_ID,
    name: parsed.rootName,
    version: null,
    license: null,
    category: CATEGORY.PROD,
    isRoot: true,
  });
  for (const raw of parsed.packages) {
    if (raw.link !== null) aliases.set(raw.id, raw.link);
    else register(toNode(raw));
  }

  const exists = (id) => nodes.has(id) || aliases.has(id);

  const connect = (fromId, dep) => {
    const installPath = resolveInstallPath(exists, fromId, dep.name);
    const toId = installPath === null ? null : (aliases.get(installPath) ?? installPath);
    if (toId === null || !nodes.has(toId)) {
      // Missing optional/peer deps are normal (platform-specific packages).
      if (dep.kind === EDGE_KIND.PROD || dep.kind === EDGE_KIND.DEV) {
        unresolved.push({ from: fromId, name: dep.name, range: dep.range, kind: dep.kind });
      }
      return;
    }
    const edge = Object.freeze({ from: fromId, to: toId, name: dep.name, range: dep.range, kind: dep.kind });
    out.get(fromId).push(edge);
    inc.get(toId).push(edge);
  };

  for (const raw of parsed.packages) {
    if (raw.link !== null) continue;
    for (const dep of raw.deps) connect(raw.id, dep);
  }
  const rootDeps = parsed.rootDeps ?? inferRootDeps(nodes, inc);
  for (const dep of rootDeps) connect(ROOT_ID, dep);

  return { lockfileVersion: parsed.lockfileVersion, rootId: ROOT_ID, nodes, out, inc, unresolved };
}

/**
 * Breadth-first search; yields shortest hop distance and a parent map.
 * @param {Graph} graph
 * @param {string} [startId]
 * @returns {{ depth: Map<string, number>, parent: Map<string, string | null> }}
 */
export function bfsFrom(graph, startId = graph.rootId) {
  const depth = new Map([[startId, 0]]);
  const parent = new Map([[startId, null]]);
  const queue = [startId];
  for (let head = 0; head < queue.length; head += 1) {
    const current = queue[head];
    for (const edge of graph.out.get(current)) {
      if (depth.has(edge.to)) continue;
      depth.set(edge.to, depth.get(current) + 1);
      parent.set(edge.to, current);
      queue.push(edge.to);
    }
  }
  return { depth, parent };
}
