# Proposal: fix-decision-studio-and-confidence-contracts

## Why

Six interrelated defects impair Decision Studio visuals, What-If correctness, Process error states, recorded HITL visibility, and Expert Panel confidence calibration:
1. `BUG-559`: `SensitivityTornado` (`charts.mjs`) draws a fabricated vertical red dashed threshold line at fixed `x1=168`, squashes `%`/`pp` rows onto a currency scale, duplicates units (`-15% %`), and renders `not_computed: true` as literal `"true"`.
2. `BUG-560`: `ProcessTab` (`process.mjs`) checks `readiness.state === 'not_ready' && !d` before `detail.loading` / `!d`, masking loading skeletons and HTTP errors as `brief.notReady`.
3. `BUG-564`: `packages/bizsim-pack/src/cockpit/studio.mjs` and `packages/bizsim-pack/src/client/what-if-calc.mjs` omit `validateMetricUnits` unit validation (allowing `kEUR` / `EUR/month` or non-monthly mismatches without failing closed per `R-033`), fail to exclude negative baselines below `rule.min`, and step `margin = 0` (`0..1`) by `1`.
4. `BUG-565`: `briefDocument` (`brief.mjs`) and `decisionDocument` (`decision-studio.mjs`) ignore `p.ask.recorded`, preventing `AskOptions` from rendering the `✓ 已记录` badge.
5. `BUG-569`: `DecisionView` (`decision-studio.mjs`) swallows `studioView.error` and ignores `studio.errors`, failing silently instead of surfacing degraded/error notices.
6. `BUG-572`: `lib/gates/panel.mjs` (`checkVerdict`) accepts out-of-range `0..1` / `< 1` / `> 5` confidence numbers while `PanelSpectrumMatrix` & `ProcessTab` unconditionally format `/ 5` and classify `< 1` as `low`.

## 可观察断言

- 入口: Decision Studio（Sensitivity Tornado、What-If Lab、Panel Matrix、AskOptions、错误提示）、Process 标签页以及 `checkPanel` 门禁。
- 看到: Tornado 无伪造固定阈值线、同量纲分组缩放且不重复单位、布尔 `not_computed: true` 显示原因而非 `"true"`；Process `not_ready` 先响应 `detail.loading`/`detail.error`；What-If 在混用 `kEUR` 与 `EUR/month` 时拒绝（不静默换算）、负值遵守 `rule.min` 且 `margin=0` 用小数步长；已落盘决策选项显示 `✓ 已记录`；`detail=studio` 失败或部分解析出错时页面显式提示；`checkPanel` 严格强制 `1..5` 并保持 UI 对历史 `0..1` 分值的准确显示。
- 反例: 逆转任一修复，其对应的 6 条永久回归测试（`BUG-559`, `BUG-560`, `BUG-564`, `BUG-565`, `BUG-569`, `BUG-572`）均直接红灯。

## What Changes

- Fix `SensitivityTornado` (`surfaces/charts.mjs`): remove fixed `x1=168`, compute per-unit-group `maxAbs`, deduplicate unit suffix against `effect`, and render boolean `not_computed: true` via `reason`/`studio.notComputed` instead of `"true"` while keeping prose effects displaying their text value.
- Reorder `ProcessTab` (`surfaces/process.mjs`) to handle `detail.loading && !d` and `!d` error before `not_ready` (`d` loaded renders `processDocument`).
- Enforce `validateMetricUnits` inside `packages/bizsim-pack/src/cockpit/studio.mjs` (`readModel` -> pushes to `studio.errors` and drops mismatched derived entry without rescaling) and mirror unit/domain validation + `rule.min` filter + `0..1` decimal step (`0.05`) in `packages/bizsim-pack/src/client/what-if-calc.mjs`.
- Merge `p.ask.recorded` via shared `askWithRecorded(b, p)` in `helpers.mjs`, `brief.mjs`, and `decision-studio.mjs`.
- Pass `studioView.error` and inspect `studio.errors` in `DecisionView` / `decisionDocument` (`decision-studio.mjs`, keys in `dictionaries-{zh,en}-intake.mjs`).
- Enforce `confidence >= 1 && confidence <= 5` in `lib/gates/panel.mjs` (`checkVerdict`), align default harness fixtures (`tests/helpers/bundle/panel.mjs`, `tests/lib/gates/gates.spec.mjs`) to `1..5`, and format historical `0..1` values as percentage + normalized dots via shared `formatPanelConfidence` in `charts.mjs` and `process.mjs`.
- 明确不做：不修改 `vendor/dsh/`，不违反 `R-033` 做静默单位换算，不放宽任何现有门禁。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`, `tests/helpers/bundle/panel.mjs`.
- Compatibility: Fails closed on invalid unit combinations and invalid `<1` or `>5` confidence in new `checkPanel` gate runs while rendering historical `0..1` verdicts cleanly in UI.
- Acceptance: `tests/lib/gates/gates.spec.mjs`, `tests/contracts/cockpit-charts-whatif.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`, `tests/contracts/cockpit-studio.spec.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `pnpm test:client:whole`, and independent `invoke_subagent` review (`seam: gate`).

## Decomposition

- source_issue: `BUG-572-panelist-confidence-scale-mismatch-renders-06-of-5`
- change_count: 1
- this_change: fix-decision-studio-and-confidence-contracts
- carried_issues: `BUG-559-sensitivity-tornado-fabricated-threshold-and-unit-distortion`, `BUG-560-process-tab-notready-masks-loading-and-process-errors`, `BUG-564-whatif-bypasses-unit-validation-and-breaks-negative-zero`, `BUG-565-recorded-decision-badge-never-renders-in-brief-or-studio`, `BUG-569-decision-studio-silently-swallows-studio-fetch-and-errors`
- why_this_many: All six bugs govern Decision Studio / Process / What-If data fidelity, error transparency, recorded-decision state, and Expert Panel confidence calibration.
- not_split_because: All touch the Decision Studio / Process visualization pipeline (`studio.mjs`, `what-if-calc.mjs`, `charts.mjs`, `process.mjs`, `decision-studio.mjs`, `brief.mjs`, `panel.mjs`) and share unit/confidence/HITL semantics under `cockpit/ui` and `cockpit/projection`.
- landing_order: 1) RED tests in `gates.spec.mjs`, `cockpit-charts-whatif.spec.mjs`, `cockpit-documents.spec.mjs`, `cockpit-studio.spec.mjs`; 2) fix `panel.mjs`, `studio.mjs`, `what-if-calc.mjs`, `helpers.mjs`, `charts.mjs`, `process.mjs`, `brief.mjs`, `decision-studio.mjs`, `dictionaries-*-intake.mjs` + rebuild `client.js`; 3) verify GREEN, census, `prove-red` x6, independent subagent review, archive.

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/src/cockpit/studio.mjs`, `packages/bizsim-pack/src/client/what-if-calc.mjs`, `packages/bizsim-pack/src/client/surfaces/charts.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`
- seam: gate
- bounded question: How do Decision Studio, What-If calculator, Process Tab, Brief/Decision HITL badge, and Expert Panel confidence gate uphold strict unit/domain/1-5 contracts and surface errors visibly?
- adjacent contracts: `cockpit/ui::Decision Studio renders evidence visuals, provenance hover, and read-only What-If`, `artifacts/expert-panel::Verdicts are independent and structured`
- evidence seam: Gate unit suite (`gates.spec.mjs`), What-If/chart contracts (`cockpit-charts-whatif.spec.mjs`), Studio/Document suites (`cockpit-studio.spec.mjs`, `cockpit-documents.spec.mjs`, `cockpit-process.spec.mjs`)
- not in scope: Modifying `vendor/dsh/`, silently rescaling mismatched currencies/units (`R-033`), or altering verdict polarity consensus rules
- triggered policies: openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/fix-decision-studio-and-confidence-contracts`
- discovery entry: `_backlog/bugs/BUG-572-panelist-confidence-scale-mismatch-renders-06-of-5.md`
- earliest capture layer: `tests/lib/gates/gates.spec.mjs` + `tests/contracts/cockpit-charts-whatif.spec.mjs` + `tests/contracts/cockpit-documents.spec.mjs` + `tests/contracts/cockpit-studio.spec.mjs`
