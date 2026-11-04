# Proposal: 2026-11-04-static-unused

## Why

`static-shapes` already runs `tsc --checkJs` over every shipped product file,
but it did not enable `--noUnusedLocals`/`--noUnusedParameters`. A one-time scan
found 8 unused locals/imports; after cleaning them the scan is 0. Without a
gate they return one PR at a time.

## What Changes

- `checkStaticShapes` passes `--noUnusedLocals --noUnusedParameters`.
- A fixture with an unused `const` is a negative test; the clean fixture still
  passes; the real product stays 0.
- `checks/README.md` names the two flags; D110 records the rule.
- 明确不做：a new gate, a new report row, or a type migration; a deliberate
  unused parameter is written `_name`.

## Capabilities

### New Capabilities

- none: gate configuration.

### Modified Capabilities

- none: `skip_specs`; no product behavior changes.

## Impact

- Owner files: `checks/gates/static-shapes.mjs`,
  `tests/checks/static-shapes.test.mjs`, `checks/README.md`,
  `docs/decisions.md`.
- Compatibility: a new TS6133/TS6196 error can fail verify; the current tree has
  none. No artifact/schema change.
- Acceptance: unused-local fixture red; clean fixture green; `pnpm verify` and
  `pnpm test` green.

## Decomposition

- source_issue: `2026-11-04-static-unused`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one flag pair, one negative fixture, one rule.
- not_split_because: a flag without a test can regress silently; a test without
  the flag does nothing.
- landing_order: none

## Change Focus

- primary owner: `checks/gates/static-shapes.mjs`
- seam: gate
- bounded question: can the existing tsc run also catch dead names without a
  second gate?
- adjacent contracts: `pnpm typecheck`, `static-shapes` report
- evidence seam: `tests/checks/static-shapes.test.mjs`
- not in scope: strict typing, `noUnusedLocals` for generated client/vendor
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/static-shapes.mjs`
- discovery entry: `checks/README.md`
- earliest capture layer: `tests/checks/static-shapes.test.mjs`
