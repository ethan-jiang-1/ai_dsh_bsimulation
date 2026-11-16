# Proposal: mutant-runner-config

## Why

The mutant preflight added for BUG-082 still treats the mutant configuration as
"a regular file": `tests/README.md` passes, `node --test` fails to load it, and
the runner reports `KILLED` for a file that is not a suite
([`BUG-088`](../../../_backlog/bugs/BUG-088-mutant-suite-regular-file.md)). The
`--only` selector has the same shape: `--only M99` matches nothing, selects
zero mutants, and exits 0 with `0/0 killed`
([`BUG-092`](../../../_backlog/bugs/BUG-092-mutant-unknown-only-green.md)).

Both are one runner-selection contract: before a mutation, the runner must prove
the selected mutant still names a suite in a lane, and `--only` must select
exactly one known id. An empty selection or a non-suite file is a configuration
error, not a green baseline.

## 可观察断言

- 入口: `node checks/mutants/run.mjs --only M1` with M1 pointed at `tests/README.md`; `node checks/mutants/run.mjs --only M99`; `--only` with no value.
- 看到: each exits non-zero with the mutant id/path or the unknown id, applies no mutation, and writes no `KILLED` row; `--only M1` and the no-`--only` run keep their current result shape.
- 反例: remove the suite-file predicate, or make the selection check return no errors; the two new tests go red.

## What Changes

- `suiteConfigErrors` requires a regular file **and** a suite path
  (`isSuiteFile` + `assignLane`), returning `not a suite file` for a README,
  JSON, or source module.
- A new `onlySelectionErrors` validates `--only`: a missing value or an id that
  matches no canonical mutant is a configuration error; the runner exits 2
  before the dirty-tree mutation loop and writes no report.
- `tests/checks/mutants.test.mjs` covers the non-suite file, the unknown id, the
  missing value, and the valid selection; `docs/testing.md` states both rules.
- 明确不做：changing the mutant list, the suite lane grammar, the kill mapping, or
  the report schema.

## Capabilities

### New Capabilities

- none: a dev-runner guard; no product capability changes.

### Modified Capabilities

- none: the mutant baseline's meaning is unchanged; invalid selections become
  configuration errors.

## Impact

- Owner files: `checks/mutants/run.mjs`, `tests/checks/mutants.test.mjs`, `docs/testing.md`.
- Compatibility: a real suite still reports SURVIVED/KILLED; a missing path
  (BUG-082) still exits 2; `--list` and the dirty-tree refusal are unchanged.
- Acceptance: the two new tests are red first; `pnpm test:checks`,
  `pnpm test:mutants`, and `prove-red` for BUG-088/092.

## Decomposition

- source_issue: `BUG-088-mutant-suite-regular-file`
- change_count: 1
- this_change: none
- carried_issues: `BUG-092-mutant-unknown-only-green`
- why_this_many: one runner-selection contract: prove the suite and the selected id before mutating.
- not_split_because: both checks guard the same pre-mutation selection.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `suiteConfigErrors` / `onlySelectionErrors` in `checks/mutants/run.mjs`
- seam: gate
- bounded question: Does the runner know it selected a real suite and exactly one known mutant before it mutates anything?
- adjacent contracts: the lane grammar (`isSuiteFile`/`assignLane`), the missing-path preflight, `--list`.
- evidence seam: `tests/checks/mutants.test.mjs` unit cases plus a clean-worktree `--only` sighting.
- not in scope: changing the mutant list, lane suffixes, kill mapping, or report shape.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/mutants/run.mjs` preflight
- discovery entry: `pnpm test:mutants` / `node checks/mutants/run.mjs --only <id>`
- earliest capture layer: the runner argv/suite preflight before `apply`
