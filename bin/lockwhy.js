#!/usr/bin/env node
import { run } from '../src/cli.js';
import { EXIT_CODES } from '../src/constants.js';

try {
  process.exitCode = run(process.argv.slice(2));
} catch (error) {
  // Anything that reaches this point is a bug, not a user error.
  process.stderr.write(`lockwhy: internal error: ${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = EXIT_CODES.INTERNAL;
}
