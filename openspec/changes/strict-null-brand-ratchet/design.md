# Design

## Context

`checks/gates/static-shapes.mjs` runs one `tsc --allowJs --checkJs --strict false --noImplicitAny false` pass over `checkedFiles(root)`. Under `--strict false`, `strictNullChecks` is disabled, hiding `null`/`undefined` dereferences, `= null` default parameter mis-typing (`decisions.mjs#latestDecision`), and incomplete switch branches across core boundary modules. Running `tsc --strictNullChecks --noImplicitAny false` directly on the 10 core boundary modules (`paths`, `read`, `write`, `brief-core`, `run-settings`, `case-archive`, `case-export`, `case-ops`, `cockpit/projection`, `cockpit/process`) exposes 56 errors across those modules and their transitive dependencies.

## Goals / Non-Goals

- **Goals**:
  - Export `STRICT_FILES` from `checks/gates/static-shapes.mjs` covering all 10 core boundary modules, and run a mandatory `strictNullChecks: true` (`--noImplicitAny false`) pass over `STRICT_FILES` inside `checkStaticShapes(root)`.
  - Define JSDoc `@typedef` branded path types (`CaseRootPath`, `WorkspaceRootPath`, `ContainedPath`) and discriminated `ReadResult` types so static callers cannot confuse arbitrary strings with contained/rooted paths or access `.value` without checking `.ok`.
  - Add an `assertNever(value, context)` exhaustive-check helper and apply it to discriminated `ReadResult` switches.
  - Fix every `strictNullChecks` error across the 10 `STRICT_FILES` and their imported helpers so the strict pass reports 0 errors.
- **Non-Goals**:
  - Enabling `--noImplicitAny true` or migrating `.mjs` source to `.ts`.
  - Building bidirectional reachability tests or `legacy-homes` fixtures (Change 3/3).

## Decisions

1. **Two-pass `static-shapes` gate**:
   - Keep pass 1 unchanged across `checkedFiles(root)` (`--strict false --noImplicitAny false`).
   - Run pass 2 with `--strict false --strictNullChecks true --noImplicitAny false` over `strictFiles` (defaulting to `STRICT_FILES` when `options.files === undefined`, or caller-supplied `options.strictFiles` for isolated fixture tests; missing entries in `strictFiles` fail closed rather than silently skipping).
   - Extract one shared `runTsc(root, tsc, files, { types, strictNullChecks })` helper inside `static-shapes.mjs` so compiler resolution, execution, and error extraction are not duplicated.
2. **Whole-closure zeroing instead of error filtering**:
   - Rather than suppressing diagnostics from transitive imports when running `tsc` over `STRICT_FILES`, fix all nullable parameter defaults (`@param {string[] | null} [phases=null]` in `decisions.mjs`, etc.) and genuine unguarded null dereferences (`pev.mjs`, `run-settings.mjs`, `trace.mjs`, `cockpit/process.mjs`, `cockpit/projection.mjs`) across the full closure of `STRICT_FILES`.

## Alternatives

- Enabling `--strictNullChecks` across all 110+ product files at once: rejected as too noisy for a single change; keeping the 10-file core cohort (plus its closure) turns core boundaries strictly checked immediately and allows incremental extension later.

## Risks / Trade-offs

- **Synthetic unit tests overriding `files`**: `tests/checks/gates/static-shapes.test.mjs` invokes `checkStaticShapes(tmpRoot, { files: ['clean.mjs'], types: [] })`. Defaulting `strictFiles` to `STRICT_FILES` only when `options.files === undefined` (unless `options.strictFiles` is explicitly provided) preserves isolated fixture tests while guaranteeing the repo-wide `checkStaticShapes(root)` gate always executes both passes.

## Migration Plan

- Write red-before-fix tests in `tests/checks/gates/static-shapes.test.mjs` and `tests/lib/method/read.spec.mjs`, enable `STRICT_FILES` pass 2 in `static-shapes.mjs`, resolve all strictNullChecks diagnostics + add `@typedef` brands and `assertNever`, add wiring mutants, re-cut pack artifacts with `pnpm export-dist`, verify all gates/tests/mutants, blind-review via subagent, then archive.
