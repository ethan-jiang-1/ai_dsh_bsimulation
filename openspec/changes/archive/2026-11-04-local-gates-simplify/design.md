# Design

## Context

The previous change (`2026-11-04-fast-local-gates`) added:

- a staged-path classifier in `pre-commit` (docs → fast, code → full);
- `verify.mjs` `tree` (`git write-tree`) plus a 30-minute `freshGate()` in the
  install test;
- a `local-gates` test that greps the hook text;
- an install test with cached and real paths.

The saving was real (65s → 7s for docs), but the mechanism is larger than the
decision: the full proof boundary is pre-push + CI; the commit gate can be one
command. The classifier and cache add a second definition of "gate" and a state
key that can go stale.

The same review found two more duplicate proofs: CI runs `pnpm test` and then
`test:coverage` (coverage runs the same suite), and the real-tree assertions in
`static-shapes`/`complexity` re-run gates that `pnpm verify` already runs.

## Goals / Non-Goals

**Goals:**

- one commit command, no staged-path policy;
- no report tree/cache; the install test is a plain gate call;
- one full test execution per CI OS (coverage);
- fixture/negative tests stay; real-tree duplicates go;
- docs name the two real tiers (commit fast, push/CI full) and one install owner.

**Non-Goals:**

- deleting the install test or changing spec-trace to a gate proof (one
  duplicate remains at push/CI; a follow-up can remove it);
- selecting test files by path;
- caching gate results;
- changing CI beyond dropping the duplicate `pnpm test`.

## Decisions

### D1 — one fast command

`pre-commit` = vendor guard + `pnpm verify:fast`. No `git diff --cached`
classification. A docs change and a code change get the same 7s structure gate;
the full pair runs at push/CI. This is the smallest edit that removes the 65s
per-commit cost.

### D2 — no reuse state

Remove `stagedTree`, `report.tree`, and `freshGate`. The install test calls
`checkPackInstall(ROOT)` directly. The cost is one extra install in a full local
`verify` + `test` pair (push/CI); that is a single boundary cost, not a
per-commit cost.

### D3 — CI runs the suite once

`.github/workflows/release-canary.yml` drops `pnpm test`; `pnpm test:coverage`
runs the same globs, writes the JUnit report, and enforces the coverage floors.
The local `test` script and pre-push still run the plain suite.

### D4 — remove duplicate real-tree assertions

`static-shapes`/`complexity` keep their fixture tests (red on bad input). The
"real product passes" assertions duplicate `pnpm verify`; remove them. `terms`'
real-tree assertions are tiny and stay unless they become a pattern.

## Alternatives

- **Keep the classifier.** Rejected: a second gate policy for a code commit that
  already runs tests at push; the cost is 65s only if code commits run the suite,
  which the new boundary does not require.
- **Delete the install test and use a spec-trace gate proof.** Rejected for this
  change: it needs a proof-format change and a guard update; the duplicate is one
  install per push/CI. A later card can do it.
- **Keep the report cache.** Rejected: it is extra state (`tree` + time window)
  with a worktree/staleness hazard; the saving is already achieved by the fast
  command.
- **Remove the real-tree tests and the fixtures.** Rejected: fixtures are the
  negative proof; only the duplicate real-tree assertion goes.

## Risks / Trade-offs

- **Code commits do not run tests.** Pre-push and CI do. This is the intentional
  boundary; a broken intermediate commit is possible locally, but the remote
  cannot receive it.
- **One install duplicate at push/CI.** ~15s once per push/OS; a follow-up can
  remove it with a spec-trace gate proof.
- **Hook bypass.** `--no-verify` skips the fast gate; pre-push/CI still run.
- **CI test removal** relies on `test:coverage` running the same globs; the
  package scripts are the source, and the diff only removes a duplicate.

## Migration Plan

No data/schema change. `core.hooksPath=dev/hooks` already picks up the simplified
pre-commit. A stale hook copy must be refreshed from the checkout.
