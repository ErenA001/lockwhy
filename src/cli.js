import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { explainWhy } from './analyzers/why.js';
import { findDuplicates } from './analyzers/dupes.js';
import { computeStats } from './analyzers/stats.js';
import { parseDenyList, summarizeLicenses } from './analyzers/licenses.js';
import {
  DEFAULT_LOCKFILE,
  DEFAULT_MAX_PATHS,
  DEFAULT_TOP_N,
  EXIT_CODES,
  VERSION,
} from './constants.js';
import { FileReadError, LockwhyError, UsageError } from './errors.js';
import { buildGraph } from './graph.js';
import { parseLockfile } from './parser.js';
import { createStyle, renderDupes, renderLicenses, renderStats, renderWhy } from './render.js';

const COMMANDS = Object.freeze(['why', 'dupes', 'stats', 'licenses']);

const OPTIONS = Object.freeze({
  file: { type: 'string', short: 'f', default: DEFAULT_LOCKFILE },
  json: { type: 'boolean' },
  'no-color': { type: 'boolean' },
  'max-paths': { type: 'string' },
  top: { type: 'string' },
  deny: { type: 'string', multiple: true },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
});

export const HELP_TEXT = `lockwhy ${VERSION} - explain your package-lock.json

Usage:
  lockwhy why <package>[@version]   Show every dependency path to a package
  lockwhy dupes                     List packages installed in several versions
  lockwhy stats                     Graph statistics (depth, ratios, categories)
  lockwhy licenses                  License summary (use --deny to enforce)

Options:
  -f, --file <path>     Lockfile to read (default: ${DEFAULT_LOCKFILE})
      --json            Machine-readable output
      --no-color        Disable ANSI colors
      --max-paths <n>   Paths printed per target by "why" (default: ${DEFAULT_MAX_PATHS})
      --top <n>         Length of the "most depended-on" list (default: ${DEFAULT_TOP_N})
      --deny <ids>      Denied licenses, comma separated or repeated
  -h, --help            Show this help
  -v, --version         Show version

Exit codes:
  0 ok | 1 denied license found | 2 usage error | 3 file unreadable
  4 invalid lockfile | 5 unsupported lockfileVersion | 6 package not found
`;

/**
 * @typedef {{
 *   stdout: { write(text: string): unknown },
 *   stderr: { write(text: string): unknown },
 *   readFile: (path: string) => string,
 *   color: boolean
 * }} Io
 */

/**
 * Real process I/O. Tests pass a fake `Io` instead.
 * @returns {Io}
 */
export function defaultIo() {
  return {
    stdout: process.stdout,
    stderr: process.stderr,
    readFile: (path) => readFileSync(path, 'utf8'),
    color: Boolean(process.stdout.isTTY) && !('NO_COLOR' in process.env),
  };
}

/**
 * @param {string[]} argv
 * @returns {{ values: Record<string, any>, positionals: string[] }}
 */
function parseCliArgs(argv) {
  try {
    return parseArgs({ args: argv, options: OPTIONS, allowPositionals: true });
  } catch (error) {
    if (typeof error?.code === 'string' && error.code.startsWith('ERR_PARSE_ARGS')) {
      throw new UsageError(error.message);
    }
    throw error;
  }
}

/**
 * @param {string | undefined} raw
 * @param {string} flag
 * @param {number} fallback
 * @returns {number}
 */
function parsePositiveInt(raw, flag, fallback) {
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new UsageError(`${flag} expects a positive integer, got "${raw}"`);
  }
  return value;
}

/**
 * @param {string} file
 * @param {Io} io
 * @returns {import('./graph.js').Graph}
 */
function loadGraph(file, io) {
  let text;
  try {
    text = io.readFile(file);
  } catch (error) {
    const reason = error?.code === 'ENOENT' ? 'file not found' : (error?.message ?? String(error));
    throw new FileReadError(`Cannot read "${file}": ${reason}`);
  }
  return buildGraph(parseLockfile(text));
}

/**
 * @param {Io} io
 * @param {boolean} asJson
 * @param {object} result
 * @param {(result: object) => string} render
 */
function emit(io, asJson, result, render) {
  io.stdout.write(asJson ? `${JSON.stringify(result, null, 2)}\n` : `${render(result)}\n`);
}

/**
 * @param {string[]} argv
 * @param {Io} io
 * @returns {number} exit code
 */
function execute(argv, io) {
  const { values, positionals } = parseCliArgs(argv);

  if (values.version) {
    io.stdout.write(`${VERSION}\n`);
    return EXIT_CODES.OK;
  }
  if (values.help) {
    io.stdout.write(HELP_TEXT);
    return EXIT_CODES.OK;
  }

  const [command, ...args] = positionals;
  if (command === undefined) {
    throw new UsageError('Missing command. Run "lockwhy --help" for usage.');
  }
  if (!COMMANDS.includes(command)) {
    throw new UsageError(`Unknown command "${command}". Run "lockwhy --help" for usage.`);
  }
  if (command === 'why' && args.length !== 1) {
    throw new UsageError('"why" expects exactly one package, e.g. lockwhy why lodash@4.17.21');
  }
  if (command !== 'why' && args.length > 0) {
    throw new UsageError(`"${command}" does not take positional arguments`);
  }

  const maxPaths = parsePositiveInt(values['max-paths'], '--max-paths', DEFAULT_MAX_PATHS);
  const top = parsePositiveInt(values.top, '--top', DEFAULT_TOP_N);
  const deny = parseDenyList(values.deny ?? []);
  const style = createStyle(io.color && values['no-color'] !== true);
  const asJson = values.json === true;
  const graph = loadGraph(values.file, io);

  switch (command) {
    case 'why':
      emit(io, asJson, explainWhy(graph, args[0], { maxPaths }), (r) => renderWhy(r, style));
      return EXIT_CODES.OK;
    case 'dupes':
      emit(io, asJson, findDuplicates(graph), (r) => renderDupes(r, style));
      return EXIT_CODES.OK;
    case 'stats':
      emit(io, asJson, computeStats(graph, { top }), (r) => renderStats(r, style));
      return EXIT_CODES.OK;
    default: {
      const result = summarizeLicenses(graph, { deny });
      emit(io, asJson, result, (r) => renderLicenses(r, style));
      return result.passed ? EXIT_CODES.OK : EXIT_CODES.POLICY_VIOLATION;
    }
  }
}

/**
 * Runs the CLI. Expected failures become a message on stderr plus an exit code;
 * unexpected exceptions (bugs) propagate to the caller.
 * @param {string[]} argv arguments without "node" and the script path
 * @param {Io} [io]
 * @returns {number} exit code
 */
export function run(argv, io = defaultIo()) {
  try {
    return execute(argv, io);
  } catch (error) {
    if (error instanceof LockwhyError) {
      io.stderr.write(`lockwhy: ${error.message}\n`);
      return error.exitCode;
    }
    throw error;
  }
}
