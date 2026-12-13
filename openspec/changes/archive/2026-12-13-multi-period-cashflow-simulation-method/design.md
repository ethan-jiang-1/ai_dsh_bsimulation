# Design

## Context

- Checked rejected: `R-003`, `R-014`, `R-015`, `R-019`, `R-023`, `R-028`, `R-032`, `R-033`, `R-034`, `R-037`, `R-038`, `R-042`
- Touched DSH plugin planes: deterministic software plane (`shared/methods/`, `lib/methods/`, `cockpit/studio.ts`, `client/decision/cashflow-lab.tsx` + `studio-labs.tsx`) and model-visible agent plane (one on-demand Lead skill `multi-period-cashflow`, keeping resident catalog bytes within `R-015`).

## Goals / Non-Goals

- Goals:
  - Implement Method #2 (`multi-period-cashflow`, v1) deterministically in zero-Node shared code so Node `bsim calc`, `scenario` gate recomputation, and browser `CashflowLab` sliders yield bit-identical 2-decimal results.
  - Enforce cash conservation (`ending_cash[t] === round2(ending_cash[t-1] + net_cash_flow[t])`), period contiguity (`1..horizon_periods` within `3..60`), Basis anchor existence, single-currency / base-scale / matching period-unit consistency (`R-033`), and `Scenario Matrix` completeness.
  - Render multi-strategy SVG cash trajectories, KPI comparison table, and 3 read-only sensitivity sliders via `STUDIO_LABS['multi-period-cashflow']` in both `zh` and `en`.
  - Provide concise on-demand Lead skill instructions keeping `skillCatalogBytes <= 2200` (`R-015`).
- Non-Goals:
  - Monte Carlo sampling (`T-003`), extra agent preset roles (`R-014`), or changing H0/Basis/H1/H2 gates (`R-023`).

## Decisions

1. **Pure Isomorphic Time-Series Engine (`src/shared/methods/multi-period-cashflow.ts`)**:
   - Models `scenarios/timeseries.json` (`schema: "bizsim-timeseries/1"`) with `currency`, `period_unit` (`"month"` | `"quarter"`), `horizon_periods` (`3..60`), `opening_cash_basis_ref` (+ optional `safety_buffer_basis_ref`), and multiple `strategies` (requiring `base`).
   - Computes per-period `cogs`, `gross_profit`, `ebitda`, `working_capital_delta` (from `ar_days` / `ap_days`), `net_cash_flow`, and `ending_cash`, rounding components cleanly so conservation holds exactly across all periods.
   - Emits 7 registered summary formula IDs (`cf.min_cash.v1`, `cf.cash_trough_period.v1`, `cf.peak_funding_need.v1`, `cf.payback_period.v1`, `cf.cumulative_net_cash.v1`, `cf.ending_cash.v1`, `cf.tco_total.v1`), usable directly in `assessment/DECISION.json#crux[].formula_ref`.
2. **Reuse Scenario Matrix Gate & Bounded Studio Projection**:
   - Extract `checkScenarioMatrix` into `src/lib/methods/studio-helpers.ts` so `what-if` and `multi-period-cashflow` share the same Markdown matrix rules with zero cloned code.
   - Carry optional `cashflow?: StudioCashflowData` on `StudioDetail.model` and `StudioData.model` without altering any `what-if` fields.
3. **Read-Only `CashflowLab` in Layer-1 `decision/`**:
   - Uses `--dsw-*` tokens for SVG curves/axes and bilingual `studio.cashflow*` dictionary keys, accessible `<label htmlFor>` range sliders, Reset baseline button, and optional draft-only `Ask in chat` trigger (`inputActions.setDraft`).

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| ready / active / historical `multi-period-cashflow` case | Unchanged read-only case metadata | Renders brief cleanly including `cf.*.v1` crux refs | `STUDIO_LABS['multi-period-cashflow']` renders `CashflowLab` (SVG cash trajectory, KPI table, 3 read-only sliders); `what-if` & legacy cases unchanged | Unchanged read-only process tab | Strictly draft-only `Ask` button (`setDraft`), zero file writes |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-primitives` + host CSS variables | `DshButton`, `--dsw-alias-*` CSS custom properties, React `renderToStaticMarkup` | `cashflow-lab.tsx` stays within Layer-1 `decision/`, uses zero hardcoded hex/rgb or CJK literals, and resets slider state when `runPath` changes |

- [x] Failure & degraded error paths (malformed or absent `timeseries.json`) verified cleanly without unhandled rejection
- [x] Rapid slider interaction / case switch resets local lever state cleanly via `runPath` guard
- [x] 390px + 1280px overflow-free responsive SVG (`viewBox`) & horizontal-scroll KPI table
- [x] Zero nested interactive controls and full accessible labels verified via structural a11y oracle

## Alternatives

- Encoding period rows inside `scenarios/model.json` as flat `derived` array entries: rejected because flat formula rows obscure contiguous multi-strategy period recurrences and force awkward UI adapters.
- Putting math helpers inside `src/lib/` only: rejected because browser `CashflowLab` needs identical deterministic slider recomputation in `src/client/`.
- Promote to openspec/rejected/: no (existing `R-015`, `R-032`, `R-033`, `R-037`, `R-038`, `R-042` already own the guardrails)

## Risks / Trade-offs

- Adding an 11th → 12th skill touches shipped surface assertions (`carrier-consistency.spec.ts`), `skill-catalog.expected.md`, and `snapshots/surface/assembled.json`; updating them together keeps `spec-trace` and snapshot E2E green.

## Migration Plan

none
