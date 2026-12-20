/** Tool version. Kept in sync with package.json (a test enforces it). */
export const VERSION = '1.0.0';

/** Lockfile name used when --file is not given. */
export const DEFAULT_LOCKFILE = 'package-lock.json';

/** Install-path id of the root project inside the graph ("" in lockfile v2/v3). */
export const ROOT_ID = '';

/** Display name for a root project without a name. */
export const DEFAULT_ROOT_NAME = '(root)';

/** Path segment that Node's resolver walks through. */
export const NODE_MODULES_SEGMENT = 'node_modules/';

/** Lockfile versions the parser understands. */
export const SUPPORTED_LOCKFILE_VERSIONS = Object.freeze([1, 2, 3]);

/** Placeholder for packages without a license field. */
export const UNKNOWN_LICENSE = 'UNKNOWN';

/** Placeholder for packages without a version field. */
export const UNKNOWN_VERSION = 'unknown';

/** Default number of dependency paths printed per target by `why`. */
export const DEFAULT_MAX_PATHS = 20;

/** Maximum number of DFS expansions before path enumeration gives up. */
export const DFS_STEP_BUDGET = 200_000;

/** Saturation value for path counting (prevents unbounded growth). */
export const PATH_COUNT_CAP = 1_000_000_000;

/** Default length of the "most depended-on" list in `stats`. */
export const DEFAULT_TOP_N = 10;

/** Kinds of dependency edges. */
export const EDGE_KIND = Object.freeze({
  PROD: 'prod',
  OPTIONAL: 'optional',
  DEV: 'dev',
  PEER: 'peer',
});

/** Install category of a package. */
export const CATEGORY = Object.freeze({
  PROD: 'prod',
  DEV: 'dev',
  OPTIONAL: 'optional',
});

/**
 * package.json-style dependency blocks and the edge kind each produces.
 * Order matters: when the same name appears in several blocks, the first wins.
 */
export const DEPENDENCY_FIELDS = Object.freeze([
  ['dependencies', EDGE_KIND.PROD],
  ['optionalDependencies', EDGE_KIND.OPTIONAL],
  ['devDependencies', EDGE_KIND.DEV],
  ['peerDependencies', EDGE_KIND.PEER],
]);

/** Process exit code contract (documented in README). */
export const EXIT_CODES = Object.freeze({
  OK: 0,
  POLICY_VIOLATION: 1,
  USAGE: 2,
  FILE: 3,
  INVALID_LOCKFILE: 4,
  UNSUPPORTED_VERSION: 5,
  NOT_FOUND: 6,
  INTERNAL: 70,
});

/** ANSI SGR codes: [open, close]. */
export const ANSI = Object.freeze({
  BOLD: [1, 22],
  DIM: [2, 22],
  RED: [31, 39],
  GREEN: [32, 39],
  YELLOW: [33, 39],
  CYAN: [36, 39],
});
