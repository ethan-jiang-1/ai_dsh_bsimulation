# Design

## Context

BUG-082 added `suiteConfigErrors` with `stat.isFile()`, and `main` selects
`MUTANTS.filter(...)` with no check that `--only` matched anything. A regular
non-suite file passes the preflight and a non-matching id yields an empty
selection, so both can produce a green/`KILLED` report without a relevant suite
having noticed anything.

## Goals / Non-Goals

Goals: the pre-mutation selection requires an existing suite in a lane, and
`--only` names exactly one canonical id. Non-goals: changing the mutant list, the
lane grammar, the kill mapping, or the report schema.

## Decisions

1. **Reuse the lane grammar.** After the regular-file check, require
   `isSuiteFile(rel)` and `assignLane(rel).lane`. A `.md`, `.json`, or `.mjs`
   source module is `not a suite file`; a `.spec.mjs`/`.e2e.mjs` in a lane
   passes.
2. **Validate `--only` before the loop.** `onlySelectionErrors(argv)` rejects a
   missing value and an id with no canonical mutant; `main` exits 2 before the
   dirty-tree mutation loop. `--only M1` still selects M1; no `--only` still
   selects all.
3. **Keep `--list` first.** `--list` still lists the canonical mutants without
   selecting or mutating; the dirty-tree refusal remains a separate exit path.
4. **Fail before writing the report.** Both errors return 2 before `apply` and
   before `runtime/reports/mutants.json` is written.

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-088 | M1 suite is `tests/README.md` | `1/1 killed` for a non-suite file | `tests/checks/mutants.test.mjs` :: `a mutant suite must be a suite file, not any regular file` |
| BUG-092 | `--only M99` | `0/0 killed`, exit 0 | `tests/checks/mutants.test.mjs` :: `an unknown mutant --only id is a configuration error` |

## Alternatives

- **Distinguish startup failure from a failing assertion in `runSuite`** (lost
  for this change): it is a broader classification for existing suites; the
  suite grammar rejects the non-suite path before a mutation.
- **Special-case `tests/README.md`** (lost): any regular file has the same
  problem; the lane predicate is the contract.
- **Let an empty `--only` selection be a no-op** (lost): a typo is
  indistinguishable from success; the runner already treats a missing suite as
  exit 2.

## Risks / Trade-offs

- A future suite suffix/lane addition needs `isSuiteFile`/`assignLane`, which is
  the same grammar the test runner uses; one owner, not a second list.
- An `--only` id that is valid but has no mutation site remains `INVALID` inside
  the loop; this change only covers unknown ids.

## Migration Plan

No data migration. The curated mutant list and the existing `--only M1` path are
unchanged.
