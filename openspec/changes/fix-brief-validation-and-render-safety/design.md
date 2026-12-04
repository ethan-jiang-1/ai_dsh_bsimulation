# Design

<!-- Bug cluster: add a `## Bug cluster` section with one row per card:
     | Card | Trigger | Symptom | Permanent regression |. -->

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-498` | `instrument.validation.conditions[0].status = 'pending'` | `validatePlaceholders` fails `'status: placeholder value "pending"'` | `tests/lib/gates/brief.e2e.mjs :: validateBrief allows condition status pending while still flagging free-text pending placeholders` |
| `BUG-507` | Scalar string containing `<!--` or `-->` | `writeBrief` writes broken marker destroying `readRegion(FINAL.md)` | `tests/lib/gates/brief.e2e.mjs :: validateBrief and writeBrief reject HTML comment delimiters in scalar fields without breaking regions` |
| `BUG-508` | Object `change[0].effect`, empty `against` rows `{}`, stale `source_iteration` | `validateBrief` returns zero errors | `tests/lib/gates/brief.e2e.mjs :: validateBrief rejects object change effect, empty against rows, and stale source_iteration against state` |

## Context

`packages/bizsim-pack/src/lib/brief-core.mjs`, `brief-render.mjs`, and `brief-readiness.mjs` run on the deterministic software plane during `bsim brief --write` and `bsim gate brief`.

## Goals / Non-Goals

- Exempt structured `instrument.validation.conditions[].status` (other than literal `'status'`) in `validatePlaceholders` while preserving `'pending'` rejection in free-text fields.
- Reject `<!--` and `-->` in `checkScalarLines` and assert `readRegion(replaced) !== null` inside `writeBrief`'s pre-commit validation loop.
- Enforce field types in `validateChange` (`text` for `variable/unit/period`; `hasFiniteOrText` for `effect`), required keys in `validateAgainst` (preserving legacy `dissent` and `criterion` aliases), and optional `state` iteration/digest freshness in `validateProvenance`.
- Non-goals: changing legacy v7-v8 brief exemptions or disallowing nullable `source_basis_digest` before freeze.

## Decisions

1. Track the dotted JSON path (`fieldPath`) inside `validatePlaceholders` rather than a blanket key skip so only `instrument.validation.conditions[].status` avoids the `'pending'` placeholder rule.
2. Put `readRegion(replaced)` inside `writeBrief`'s existing `try/catch` around `replaceRegion(sourceText, block)` to fail before `writeTransaction` without duplicating error-handling branches.
3. Pass `{ runType, state }` from `writeBrief` and `brief-readiness` into `validateBrief`; compare `source_iteration` whenever `state.iteration` is an integer, and compare `source_basis_digest` when both `state.basis_digest` and `provenance.source_basis_digest` are non-null strings.

## Alternatives

- Key-name allowlist (`key === 'status'`): rejected because it would silently allow placeholder `'pending'` in other `status` fields such as `crux[].status`.
- Rewriting/stripping `<!--` during render instead of validation failure: rejected because mutating authored brief text silently diverges `DECISION.json` from rendered `FINAL.md`.

## Risks / Trade-offs

- Keeping `against` legacy fallbacks (`dissent`, `criterion`) preserves backwards compatibility for existing fixture tests while still rejecting `{}`.

## Migration Plan

none

## Open Questions
