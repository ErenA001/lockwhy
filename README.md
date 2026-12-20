# LockWhy

A zero-dependency Node.js CLI that parses `package-lock.json` (lockfileVersion 1, 2 and 3) into a dependency graph and answers the questions `npm ls` makes awkward:

- **Why** is this package installed? (every path from your project, shortest first)
- Which packages exist in **multiple versions**, and who pulls each one in?
- What does the tree look like? (depth, direct/transitive ratio, cycles)
- Which **licenses** are in use, and does any violate my policy?

Requires Node.js 20+. No runtime dependencies, no network access, no API keys.

## Features

| Command | What it does |
| --- | --- |
| `lockwhy why <pkg>[@version]` | All dependency paths to a package, merged into a tree. The shortest path is highlighted; the total path count is memoized and capped, so exponential graphs stay fast. |
| `lockwhy dupes` | Packages installed in more than one version, with the dependents of each version and the potential number of installs saved. |
| `lockwhy stats` | Package count, direct vs. transitive, max depth, prod/dev/optional split, cycles and the most depended-on packages. |
| `lockwhy licenses [--deny ids]` | License summary table. Exits with code 1 if a denied license is found (SPDX `OR`/`AND` aware). |

Other highlights: v1/v2/v3 normalization, Node-style nested `node_modules` resolution, Tarjan SCC cycle detection (iterative), `--json` output, colored output, distinct exit codes.

## Architecture

```mermaid
flowchart LR
  CLI["cli.js<br/>parseArgs, exit codes"] --> P["parser.js<br/>v1/v2/v3 → RawPackage[]"]
  P --> G["graph.js<br/>resolve edges (resolve.js)"]
  G --> A1["analyzers/why.js"]
  G --> A2["analyzers/dupes.js"]
  G --> A3["analyzers/stats.js"]
  G --> A4["analyzers/licenses.js"]
  A1 --> PA["analyzers/paths.js<br/>DFS + memoized counting"]
  PA --> CY["analyzers/cycles.js<br/>Tarjan SCC"]
  A3 --> CY
  A1 --> R["render.js<br/>pure string builders"]
  A2 --> R
  A3 --> R
  A4 --> R
  R --> CLI
```

The core (parser, graph, analyzers, renderers) is pure: it takes data and returns data or strings. Only `cli.js` touches I/O, and it receives an injectable `io` object, so tests run the whole CLI in-process.

## Installation

```bash
git clone <your-fork-url> lockwhy
cd lockwhy
npm link        # optional: makes the `lockwhy` command available globally
```

Or run it directly: `node bin/lockwhy.js --help`.

## Usage

```bash
# Why is lodash installed?
lockwhy why lodash
lockwhy why lodash@4.17.21 --max-paths 5

# Duplicate versions
lockwhy dupes

# Graph statistics, JSON for scripts
lockwhy stats --json --top 5

# License summary; fail CI when a copyleft license shows up
lockwhy licenses --deny GPL-3.0,AGPL-3.0

# Use another lockfile
lockwhy stats --file path/to/package-lock.json
```

Example (`why`, using `fixtures/v3-basic.json`):

```
shared@1.0.0 (prod)
  3 path(s)
  Shortest (2 hop(s)): demo-app › a@1.0.0 › shared@1.0.0

  demo-app (root)
  ├─ a@1.0.0
  │  ├─ shared@1.0.0  ◀ target
  │  └─ c@1.0.0
  │     └─ shared@1.0.0  ◀ target
  └─ dev-tool@1.0.0 [dev]
     └─ shared@1.0.0  ◀ target
```

### Options

| Option | Meaning |
| --- | --- |
| `-f, --file <path>` | Lockfile to read (default `package-lock.json`) |
| `--json` | Machine-readable output |
| `--no-color` | Disable ANSI colors (also off when not a TTY or `NO_COLOR` is set) |
| `--max-paths <n>` | Paths printed per target by `why` (default 20) |
| `--top <n>` | Length of the "most depended-on" list (default 10) |
| `--deny <ids>` | Denied licenses (comma separated or repeated) |

### Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Success |
| 1 | `licenses --deny` found a denied license |
| 2 | Usage error |
| 3 | Lockfile could not be read |
| 4 | Invalid JSON / unexpected lockfile shape |
| 5 | Unsupported `lockfileVersion` |
| 6 | Package not found in the lockfile |
| 70 | Internal error (a bug) |

## Design notes and limitations

- **v1 lockfiles** do not record the root project's own dependencies. LockWhy treats top-level packages that nobody else requires as direct dependencies (a heuristic).
- **Path counting** is exact on acyclic graphs. Inside a cycle it counts the ways of *entering* the cycle (counting is done on the SCC condensation), which keeps it finite.
- **Path listing** is a DFS over simple paths with pruning and a step budget; `--max-paths` bounds output.
- **Deep graphs:** Tarjan, path counting and path listing all use explicit stacks instead of recursion, so a very long dependency chain (tested with 20,000 packages) cannot overflow the call stack. The tree renderer (`render.js`) is still recursive, but it only receives the bounded set of printed paths.
- **License expressions** are evaluated in a simplified way (parentheses ignored).
- Peer dependencies are included as edges; missing optional/peer dependencies are ignored silently.

## Tests

```bash
npm test        # runs: node --test
```

Tests use only `node:test` and small synthetic lockfiles under `fixtures/`.

## Stretch ideas

`lockwhy diff old.json new.json`, yarn.lock / pnpm-lock.yaml parsers, Graphviz/Mermaid output, a vulnerability-list matcher. A passive CI example lives in `docs/ci.yml.example`.

## License

MIT
