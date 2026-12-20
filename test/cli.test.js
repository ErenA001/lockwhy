import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run, HELP_TEXT } from '../src/cli.js';
import { EXIT_CODES, VERSION } from '../src/constants.js';
import { fixturePath, makeIo } from '../testkit/helpers.js';

const v3 = fixturePath('v3-basic.json');

test('why --json prints machine-readable output', () => {
  const { io, stdout } = makeIo();
  const code = run(['why', 'shared@1.0.0', '--file', v3, '--json'], io);
  assert.equal(code, EXIT_CODES.OK);
  assert.equal(JSON.parse(stdout()).targets[0].totalPaths, 3);
});

test('why respects --max-paths', () => {
  const { io, stdout } = makeIo();
  run(['why', 'shared@1.0.0', '-f', v3, '--json', '--max-paths', '1'], io);
  const [target] = JSON.parse(stdout()).targets;
  assert.equal(target.paths.length, 1);
  assert.equal(target.truncated, true);
});

test('dupes, stats and licenses work end to end', () => {
  const dupes = makeIo();
  assert.equal(run(['dupes', '-f', v3], dupes.io), 0);
  assert.match(dupes.stdout(), /shared/);

  const stats = makeIo();
  assert.equal(run(['stats', '-f', v3, '--json'], stats.io), 0);
  assert.equal(JSON.parse(stats.stdout()).totalPackages, 8);

  const licenses = makeIo();
  assert.equal(run(['licenses', '-f', v3], licenses.io), 0);
  assert.match(licenses.stdout(), /MIT/);
});

test('licenses --deny exits non-zero for violations', () => {
  const { io, stdout } = makeIo();
  const code = run(['licenses', '-f', v3, '--deny', 'GPL-3.0'], io);
  assert.equal(code, EXIT_CODES.POLICY_VIOLATION);
  assert.match(stdout(), /dev-tool/);

  const ok = makeIo();
  assert.equal(run(['licenses', '-f', v3, '--deny', 'AGPL-3.0'], ok.io), EXIT_CODES.OK);
});

test('a missing file gives exit code 3', () => {
  const { io, stderr } = makeIo();
  assert.equal(run(['stats', '--file', '/definitely/not/here.json'], io), EXIT_CODES.FILE);
  assert.match(stderr(), /file not found/);
});

test('invalid JSON gives exit code 4 and unsupported versions exit code 5', () => {
  const { io, stderr } = makeIo({
    files: { 'bad.json': '{oops', 'v9.json': '{"lockfileVersion":9,"packages":{}}' },
  });
  assert.equal(run(['stats', '--file', 'bad.json'], io), EXIT_CODES.INVALID_LOCKFILE);
  assert.match(stderr(), /not valid JSON/);
  assert.equal(run(['stats', '--file', 'v9.json'], io), EXIT_CODES.UNSUPPORTED_VERSION);
});

test('an unknown package gives exit code 6', () => {
  const { io, stderr } = makeIo();
  assert.equal(run(['why', 'nope', '-f', v3], io), EXIT_CODES.NOT_FOUND);
  assert.match(stderr(), /not in the lockfile/);
});

test('usage errors give exit code 2', () => {
  const cases = [
    [],
    ['bogus'],
    ['stats', '--bogus'],
    ['why'],
    ['dupes', 'extra'],
    ['stats', '--top', 'abc'],
    ['why', 'a', '--max-paths', '0'],
  ];
  for (const args of cases) {
    const { io } = makeIo();
    assert.equal(run(args, io), EXIT_CODES.USAGE, `args: ${JSON.stringify(args)}`);
  }
});

test('--help and --version succeed', () => {
  const help = makeIo();
  assert.equal(run(['--help'], help.io), 0);
  assert.equal(help.stdout(), HELP_TEXT);
  assert.match(help.stdout(), /Usage:/);

  const version = makeIo();
  assert.equal(run(['--version'], version.io), 0);
  assert.equal(version.stdout().trim(), VERSION);
});

test('colors are only used when enabled and not disabled by --no-color', () => {
  const colored = makeIo();
  colored.io.color = true;
  run(['dupes', '-f', v3], colored.io);
  assert.match(colored.stdout(), /\u001b\[/);

  const disabled = makeIo();
  disabled.io.color = true;
  run(['dupes', '-f', v3, '--no-color'], disabled.io);
  assert.doesNotMatch(disabled.stdout(), /\u001b/);
});
