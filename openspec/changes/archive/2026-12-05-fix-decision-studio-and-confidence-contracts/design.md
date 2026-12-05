# Design: fix-decision-studio-and-confidence-contracts

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-559` | Mixed units, boolean `not_computed: true`, or prose effect in `SensitivityTornado` | Draws fake `x1=168` red line, linear-scales `%` vs `EUR`, duplicates units, renders `"true"` | `tests/contracts/cockpit-charts-whatif.spec.mjs` |
| `BUG-560` | `not_ready` case while `detail=process` is loading or HTTP 500 | Renders `brief.notReady` instead of `Skeleton` or `process.error` | `tests/contracts/cockpit-documents.spec.mjs` |
| `BUG-564` | Mismatched input units (`kEUR` vs `EUR/month`), negative `rule.min`, or `margin=0` | Computes wrong runway without refusal; emits negative drivers; steps `margin` by `1` | `tests/contracts/cockpit-charts-whatif.spec.mjs` |
| `BUG-565` | Projection carries `p.ask.recorded.option` | `AskOptions` omits `✓ 已记录` badge in both Brief and Decision Studio | `tests/contracts/cockpit-studio.spec.mjs` |
| `BUG-569` | `detail=studio` fails (`studioView.error`) or returns partial `studio.errors` | `DecisionView` silently hides errors behind empty cards | `tests/contracts/cockpit-studio.spec.mjs` |
| `BUG-572` | Panelist verdict JSON records `confidence: 0.6` or out-of-range value | `checkPanel` allows `0..1` values; UI formats `0.6 / 5` (`low`) | `tests/lib/gates/gates.spec.mjs` |

## Context

- Checked rejected: `openspec/rejected/artifacts.md` (`R-033` requires failing closed on mismatched units without rescaling); `openspec/rejected/cockpit.md` (`R-037`..`R-046` compliant).

## Goals / Non-Goals

- **Goal**: Fail closed on unit mismatches and `confidence` outside `1..5`, display `✓ 已记录` and studio/process errors faithfully, and fix Tornado scale/threshold/label rendering plus What-If driver domain bounds.
- **Non-Goal**: Silent unit conversion (`R-033`) or altering verdict polarity rules.

## Decisions

1. **`SensitivityTornado` (`surfaces/charts.mjs`)**:
   - Remove unconditional `<line x1={168} ... />` threshold marker.
   - Normalize bar widths per normalized unit group (`unitGroupOf(item)`) so percentage and currency metrics scale independently rather than collapsing small-magnitude percentage effects.
   - Render `formatEffectValue(effectStr, unit, period)` checking whether `effectStr` already ends with/contains `unit` before appending `unit`; format `not_computed: true` using `reason || studio.notComputed` (never `String(true)`); for computed prose (`!isUncomputed && val === null`), preserve `.bsim-sens-uncomputed` middle marker without erasing the text effect in the right column.
2. **`ProcessTab` branch order (`surfaces/process.mjs`)**:
   - Evaluate `detail.loading && !d` (`Skeleton`) and `!d` (`process.error`) before checking `not_ready`, while still rendering `processDocument` when `d` is available.
3. **Unit & domain guards (`packages/bizsim-pack/src/cockpit/studio.mjs` + `packages/bizsim-pack/src/client/what-if-calc.mjs`)**:
   - Reuse `validateMetricUnits` from `../lib/calc.mjs` inside `packages/bizsim-pack/src/cockpit/studio.mjs` (`readModel`), appending validation errors into `studio.errors` and dropping mismatched derived formulas.
   - Enforce matching unit checks + `(rule.min !== undefined && args[p] < rule.min)` inside `packages/bizsim-pack/src/client/what-if-calc.mjs` (`extractWhatIfDrivers` + `evaluateWhatIf`), and use fractional `step` (`domain.max <= 1 ? 0.05 : ...`) when `base === 0` and `domain.max <= 1`.
4. **Recorded ask merge & Studio error banner (`helpers.mjs`, `brief.mjs`, `decision-studio.mjs`, `dictionaries-*-intake.mjs`)**:
   - Export `askWithRecorded(b, p)` merging `p.ask.recorded` when `b.ask.recorded` is absent.
   - Thread `studioView.error` and `studio.errors` into `decisionDocument`, showing visible `.bsim-state--error` banners.
5. **Confidence `1..5` gate & UI formatting (`lib/gates/panel.mjs`, `helpers.mjs`, `charts.mjs`, `process.mjs`)**:
   - Reject `verdict.confidence < 1 || verdict.confidence > 5` in `checkVerdict` and update shared test fixture `tests/helpers/bundle/panel.mjs` (`0.6` -> `3`) + `gates.spec.mjs` (`0.8` -> `4`) to conform cleanly to `verdict.template.json` (`1–5`).
   - Share `formatPanelConfidence(raw)` in `helpers.mjs`: values in `(0, 1)` render as percentage (`Math.round(raw * 100) + '%'`) with `>= 0.75 / >= 0.4` dot thresholds so historical artifacts never render `0.6 / 5` `low`.

## Alternatives

- Rescaling `kEUR` to `EUR` automatically: rejected (`R-033` strictly forbids silent unit/currency rescaling).
- Promote to openspec/rejected/: no (all fixes enforce existing `R-033` unit validation and `1..5` rubric contracts without introducing new rejected routes)

## Risks / Trade-offs

- Tightening `checkPanel` to enforce `1..5` breaks synthetic tests whose fixtures wrote `0.6` against a `1–5` rubric; those fixtures are updated alongside permanent boundary tests.

## Migration Plan

none
