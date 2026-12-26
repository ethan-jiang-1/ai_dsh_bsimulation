# Proposal: dual-sandbox-studio-upgrade

## Why

After `cashflow-method-routing-and-parity` landed `payback_kind`, `arDaysDelta`, `conditional_refs`, and `assumptions_note`, Studio projection (`studio.ts`), `WhatIfLab`, `CashflowLab`, Decision Studio cross-iteration diffs, and the bundled `cafe-payback` specimen still lacked scenario preset pills, cash-risk badges, interactive per-period SVG readouts, honest `payback_kind` display, conditional AR-days slider, and v13 specimen link fields.

## 可观察断言

- 入口: `/bizsim/projection?detail=studio`、决策台 `WhatIfLab`、`CashflowLab`、`IterationDiffCard` 与内置只读示例 `cafe-payback`
- 看到: `WhatIfLab` 显示一键情景胶囊及非滑块覆盖徽标；`CashflowLab` 显示风险徽标、可交互逐期读数、账面盈利但现金承压洞见、`basis_refs`/`conditional_refs` 芯片、诚实 `payback_kind` 与条件式第 4 根账期滑块；`iteration >= 2` 显示只读跨轮对比卡；`cafe-payback` 补齐 `scenarios[]`、`gaps[].basis_ref`、`change[].metric_id` 且保持 `session_id: null` 与 3 根核心滑块
- 反例: 全正现金流 `positive_from_start` 误显「未回本」；无 `ar_days/ap_days > 0` 策略误显第 4 根账期滑块；`cafe-payback` 出现伪造 `subagent_session_id` 或写入案件文件

## What Changes

- Extend `StudioDetail` / `StudioData` read-only with `conditional_refs`, `model.scenarios[]`, `model.derived[].conditional_refs`, `model.cashflow.strategies[].conditional_refs`, `verdicts[].subagent_session_id` (`null` offline/specimen/ambiguous), `iterationDiff`, and `posture`.
- Upgrade `WhatIfLab` with one-click scenario preset pills and read-only badges for non-slider overrides.
- Upgrade `CashflowLab` with risk badges, zero-dependency interactive per-period SVG readout, profitable-yet-cash-strained insight, `basis_refs`/`conditional_refs` chips, honest `payback_kind` wording, and conditional 4th `arDaysDelta` slider.
- Add `IterationDiffCard` (`iteration >= 2 && diff?.available`) and upgrade `specimens/cafe-payback/` (`scenarios[]`, `conditional_refs`, `gaps[].basis_ref`, `change[].metric_id`, keeping `session_id: null` and 3 core sliders).
- 明确不做：不改 `vendor/dsh/`、`preset.patch.yml`、`projection.ts`、`tool-views.tsx`、`process.tsx` 或 `brief.tsx`；不新增只读多期内置示例。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit/projection`: `detail=studio` exposes read-only `conditional_refs`, `model.scenarios[]`, `subagent_session_id`, `iterationDiff`, and `posture`
- `cockpit/decision-ui`: `WhatIfLab`, `CashflowLab`, and `IterationDiffCard` render scenario presets, cash-risk honesty, interactive readouts, conditional AR-days slider, and cross-iteration diff card

## Impact

- Owner files: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/lib/iteration-diff.ts`, `packages/bizsim-pack/src/lib/methods/{types,what-if,multi-period-cashflow}.ts`, `packages/bizsim-pack/src/cockpit/{studio,routes}.ts`, `packages/bizsim-pack/src/client/contract/{types,dictionaries-zh,dictionaries-en,studio.css}`, `packages/bizsim-pack/src/client/decision/{studio-labs,cashflow-lab,charts,dossier-sections,iteration-diff-card}.tsx`, `packages/bizsim-pack/specimens/cafe-payback/*`
- Compatibility: `cafe-payback` stays `run_schema_version: 12` (`session_id: null`, 3 core sliders) while passing simulated `v13` `crossCheckBrief`
- Acceptance: `tests/contracts/cockpit-studio.spec.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, `tests/lib/cockpit/specimen.spec.ts`, `tests/contracts/locale-copy-truth.spec.ts`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm verify --strict-warnings`

## Decomposition

- source_issue: `2026-12-26-05-dual-sandbox-routing-and-studio-upgrade`
- change_count: 2
- this_change: 2/2
- carried_issues: none
- why_this_many: separates algorithm/routing contract (Change 1/2) from Studio projection & dual-sandbox UI (Change 2/2) per `R-049`
- not_split_because: one coherent dual-sandbox Studio upgrade within `<= 2` capabilities and `3` MOD requirements
- landing_order: cashflow-method-routing-and-parity -> dual-sandbox-studio-upgrade

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/studio.ts` + `packages/bizsim-pack/src/client/decision/{studio-labs,cashflow-lab,iteration-diff-card}.tsx`
- seam: ui
- bounded question: Does Studio project dual-sandbox scenarios, conditional refs, panelist session links, iteration diffs, and posture read-only with honest bilingual visuals?
- adjacent contracts: `cockpit/projection` (`routes.ts`), `artifacts/scenarios` (`multi-period-cashflow`, `what-if`)
- evidence seam: `cockpit-studio.spec.ts`, `specimen.spec.ts`, `pnpm test:client:whole`, `pnpm test:page`
- not in scope: `projection.ts` validation counts, `tool-views.tsx`, `process.tsx`, `brief.tsx`, clean export core
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/studio.ts` + `packages/bizsim-pack/src/client/decision/`
- discovery entry: `/bizsim/projection?detail=studio`, Decision Desk `WhatIfLab` / `CashflowLab` / `IterationDiffCard`
- earliest capture layer: Vitest (`cockpit-studio.spec.ts`, `specimen.spec.ts`), whole-client, and DOM replay (`pnpm test:page`)
