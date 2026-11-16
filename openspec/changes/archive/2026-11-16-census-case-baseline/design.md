# Design

## Context

`checks/test/suite-census.json` schema 1 maps `rel -> lane`. `censusErrors`
compares only the key set and lane. A suite's body can lose a `test(...)` block
while the path and lane are unchanged; the runner, the live-tree test, and
`--list` all stay green. The migration AC6 asks for a per-file `test(` count.

## Goals / Non-Goals

Goals: a schema-2 census with a per-suite `test(` count and a comparator that
names a count change. Non-goals: counting assertions, test names, or bodies;
changing the suite set or the `--list` shape.

## Decisions

1. **Count `test(` occurrences in the source, comments stripped.** `testCount`
   uses the existing `stripComments` and `\btest\s*\(` so a commented-out block
   does not inflate the count. The count is a baseline, not a parser.
2. **Schema 2 entry `{ lane, tests }`.** `writeCensus` records both; `readCensus`
   validates the entry shape and rejects a schema-1 file with "rerun
   pnpm test:census".
3. **Compare path, lane, and count.** `censusErrors` keeps the existing missing/
   lane/new messages and adds `suite test count changed: <rel> (census N, live
   M)`; the runner preflight and live-tree test inherit it.
4. **Regenerate deliberately.** `pnpm test:census` writes the new counts; a
   legitimate test add/remove updates the JSON in the same change.

## Alternatives

- **Test-name list** (lost): parsing every title form (template literals,
  concatenations, object names) is a parser; the card's AC and the migration
  AC6 ask for the count.
- **JUnit baseline** (lost): it needs a run with the right lane/reporter and
  would miss a suite that never runs; the source count is available at
  `--list` time.
- **Count every `test(` including comments** (lost): a commented block would
  make the baseline lie.

## Risks / Trade-offs

- A test added inside a loop or a dynamic title changes the count; that is a
  deliberate census update, the same as a suite add.
- A refactor that moves cases between files changes two counts; the comparator
  names both, and `pnpm test:census` records the move.

## Migration Plan

No data migration. `pnpm test:census` rewrites the 169-entry schema-1 file as
schema 2 with counts; the runner and the test fail until that command runs.
