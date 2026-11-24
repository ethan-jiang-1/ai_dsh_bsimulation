# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-263` | three verdict files carry the same `lens` (or none) | the gate counts files and passes; the cockpit counts three seats | `tests/lib/gates/artifact-gates.spec.mjs :: panel needs three distinct lenses, not three files` |
| `BUG-264` | `verdict` is a value outside the five | the gate accepts it and each surface silently buckets it as "other" | `tests/lib/gates/artifact-gates.spec.mjs :: a verdict outside the panel vocabulary fails the panel gate` |

## Context

`checkPanel` counted `names.length` and `checkVerdict` validated shape only. The five values existed nowhere as a contract; `projection.mjs` and `process.mjs` each hard-coded them with slightly different buckets.

## Goals / Non-Goals

- Goals: lens is required and unique; one exported vocabulary; one exported bucket function.
- Non-Goals: the confidence/array rules, the chair-consistency prose rule, the panel brief.

## Decisions

- `PANEL_VERDICTS` lives in the gate and is exported; `panelVerdictClass` maps the five values onto the three bars so a consumer cannot drift.
- Distinct-lens counting ignores an empty/missing lens (already an error) and reports the observed list, so a duplicate is visible in the message.
- Fixtures inject `lens` from the filename in `writePanel`, so a test that only writes verdicts stays legal.

## Alternatives

- Deriving the lens from the filename instead of a field: rejected — the filename is a storage detail; the card and the surfaces read the field.
- A separate vocabulary module: rejected — the gate is the only enforcer, and a second file invites drift.

## Risks / Trade-offs

- An existing case whose verdict files omit `lens` now fails the panel gate; the scaffold and the panel helpers write the field, and the failure names the file.

## Migration Plan

- None.
