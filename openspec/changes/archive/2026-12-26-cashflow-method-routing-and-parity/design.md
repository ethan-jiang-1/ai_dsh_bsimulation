# Design

## Context

- Touched DSH plugin plane(s): both deterministic software plane (`shared/methods/multi-period-cashflow.ts`, `lib/methods/multi-period-cashflow.ts`) and model-visible agent plane (`presets/lead/skills/start/SKILL.md`, `docs/architecture/simulation-method.md`, `snapshots/surface/assembled.json`).
- Checked rejected: R-001 (read-only `vendor/dsh/`), R-015 (zero `preset.patch.yml` edits; `start/SKILL.md` stays at 6,053 B / 6,270 B ceiling), R-032, R-033 (no silent unit conversions; `arDaysDelta` clamped to `[0, 365]`), R-049 (`2` capabilities, `2` MOD requirements).

## Goals / Non-Goals

- Goals: enforce `eligibleBasisForCalc` + `conditional_refs` parity in `multi-period-cashflow`; eliminate misleading `payback_period: 1` via `payback_kind`; support clamped `CashflowLevers.arDaysDelta`; support optional `assumptions_note`; document dual-sandbox selection criteria in `start/SKILL.md` and `docs/architecture/simulation-method.md`.
- Non-Goals: changing `vendor/dsh/`, editing `preset.patch.yml`, forcing per-period `B-*` IDs for 60 periods, or updating Studio UI (Change 2/2).

## Decisions

- **Single shared `payback_kind` contract**: `CashflowPaybackKind = 'recovered' | 'positive_from_start' | 'unrecovered'`. Active strategies with zero cumulative net outflow emit `payback_kind: 'positive_from_start'` and `payback_period: null` (omitting `cf.payback_period.v1` rather than emitting `1`). Required on `v13+`, optional on `v12` (mismatch still fails).
- **Safe `arDaysDelta` lever**: only shifts periods where the base `ar_days > 0`, clamping result to `[0, 365]` while invalid base period `ar_days` outside `[0, 365]` still fail `assertUnitDays`.
- **Parity without bloat**: `runCashflowCalc` emits per-strategy/per-metric `conditional_refs` and persists `computed.conditional_refs` when non-empty; `assumptions_note` is optional trimmed string across input/computed/studio DTOs.
- **Resident budget preserved**: concise H0 routing guidance added directly inside `start/SKILL.md` steps 3 & 5 without touching `preset.patch.yml` or adding shell chaining.

## Alternatives

- Keep `payback_period: 1` and annotate in UI only: rejected because CLI/JSON/downstream consumers still misread `1` as "1-month payback".
- Require per-period `B-*` rows for all 60 periods: rejected because it creates noisy Basis inflation without real provenance gain; `assumptions_note` covers trajectory assumptions cleanly.
- Promote to openspec/rejected/: no (reuses existing R-001, R-015, R-032, R-033, R-049)

## Risks / Trade-offs

- Downstream `CashflowLab` currently renders `payback_period === null` as "Not reached" — explicitly tracked to branch on `summary.payback_kind` in Change 2/2 (`dual-sandbox-studio-upgrade`).

## Migration Plan

none
