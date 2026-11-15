# Design

## Context

`runSuite` spawns `node --test <suite>` and returns `status === 0`. A missing
file makes Node exit non-zero, which the loop records as `KILLED`. There is no
existence or regular-file check, no config-level failure, and the report is
written after the loop.

## Goals / Non-Goals

Goals: a selected mutant whose suite is not an existing regular file fails the
run before any mutation, with the id and path, no report, and no KILLED row.
Non-goals: classifying an existing suite that crashes at startup, changing the
report schema, or changing `--list`/`--only`/the dirty-tree refusal.

## Decisions

1. **Validate the selected mutant list before mutating.** `suiteConfigErrors`
   checks each `suite` with `statSync` and `isFile()`. A missing path or a
   directory produces one error naming the mutant id, name, and path.
2. **Exit 2 before the loop.** The runner prints `mutants: invalid mutant
   configuration` and the errors, then returns 2; no file is mutated and no
   `runtime/reports/mutants.json` is written.
3. **Keep the kill classification.** The preflight only covers "the suite is
   not there"; a suite that runs and fails still counts as KILLED, and a suite
   that runs and passes still counts as SURVIVED.
4. **Test the pure check.** `tests/checks/mutants.test.mjs` calls
   `suiteConfigErrors` with a missing path, a directory, a real temp suite, and
   the real `MUTANTS` list. The runner uses the same function.

## Alternatives

- **Check inside `runSuite` and map a missing file to a config error** (lost):
  the mutation is already applied by then, so the runner has to restore before
  it can report; a preflight leaves the tree untouched.
- **Trust `--only` and the curated list** (lost): the reported case changes only
  the suite path, and a move or suffix change is exactly how a curated path goes
  stale.
- **Parse the test output to decide whether the suite ran** (lost for this
  card): it is a broader classification for existing suites that crash; the
  missing-path case has a cheaper, exact answer.

## Risks / Trade-offs

- A suite path that exists at preflight and disappears before `runSuite` is
  still possible; the mutation then restores and the suite fails to launch. The
  reported window is a curated, human-edited list, not a concurrent writer.
- The config error is exit 2, while a survivor is exit 1; the report is absent
  for the config error, so no consumer can read it as a green baseline.

## Migration Plan

No data migration. A curated mutant path that no longer exists must be fixed or
removed before the baseline runs.
