# Design

## Context

The 43 lib suites are currently flat and the 519-line helper is imported by every
suite. `docs/spec-trace.md` names each lib proof by path, so a move must be atomic:
the files, the proof table, and the glob must change together. No product code or
test assertion changes.

## Goals / Non-Goals

- Goals: group tests by concern; keep every test name; keep `run.mjs` as the
  stable test-facing API; make the layout executable.
- Non-goals: rewrite tests, alter fixtures, change product behavior, split
  `run-protocol`, or raise coverage.

## Decisions

- Seven groups (`state`, `gates`, `evidence`, `case`, `host`, `cockpit`, `core`)
  match the existing `tests/lib/README` concerns; no new taxonomy.
- Move files, do not rename them: a proof lists a file path and a test name; the
  test name is unchanged, so the spec-trace test can verify the new path.
- `run.mjs` stays a barrel: it is the one stable import for 43 suites; internals
  live under `tests/helpers/bundle/`.
- The helper split is by artifact family (`env`, `basis`, `assessment`, `panel`,
  `candidate`, `final`, `frame`, `advance`); `advance` may import the lower
  families, never the reverse.
- A layout test checks the physical tree and a helper map checks the barrel.

## Alternatives

- Keep the flat tree and rely on the README map: rejected because the user's A−
  criterion is physical grouping, and the map is already present.
- Rename files while moving: rejected because proof names would churn twice.
- Split `run.mjs` and update 43 imports: rejected because the barrel preserves
  the public test API at no semantic cost.

## Risks / Trade-offs

- [Proof path churn is large] → script the prefix change and let
  `spec-trace.test.mjs` fail on any missed row.
- [Helper split introduces cycles] → dependency direction is
  `env/basis/assessment/panel/candidate/final/frame → advance`; no lower module
  imports a higher one.
- [Directory move hides a test] → the layout guard counts every suite and the
  test count stays 583.

## Migration Plan

The move is atomic: stage the directory moves, update proof paths and globs, run
the full suite, then remove the old flat layout. No persisted data or case
artifacts are affected.
