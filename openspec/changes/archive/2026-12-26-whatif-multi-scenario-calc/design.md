# Design

## Context

- Deterministic software plane + model-visible agent plane (`simulate/SKILL.md` body only; `preset.patch.yml` and YAML frontmatter untouched).
- Checked rejected: R-028 (v7–v12 runs stay exempt when `scenarios` is absent/empty), R-032 (closed formula registry only, no free expressions), R-033 (no silent unit/currency conversion).

## Goals / Non-Goals

- Goals: Activate the existing `scenarios/model.json.scenarios[]` array with one pure isomorphic evaluator shared by CLI, host tool, and `scenario` gate; fail closed on ineligible overrides, domain/unit violations, tampered JSON outputs/deltas, or fabricated Matrix numbers.
- Non-Goals: Cockpit UI preset pills (Issue `05`), `DECISION.json` cross-check (Change 3/3), Monte Carlo (`T-003`), or migrating `v7–v12` runs.

## Decisions

1. **Single isomorphic evaluator (`src/shared/what-if.ts`)**: `evaluateWhatIfScenarios` computes rounded `outputs`, `deltas` vs `base`, and sorted `conditional_refs` (union of `derived[].inputs` and `scenario.overrides` referencing `conditional` Basis rows). Zero `node:*` imports so Issue `05` `WhatIfLab` reuses it directly.
2. **Non-positive payback semantics**: In non-`base` stress/downside scenarios only, `calc.static_payback_months.v1` returning non-finite after domain checks pass represents unrecoverable payback (`output: null`, `delta: null`). All other non-finite results fail closed.
3. **Matrix reconciliation in `checkWhatIfScenario`**: On `v13+` with `derived.length > 0`, `model.scenarios` must be non-empty and match `SCENARIOS.md ## Scenario Matrix` scenario names 1-to-1 (case-insensitive). Each computed scenario verifies stored JSON `outputs`/`deltas`/`conditional_refs` match fresh calculation and checks Matrix `outputs` cells against explicit `<metric_id>[:=]<num>` assignments, numeric token presence (ignoring `B-*`/`M*`/`D*`/`S-*` IDs), unrecoverable phrasing when `null`, and explicit delta markers (`delta`/`Δ`/`差额`/`变化`).
4. **Qualitative scenario escape hatch**: Non-`base` scenarios modeling shocks outside closed formulas declare non-placeholder `uncomputed_reason` with no `overrides`; `runWhatIfCalc` strips any stale `outputs`/`deltas`/`conditional_refs`.
5. **Backward compatibility**: `v7–v12` runs and `specimens/cafe-payback` stay exempt when `scenarios` is absent or empty; any non-empty `scenarios[]` array is validated on all schema versions.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `evaluateWhatIfScenarios` | `v13+` with `derived.length > 0` fails when `scenarios[]` missing/empty | non-object entry, non-finite override, invalid `B-*`, duplicate `id`, placeholder `uncomputed_reason`, or simultaneous `overrides`+`uncomputed_reason` fails closed | `v7–v12` with absent/empty `scenarios` stays exempt | `v13+` requires 1-to-1 Matrix/`model.scenarios` parity and exact recomputed outputs/deltas | pure stateless calculation | deterministic re-run overwrites computed fields atomically |
| `checkWhatIfScenario` matrix reconciliation | missing `outputs` column or blank cell fails on computed scenario | unparseable/wrong explicit metric output or delta fails naming scenario & metric | `v7–v12` skips matrix numeric reconciliation when `scenarios` empty | `v13+` enforces JSON + Markdown parity | read-only gate check | passes once `bsim calc` & Matrix match |

## Alternatives

- Free-form scenario expressions: rejected (`R-032`).
- Keeping `upside`/`downside` prose-only: rejected because narrated stress numbers defeat deterministic verification (`#12`).
- Promote to openspec/rejected/: no (local contract extension reusing `R-032`/`R-033`/`R-028`)

## Risks / Trade-offs

- Existing shared fixture `tests/helpers/bundle/assessment.ts#writeScenarios` writes `scenarios: []`; updating it to declare `base` + qualitative `upside` keeps repo-wide `v13` callers honest without inventing fake override rows.
- `simulate/SKILL.md` stays well below `4,096 B` ceiling.

## Migration Plan

`v7–v12` historical runs and `specimens/cafe-payback` remain exempt when `scenarios` is absent or empty; no auto-migration.
