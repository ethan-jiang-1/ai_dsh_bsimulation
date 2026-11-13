# Design

## Context

`pnpm test` runs one `node --test` over five handwritten globs. Node's test
runner has no exclusion flag, so `*.test.mjs` also matches `*.proc.test.mjs`; the
only way to split the pool is to own discovery. 53 suites call `bsim(`, a spawn
helper, or `child_process` directly today; 7 of them sit under `tests/checks/`,
which is not a cost class but a subject (the gates testing themselves). The JUnit
reporter already attributes each case to its file and already emits
`<skipped/>`; nothing had to be invented to make a skip visible.

## Goals / Non-Goals

**Goals.** One declaration per suite (suffix); one entry that discovers, assigns,
refuses misdeclarations, runs, times, and fails a skipped case; a policy page
whose change-class table is the one place to choose evidence; the same suite,
same reporters, same exit codes.

**Non-Goals.** No product code; no test-content rewrite; no vitest; no coverage
threshold change; no pre-commit hook change; filling the `entry` lane (owner:
`client-module-graph`).

## Decisions

**D1. Longest-suffix assignment, with `tests/checks/` path-owned.** A unit file
ending `.test.mjs` would otherwise swallow a proc file, so the grammar sorts by
suffix length and takes the longest. The checks lane is declared by path because
those suites test the gates themselves, not the product's cost profile; renaming
them to `*.proc` would say the wrong thing. `assignLane` returns one lane or an
orphan; ambiguous configurations are impossible by construction (a suffix tie is
a table bug, and the runner reports it).

**D2. One runner, not eight configs.** This repo has one language and one test
binary; a data table plus a single `run.mjs` is the whole mechanism. The runner
reads `lanes.mjs` (the only home of the grammar), spawns `node --test` with the
existing preload and reporters, and writes `junit.xml` for `--all` or
`junit-<lane>.xml` for a lane. `--all` stays one process so the wall time and the
coverage corpus do not change.

**D3. Misdeclaration = child_process or a known spawn door, comments stripped.**
A unit suite must not import `node:child_process` (static or dynamic) or call
`bsim(`, `initViaCli(`, `advanceViaCli(`, `seedReviewed(`. The predicate is a
proxy, not a proof: a future helper could spawn without those names, so the
grammar's own test holds the pure cases and a new door is a one-line table edit.
Stripping comments keeps a quoted pattern from failing a file.

**D4. Skip-is-red reads the JUnit the run already writes.** The reporter emits
`<skipped/>`; the runner maps the classname to its lane and fails a required
lane. No new reporter, no stdout parsing. An empty lane is separate: it prints
`SKIP lane … (owner: …)` and is never mistaken for a pass; `test:entry` alone
requires `--allow-empty` so a future owner cannot forget the lane exists.

**D5. Coverage flags move into the runner.** `package.json` keeps the entry
(`--all --coverage`); the include scope, the three thresholds, and the lcov
destination live beside the spawn that uses them. `coverage-scope.test.mjs`
follows the flags to their new home and keeps the old guards (product scope, no
test corpus, 85.5 ratchet in the baseline, post-step).

**D6. The policy page is `docs/testing.md`, and it owns the choice.** `tests/README`
keeps the mechanics (hermetic home, JUnit attribution, coverage scope); the
page keeps the lanes, the change-class table, and the four rules. The old
U/I/C/D/E cost-class table leaves `tests/README` because two taxonomies for one
decision is how the choice drifted in the first place.

**D7. Rename mechanics.** `git mv` only, one suffix change per file, no content
edits; then update every live reference (docs, spec-trace, READMEs) in the same
change. Archive trees and `_backlog/_archive` are not rewritten.

## Alternatives

- **Vitest with suffix-selected configs (DSH's shape).** Rejected: the migration
  buys no new failure class here; one language and one runner already suffice.
- **Directory-based lanes (`lib/` = unit, `cli/` = proc).** Rejected: 24/60 `lib/`
  suites spawn and `commands.test.mjs` calls handlers in-process; the directory
  names the subject.
- **A shell wrapper around `node --test` with `find`.** Rejected: exclusion,
  skip parsing, lane JUnit, and the red-capable grammar would all live in shell.
- **Keep the five globs and add a sixth.** Rejected: no exclusion, and a new suite
  still depends on a handwritten pattern.
- **Raise the coverage floor instead.** Rejected: the issue is selection and
  visible cost, not the ratio.

## Risks / Trade-offs

- **The predicate can miss a new spawn door.** Mitigated by making the doors a
  table and by the pure grammar test; a missed door shows up as a slow unit run,
  not a silent pass.
- **A 53-file rename is a large diff.** Every entry is a `git mv` with no content
  change; docs move in the same change so no live reference dangles.
- **`test:bilingual` path drift.** Its explicit list must follow the renames; the
  suite is small enough to fail loudly (it did, before the list was updated).
- **An empty `entry` lane.** Declared and printed, with an owner; `test:entry`
  alone refuses instead of passing.
- **Two ways to run tests (`test` vs a lane).** The lane selection is additive;
  `test` keeps the whole corpus and the same report.

## Migration Plan

1. Grammar and runner land with the pure tests.
2. 53 `git mv` renames; live references updated in the same commit.
3. `package.json` delegates; `test:bilingual` follows the renames.
4. Policy page linked from the entry chain; `tests/README` loses the duplicate
   cost taxonomy.
5. Rollback is the inverse rename plus restoring the old scripts; no data or
   product state is involved.
