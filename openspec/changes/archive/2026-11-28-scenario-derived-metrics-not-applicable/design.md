# Design

## Context

`calc.mjs` intentionally keeps a closed formula registry (`FORMULAS`), while `checkDerivedV6` in `packages/bizsim-pack/src/lib/gates/scenario.mjs` required `rows.length > 0` in `## Derived Metrics`.

## Goals / Non-Goals

- **Goals**:
  - Provide an auditable, explicit non-applicable disclosure path (`model.json` `derived: []` + non-placeholder `derived_not_applicable_reason`, mirrored as prose in `SCENARIOS.md` `## Derived Metrics`) when none of `FORMULAS` applies.
  - Keep `rows.length === 0` failing closed whenever `model.derived` is non-empty, `derived_not_applicable_reason` is missing/placeholder, or `SCENARIOS.md` lacks prose disclosure.
  - Ensure `bsim calc <run>` handles `derived: []` + `derived_not_applicable_reason` cleanly with exit `0`.
- **Non-Goals**:
  - Weakening `checkDerivedRow` or expanding `FORMULAS` into a general expression evaluator.

## Decisions

1. **Dual-view disclosure (Markdown + JSON)**: Require both `scenarios/model.json` (`derived: []`, non-empty non-placeholder `derived_not_applicable_reason`) and non-table prose inside `SCENARIOS.md` `## Derived Metrics` (read via `sectionContentLines` from `md.mjs`) so neither view can silently omit derived metrics.
2. **Factor `readScenarioModel` out of `checkDerivedV6`**: Read/parse `scenarios/model.json` in a dedicated helper before handling `rows.length === 0`, keeping function complexity low.

## Alternatives

- Adding generic unconstrained `formula_ref: "custom"` rows without recomputation: rejected because it would dilute deterministic verification of `calc.*` metrics and invite arbitrary unverified numbers into the same table.

## Risks / Trade-offs

- A run using external financial modeling must still place driver formulas and `B-*` inputs in `## Driver Tree` and scenario triggers in `## Scenario Matrix`.

## Migration Plan

- Backward compatible: all existing `v6+` cases with `derived[]` rows behave identically.
