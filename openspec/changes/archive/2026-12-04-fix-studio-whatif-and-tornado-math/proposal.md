# Proposal: fix-studio-whatif-and-tornado-math

## Why

Three calculation and slider defects in Decision Studio violated `cockpit/ui`:
1. `driverBounds` (`packages/bizsim-pack/src/client/what-if-calc.mjs`) used unconstrained `[base*0.5, base*1.5]`, exceeding `calc.ltv.v1`'s `margin <= 1` domain when `base > 0.67` (causing `computeWhatIfMetric` to return `null` and silently drop the LTV KPI card) and risking `0` on strict-positive denominators (`BUG-439`).
2. `driverBounds` did not guarantee `(base - min) % step === 0`, causing HTML5 `<input type="range">` in Chromium to snap immediately away from baseline values like `45000` (`step=1000`) or `232` (`step=25`) (`BUG-469`).
3. `parseEffect` (`packages/bizsim-pack/src/client/surfaces/charts.mjs`) ignored magnitude suffixes (`k`/`M`/`B`/`万`/`亿`) and `±`, inverting bar lengths and sort order between e.g. `+200k` and `+1.5M` (`BUG-455`).

## 可观察断言

- 入口: Decision Studio `WhatIfLab` sliders and `SensitivityTornado` panel
- 看到: Margin drivers cap `max <= 1` and denominators keep `min > 0` across all slider positions so KPI cards never drop; `(base - min)` and `(max - min)` are exact multiples of `step`; `parseEffect` scales `k`/`M`/`B`/`万`/`亿` and accepts `±` while sorting bars by true magnitude.
- 反例: reverting `DRIVER_DOMAIN_RULES`, step alignment, or `EFFECT_MULTIPLIERS` breaks the three regression tests in `tests/contracts/cockpit-charts-whatif.spec.mjs`.

## What Changes

- Aggregate per-driver domain constraints (`DRIVER_DOMAIN_RULES`, clamping `margin <= 1` and strict-positive denominators `> 0`) and align `[min, max]` onto `base ± k * step` (`what-if-calc.mjs`).
- Scale `k`/`m`/`b`/`万`/`亿` multipliers and accept `±` prefix in `parseEffect` without regressing `months`/`bp`/`pp` units (`surfaces/charts.mjs`).
- Rebuild `packages/bizsim-pack/client/client.js` and add three permanent regression tests in `tests/contracts/cockpit-charts-whatif.spec.mjs`.
- 明确不做：不修改五公式闭式计算器 `WHAT_IF_FORMULAS` / `calc.mjs` 的公式定义或非标量 `parseEffect` 拒绝规则。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: existing zero, fractional, negative, and large slider baselines stay valid; `-3.2 months` and `+12.5pp` parsing preserved.
- Acceptance: `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `pnpm test:client:whole`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-439-whatif-margin-slider-exceeds-domain-drops-kpi`
- change_count: 1
- this_change: none
- carried_issues: `BUG-469-whatif-range-min-off-step-snaps-baseline`, `BUG-455-sensitivity-tornado-ignores-magnitude-suffixes`
- why_this_many: All three bugs share quantitative bounds/scaling in Decision Studio's What-If sliders and sensitivity tornado.
- not_split_because: One Studio visual/math surface under `cockpit/ui::Decision Studio renders evidence visuals, provenance hover, and read-only What-If`.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`
- seam: ui
- bounded question: Do What-If slider domains/steps and SensitivityTornado magnitude parsing agree with closed formulas and units?
- adjacent contracts: `packages/bizsim-pack/src/lib/calc.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- evidence seam: `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`
- not in scope: Cases hub, ExpertToolCard icons, composer toolbar
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`
- discovery entry: Decision Studio (`WhatIfLab`, `SensitivityTornado`)
- earliest capture layer: `tests/contracts/cockpit-charts-whatif.spec.mjs`
