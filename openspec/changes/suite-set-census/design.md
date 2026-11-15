# Design

## Context

`discover` walks the files that exist; the live-tree test only asserts a floor
(`files.length > 100`). A moved-away suite, a renamed suffix, or a dropped file
leaves no trace, and the runner happily selects the smaller set. There is no
tracked baseline to diff.

## Goals / Non-Goals

Goals: a tracked path→lane census, a comparator that names a missing, moved, or
new suite, and a deliberate regeneration command. Non-goals: changing the suite
set, the lane suffixes, any test body, or the matching-tree `--list` output.

## Decisions

1. **Track `checks/test/suite-census.json` as data.** Schema 1, `suites` maps
   each repo-relative suite path to its lane. It is generated from `discover`
   but committed, so a removed suite still has a row to compare against.
2. **Compare both directions.** A census row missing from the live tree, a live
   suite absent from the census, and a lane mismatch each return a message with
   the path and lane. `censusErrors` does not mutate.
3. **Regenerate deliberately with `pnpm test:census`.** A legitimate add or move
   updates the JSON in the same change; the runner and the live-tree test fail
   until it does.
4. **Preflight in the runner.** `run.mjs` checks the census before `--list` and
   before selecting a lane, so every entry point (including `--list`) sees the
   same missing suite.
5. **Keep the pure tests.** `tests/checks/suite-discovery.test.mjs` uses a temp
   root with a tiny `tests/` tree and a temp census to cover the removed, lane,
   and new directions without touching the real baseline.

## Alternatives

- **Count per lane only** (lost): a swap that removes one suite and adds another
  keeps the count; the path→lane map catches it.
- **Derive the census at runtime** (lost): a derived set cannot detect a loss;
  the baseline must be tracked.
- **Git-diff the suite tree** (lost): the guard would depend on history and miss
  a fresh clone's state; the tracked JSON is self-contained.
- **Fail only in the suite-discovery test** (lost): `--list` and a lane run are
  the entry points a mover uses; the runner preflight makes the failure visible
  at the same place.

## Risks / Trade-offs

- A legitimate new suite fails until `pnpm test:census` runs; that is the
  deliberate update, and it is one command.
- The census duplicates paths already on disk; the test keeps it honest. A
  deleted suite is the one thing disk cannot show, which is why the JSON is
  tracked.

## Migration Plan

No data migration. `pnpm test:census` writes the initial 169-entry baseline in
this change; later moves update it.
