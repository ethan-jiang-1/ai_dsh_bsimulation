# Design

## Context

`test:coverage` runs the keyless suite with `--experimental-test-coverage`, scoped
to `packages/bizsim-pack/**`. Its three globals (90/85/90) are the only guard:
the lcov reporter was not enabled, and no file-level baseline existed.

At the start of this change: lines 96.61, branches 85.31, functions 97.50. The
branch number sat 0.31pp above 85; five files were under 75% branches, and a new
file could be added at 0% without moving the global number enough to fail.

Node 22.23 supports `--test-reporter=lcov`; a sample run writes product records
with `LF/LH`, `BRF/BRH`, `FNF/FNH`, which is everything this gate needs.

## Goals / Non-Goals

**Goals:**

- a per-file baseline with a 1pp tolerance for existing files;
- a new-file floor for lines/functions 90 and branches 85;
- a product file with no lcov record is 0% and fails;
- a stale baseline entry fails;
- branch floor 85.5, proven by three coverage runs;
- a red fixture for every failure mode.

**Non-Goals:**

- c8/nyc or a new dependency;
- per-function coverage / CRAP (the complexity gate is a proxy until then);
- excluding a file to make the floor green;
- any product behavior change.

## Decisions

### D1 — lcov + a separate post step

`test:coverage` gains a third reporter pair:
`--test-reporter=lcov --test-reporter-destination=runtime/reports/test/lcov.info`.
`posttest:coverage` runs `pnpm coverage:gate`, so a normal coverage run always
checks the baseline. The gate is its own script, not a verify gate: it needs a
test run's artifact and `pnpm verify` must stay test-free.

### D2 — baseline with tolerance, but advisory for existing files

`checks/quality/coverage-baseline.json` stores the measured line/branch/function
percentage per product file. A baseline update is `--update`, an explicit diff a
reviewer can see; it is not automatic.

Per-file coverage in this suite is **not deterministic**: identical runs moved
`gates/trace.mjs` by 12pp, `gates/structure.mjs` by 6pp, and `setup.mjs` by 2pp.
A hard 1pp per-file comparison would fail on a green suite. So an existing file
below its baseline is a warning, while the three hard checks are: a new file
below the floor, a product file with no lcov record (0%), and the lcov total
branch floor.

### D3 — no record means zero

The checker walks `productFiles(root)` as well as the lcov records. A product
file that no test imports is treated as 0% and fails the new-file floor. This is
the case a global average hides; without it the gate would only see files that
happened to be imported.

### D4 — the precise branch floor lives in the gate

Node's `--test-coverage-branches=85.5` behaves as 85 (the value is truncated);
only an integer threshold is reliable. The hard 85.5 ratchet therefore lives in
`checks/quality/coverage-baseline.json` as `branchFloor`, computed from the lcov
total, and the package.json threshold stays the coarse integer 85. The tests
assert both: 85 in the command, 85.5 in the baseline.

## Alternatives

- **Global floor only.** Rejected: the exact gap being fixed; a new 0% file can
  hide.
- **Absolute per-file floors without a baseline.** Rejected: existing files sit
  at 33–75% branches; an 85 floor would fail the repository and invite excludes.
- **New-file-only floor.** Rejected as the primary rule: existing files could
  still regress; kept as the fallback if cross-Node noise exceeds 1pp.
- **c8/nyc.** Rejected: Node's lcov is sufficient and already installed.
- **Per-function CRAP now.** Rejected: lcov has `FN/FNDA`, but the complexity
  gate is a separate ratchet; coupling them makes both harder to reason about.

## Risks / Trade-offs

- **Per-file coverage is noisy.** Observed swings of 1–12pp on the same commit.
  The baseline is therefore advisory; the hard gates are the new-file floor, the
  missing-record rule, and the lcov total branch floor. A follow-up should find
  the environment-dependent tests before the baseline can become hard.
- **A total floor is still an average.** A file can regress while the total stays
  green; the advisory list names it, and the global threshold remains 85. Do not
  read the total floor as per-file proof.
- **Coverage is not behavior.** The gate proves a line ran, not that an assertion
  is meaningful; `state` tests and mutation (W6) cover that other axis.
- **A heavy the coverage command.** It runs the full suite; the per-file gate
  itself is milliseconds.

## Migration Plan

Run the coverage command once to create `lcov.info`, then
`node checks/verify/coverage.mjs --update` to write the baseline. No product or
schema migration; the baseline is a new, reviewed file.
