import { ANSI, PATH_COUNT_CAP } from './constants.js';

/**
 * Creates color helpers. With `enabled === false` they return text unchanged.
 * @param {boolean} enabled
 */
export function createStyle(enabled) {
  const wrap =
    ([open, close]) =>
    (text) =>
      enabled ? `\u001b[${open}m${text}\u001b[${close}m` : String(text);
  return {
    bold: wrap(ANSI.BOLD),
    dim: wrap(ANSI.DIM),
    red: wrap(ANSI.RED),
    green: wrap(ANSI.GREEN),
    yellow: wrap(ANSI.YELLOW),
    cyan: wrap(ANSI.CYAN),
  };
}

/** @typedef {ReturnType<typeof createStyle>} Style */

/**
 * @param {{ name: string, version: string | null }} step
 * @returns {string}
 */
function stepLabel(step) {
  return step.version ? `${step.name}@${step.version}` : step.name;
}

/**
 * @param {number} count
 * @returns {string}
 */
function formatCount(count) {
  return count >= PATH_COUNT_CAP ? `${PATH_COUNT_CAP}+` : String(count);
}

/**
 * Merges root->target paths into a prefix tree so shared prefixes print once.
 * The first path is the shortest one; nodes it creates are flagged.
 * @param {Array<Array<{ id: string, name: string, version: string | null, kind: string | null }>>} paths
 */
function buildTrie(paths) {
  const root = { step: paths[0][0], children: new Map(), shortest: true };
  paths.forEach((path, index) => {
    let current = root;
    for (const step of path.slice(1)) {
      let child = current.children.get(step.id);
      if (!child) {
        child = { step, children: new Map(), shortest: index === 0 };
        current.children.set(step.id, child);
      }
      current = child;
    }
  });
  return root;
}

/**
 * @param {Array<Array<object>>} paths
 * @param {string} targetId
 * @param {Style} style
 * @returns {string[]}
 */
function renderTree(paths, targetId, style) {
  const trie = buildTrie(paths);
  const lines = [`  ${style.bold(trie.step.name)}${style.dim(' (root)')}`];

  const walk = (node, prefix) => {
    const children = [...node.children.values()];
    children.forEach((child, i) => {
      const last = i === children.length - 1;
      let text = stepLabel(child.step);
      if (child.step.id === targetId) text = style.bold(text) + style.cyan('  ◀ target');
      else if (child.shortest) text = style.green(text);
      if (child.step.kind && child.step.kind !== 'prod') {
        text += style.dim(` [${child.step.kind}]`);
      }
      lines.push(`${prefix}${last ? '└─ ' : '├─ '}${text}`);
      walk(child, prefix + (last ? '   ' : '│  '));
    });
  };
  walk(trie, '  ');
  return lines;
}

/**
 * @param {object} result output of explainWhy
 * @param {Style} style
 * @returns {string}
 */
export function renderWhy(result, style) {
  const blocks = result.targets.map((target) => {
    const lines = [`${style.bold(target.label)} ${style.dim(`(${target.category})`)}`];
    if (!target.reachable) {
      lines.push(style.yellow('  Not reachable from the root: orphan entry in the lockfile.'));
      return lines.join('\n');
    }
    const shown = target.paths.length;
    lines.push(
      target.truncated
        ? `  ${formatCount(target.totalPaths)} path(s) in total, showing ${shown}`
        : `  ${formatCount(target.totalPaths)} path(s)`,
    );
    if (target.direct) lines.push(`  ${style.green('Direct dependency of the root project.')}`);
    const shortest = target.paths[0].map(stepLabel).join(' › ');
    lines.push(`  Shortest (${target.shortestLength} hop(s)): ${shortest}`);
    lines.push('');
    lines.push(...renderTree(target.paths, target.id, style));
    return lines.join('\n');
  });
  return blocks.join('\n\n');
}

/**
 * @param {object} result output of findDuplicates
 * @param {Style} style
 * @returns {string}
 */
export function renderDupes(result, style) {
  if (result.groups.length === 0) return style.green('No duplicate package versions found.');
  const lines = [
    style.bold(
      `${result.groups.length} package(s) installed in multiple versions - ` +
        `potential savings: ${result.potentialSavings} install(s)`,
    ),
    '',
  ];
  for (const group of result.groups) {
    lines.push(`${style.bold(group.name)} ${style.dim(`(${group.versionCount} versions)`)}`);
    for (const entry of group.versions) {
      lines.push(`  ${style.yellow(entry.version)} ${style.dim(`${entry.installs.length} install(s)`)}`);
      const who = entry.dependents.map((dep) => `${dep.label} ${style.dim(dep.range)}`).join(', ');
      lines.push(`    required by: ${who || style.dim('(nobody)')}`);
    }
    lines.push('');
  }
  return lines.join('\n').trimEnd();
}

/**
 * @param {string} label
 * @param {string | number} value
 * @returns {string}
 */
function row(label, value) {
  return `  ${label.padEnd(18)}${value}`;
}

/**
 * @param {object} stats output of computeStats
 * @param {Style} style
 * @returns {string}
 */
export function renderStats(stats, style) {
  const c = stats.categories;
  const lines = [
    style.bold('Lockfile statistics'),
    row('Lockfile version', stats.lockfileVersion),
    row('Packages', stats.totalPackages),
    row('Direct', `${stats.direct} (${(stats.directRatio * 100).toFixed(1)}%)`),
    row('Transitive', stats.transitive),
    row('Max depth', stats.deepest ? `${stats.maxDepth} (${stats.deepest})` : stats.maxDepth),
    row('Categories', `prod ${c.prod}, dev ${c.dev}, optional ${c.optional}`),
    row('Unreachable', stats.unreachable),
    row('Unresolved', stats.unresolved),
    row('Cycles', stats.cycles.length),
  ];
  for (const cycle of stats.cycles) lines.push(`    ${style.yellow(cycle.join(' ↔ '))}`);
  if (stats.topDependedOn.length > 0) {
    lines.push('', style.bold('Most depended-on packages'));
    for (const entry of stats.topDependedOn) {
      lines.push(`  ${String(entry.dependents).padStart(4)}  ${entry.label}`);
    }
  }
  return lines.join('\n');
}

const LICENSE_HEADER = 'License';

/**
 * @param {object} result output of summarizeLicenses
 * @param {Style} style
 * @returns {string}
 */
export function renderLicenses(result, style) {
  const width = Math.max(LICENSE_HEADER.length, ...result.licenses.map((entry) => entry.license.length));
  const lines = [style.bold(`${LICENSE_HEADER.padEnd(width)}  Packages`)];
  for (const entry of result.licenses) {
    lines.push(`${entry.license.padEnd(width)}  ${entry.count}`);
  }
  if (result.deny.length > 0) {
    lines.push('');
    if (result.passed) {
      lines.push(style.green(`No denied licenses found (checked: ${result.deny.join(', ')}).`));
    } else {
      lines.push(style.red(`Denied licenses found (${result.violations.length}):`));
      for (const violation of result.violations) {
        lines.push(`  ${style.red('✖')} ${violation.label}  ${style.dim(violation.license)}`);
      }
    }
  }
  return lines.join('\n');
}
