# Design

## Context

The previous coverage change added a per-file metric baseline, a 1pp tolerance,
and an advisory for an existing file below its recorded value. The intent was a
ratchet; the observed behavior was non-deterministic:

- final runs: 85.71 / 85.77 / 85.69 total branches;
- per-file moves between identical runs: `gates/trace.mjs` 12pp,
  `gates/structure.mjs` 6pp, `setup.mjs` 2pp;
- the advisory printed 5 times but never failed a run;
- the JSON was 426 lines for 83 files.

A gate that cannot go red is decoration. The executable parts are the new-file
floor, the missing-record check, the stale-path check, and the total branch
floor.

## Goals / Non-Goals

**Goals:**

- baseline is a sorted path list plus `branchFloor` and `newFileFloor`;
- known files may be below the floor (existing debt), new files may not;
- a known file with no lcov record and a stale path fail;
- total branch < 85.5 fails;
- no warnings/tolerance/metrics; `--update` needs no coverage run.

**Non-Goals:**

- a per-file exact ratchet (needs deterministic test isolation);
- changing the Node integer threshold (still 85 as a coarse guard);
- c8/nyc or a new dependency.

## Decisions

### D1 — path list, not metric map

`baseline.files` is an array of product paths. `--update` calls
`productFiles(root)` and writes the list; it does not need lcov. A new file is
"absent from the list", so it must meet the new-file floor. A removed file is a
stale path and fails until the list is updated.

### D2 — known files are debt, not a proof

A known file with a record passes regardless of its per-file percentage. This
is honest: the old metrics could not be enforced without flaky reds. The total
branch floor and the Node global floor remain the aggregate guards.

### D3 — no warnings

`coverageProblems` returns an error array; `checkCoverage` returns
`{ ok, errors, files }`. The CLI has no advisory loop. A run either passes or
names every violation.

## Alternatives

- **Keep the advisory.** Rejected: never blocks; adds 5 lines a run and a 426-line
  file a reader must ignore.
- **Only the total floor.** Rejected: a new 0% file can hide in the average; the
  path list keeps that guard.
- **Fix test isolation first, then per-file hard gate.** Rejected for this
  change: that is a research task; the path-list gate can land now without
  pretending.
- **Use git history to classify new files.** Rejected: a path list is explicit,
  reviewable, and does not depend on a merge base.

## Risks / Trade-offs

- **A known file can regress to 0% and pass** if it still has an lcov record.
  Accepted: the total floor and review catch aggregate drift; per-file exactness
  is deferred.
- **The path list grows.** `--update` is an explicit diff; a stale path fails, so
  the list cannot silently rot.
- **Coverage remains a line/branch proxy.** Not fixed here.

## Migration Plan

Run `node checks/verify/coverage.mjs --update` to rewrite the baseline as a path
list; the existing lcov is not needed. No product/schema change.
