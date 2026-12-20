import { EXIT_CODES } from './constants.js';

/** Base class for all expected (user-facing) errors. Carries the exit code. */
export class LockwhyError extends Error {
  /**
   * @param {string} message
   * @param {number} exitCode
   */
  constructor(message, exitCode) {
    super(message);
    this.name = new.target.name;
    this.exitCode = exitCode;
  }
}

/** Bad command line usage. */
export class UsageError extends LockwhyError {
  /** @param {string} message */
  constructor(message) {
    super(message, EXIT_CODES.USAGE);
  }
}

/** The lockfile could not be read from disk. */
export class FileReadError extends LockwhyError {
  /** @param {string} message */
  constructor(message) {
    super(message, EXIT_CODES.FILE);
  }
}

/** The lockfile is not valid JSON or has an unexpected shape. */
export class InvalidLockfileError extends LockwhyError {
  /** @param {string} message */
  constructor(message) {
    super(message, EXIT_CODES.INVALID_LOCKFILE);
  }
}

/** The lockfileVersion is not 1, 2 or 3. */
export class UnsupportedVersionError extends LockwhyError {
  /** @param {string} message */
  constructor(message) {
    super(message, EXIT_CODES.UNSUPPORTED_VERSION);
  }
}

/** The requested package is not in the lockfile. */
export class PackageNotFoundError extends LockwhyError {
  /** @param {string} message */
  constructor(message) {
    super(message, EXIT_CODES.NOT_FOUND);
  }
}
