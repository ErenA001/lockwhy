import { UNKNOWN_VERSION } from '../constants.js';
import { nodeLabel, packageNodes } from '../graph.js';
import { compareVersions } from '../versions.js';

/**
 * Finds packages installed in more than one distinct version.
 * The same version installed at several paths is not counted as a duplicate.
 * @param {import('../graph.js').Graph} graph
 * @returns {{
 *   groups: Array<{ name: string, versionCount: number, installCount: number,
 *     versions: Array<{ version: string, installs: string[],
 *       dependents: Array<{ id: string, label: string, range: string, kind: string }> }> }>,
 *   potentialSavings: number
 * }}
 */
export function findDuplicates(graph) {
  /** @type {Map<string, Map<string, { version: string, installs: string[], dependents: Map<string, object> }>>} */
  const byName = new Map();

  for (const node of packageNodes(graph)) {
    const versions = byName.get(node.name) ?? new Map();
    byName.set(node.name, versions);
    const key = node.version ?? UNKNOWN_VERSION;
    const entry = versions.get(key) ?? { version: key, installs: [], dependents: new Map() };
    versions.set(key, entry);
    entry.installs.push(node.id);
    for (const edge of graph.inc.get(node.id)) {
      if (entry.dependents.has(edge.from)) continue;
      entry.dependents.set(edge.from, {
        id: edge.from,
        label: nodeLabel(graph.nodes.get(edge.from)),
        range: edge.range,
        kind: edge.kind,
      });
    }
  }

  const groups = [];
  for (const [name, versions] of byName) {
    if (versions.size < 2) continue;
    const sorted = [...versions.values()].sort((a, b) => compareVersions(a.version, b.version));
    groups.push({
      name,
      versionCount: sorted.length,
      installCount: sorted.reduce((sum, entry) => sum + entry.installs.length, 0),
      versions: sorted.map((entry) => ({
        version: entry.version,
        installs: entry.installs,
        dependents: [...entry.dependents.values()].sort((a, b) => a.label.localeCompare(b.label)),
      })),
    });
  }
  groups.sort((a, b) => b.versionCount - a.versionCount || a.name.localeCompare(b.name));

  const potentialSavings = groups.reduce((sum, group) => sum + group.versionCount - 1, 0);
  return { groups, potentialSavings };
}
