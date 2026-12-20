/**
 * Splits "1.2.3-beta.1+build" into its numeric core and prerelease tag.
 * @param {string} version
 * @returns {[string, string | null]}
 */
function splitVersion(version) {
  const withoutBuild = version.split('+')[0];
  const dash = withoutBuild.indexOf('-');
  return dash === -1
    ? [withoutBuild, null]
    : [withoutBuild.slice(0, dash), withoutBuild.slice(dash + 1)];
}

/**
 * @param {string} part
 * @returns {number}
 */
function toNumber(part) {
  const parsed = Number.parseInt(part, 10);
  return Number.isNaN(parsed) ? 0 : parsed;
}

/**
 * Small semver-like comparator (enough for sorting display output).
 * Unknown/non-semver strings do not throw; they just sort consistently.
 * @param {string | null | undefined} a
 * @param {string | null | undefined} b
 * @returns {-1 | 0 | 1}
 */
export function compareVersions(a, b) {
  if (a === b) return 0;
  if (a === null || a === undefined) return -1;
  if (b === null || b === undefined) return 1;

  const [coreA, preA] = splitVersion(a);
  const [coreB, preB] = splitVersion(b);
  const partsA = coreA.split('.').map(toNumber);
  const partsB = coreB.split('.').map(toNumber);
  const length = Math.max(partsA.length, partsB.length);

  for (let i = 0; i < length; i += 1) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  if (preA === preB) return 0;
  if (preA === null) return 1; // a release is newer than its prerelease
  if (preB === null) return -1;
  return preA < preB ? -1 : 1;
}
