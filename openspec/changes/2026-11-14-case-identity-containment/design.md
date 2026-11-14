# Design

## Context

The case writers share `assertCaseRoot`, which only guards pack/home/DSH roots.
`presentedFinal` accepted a case-relative suffix for moved cases, but any case
with the same basename also ends with that suffix.

## Goals / Non-Goals

Goals: refuse a run-set directory as a case target; identify a presented FINAL
as this case. Non-goals: forcing every target under `<runs>`, changing the
receipt schema, or rewriting a moved case's session log.

## Decisions

1. **A case target is not a run set.** `assertCaseTarget` wraps
   `assertCaseRoot` and refuses a target whose basename is `runs`, or that
   carries `.bizsim.json`/a child `state.json`. It is used by import, migrate,
   and restore; `initRun` keeps its existing root guard.
2. **Publish reconciles by identity, not leaf name.** Accept the current FINAL
   by path/realpath, or an event at the case root recorded in
   `logs/migration.json` (`migrated_from`). A same-named case elsewhere has no
   such record and is refused.
3. **Record a migration.** `migrate-case` writes `logs/migration.json` with the
   source; `adopt` already does. The suffix fallback is removed.

## Alternatives

- **Require every target under `<workspace>/runs`** (lost): existing migrate
  targets outside it are supported and not part of this bug.
- **Compare `state.run_id` only** (lost): a copied case keeps the same run_id,
  so another same-named copy would still match; the root identity is needed.
- **Keep the suffix fallback** (lost): it is the reported defect.

## Risks / Trade-offs

- A moved case without a migration record is refused; the product's adopt and
  migrate paths write the record, and a manual copy can add it.
- A legacy archive target outside runs still works; only the run-set root is
  refused.

## Migration Plan

No data migration. Adopt/migrate write the record from now on; a manually moved
case can add `logs/migration.json` with `migrated_from`.
