# Proposal: e2e-probes-head-live-alignment

## Why

Running the repository's live E2E probes on `HEAD` fails on three selector/DOM mismatches introduced alongside unified IA (`cecdb431` / `BUG-281` / `BUG-290`):
1. `probes/e2e/page-replay.mjs` (used by `probes/e2e/dsh-page.mjs`) assumes `button[data-dockkit-add-tab]` is always rendered, whereas DSH hides `+` when `CaseProgressDock` auto-opens `BizSim` alongside `Start` / `开始`.
2. `probes/e2e/journey.mjs` (`focusTab` / `shellText`) clicks bare text `'BizSim'` globally (hitting the top-left brand name instead of `[data-sidebar-right-tab]` / right pane) and queries `[data-bizsim-shell="cases"]` whereas `Cases` renders `.bsim-cases-page`.
3. `probes/e2e/cockpit-shot.mjs` fails `--view process|settings` when clicking generic `'BizSim'` elements or failing to wait for/open the right-sidebar `BizSim` tab before querying `.bsim-seg-tab`.

## 可观察断言

- 入口: `probes/e2e/dsh-page.mjs`、`probes/e2e/cockpit-shot.mjs --view process --dark`、`probes/e2e/journey.mjs`（以及 `tests/checks/e2e/probes-ia.test.mjs`）
- 看到: `page-replay.mjs` 兼容右侧栏已自动打开 `BizSim`/`开始` 标签与 `data-dockkit-add-tab` 两种状态；`journey.mjs` 作用域限定在右侧栏并与 `.bsim-cases-page` 对齐；`cockpit-shot.mjs` 在 `--view brief|process|settings` 下正确聚焦右侧栏 `BizSim` 标签与 `.bsim-seg-tab`；真实 Chrome `dsh-page.mjs` 与 `cockpit-shot.mjs --view process --dark` 退出码均为 `0`。
- 反例: 若回退上述三处探针选择器修复，`tests/checks/e2e/probes-ia.test.mjs` 立即转红。

## What Changes

- Update `probes/e2e/page-replay.mjs` to handle auto-opened `[data-sidebar-right-tab]` `BizSim` or `Start`/`开始` tabs as well as `button[data-dockkit-add-tab]`, scoping guide clicks to the right pane.
- Update `probes/e2e/journey.mjs` (`hasTopTab`, `focusTab`, `shellText`) to target `[data-sidebar-right-tab]` and right-pane guide entries without hitting top-left brand text, and include `.bsim-cases-page` in `shellText('cases')`.
- Update `probes/e2e/cockpit-shot.mjs` to activate right-sidebar `[data-sidebar-right-tab]` / right-pane `BizSim` entries cleanly (without referencing retired `'BizSim Cockpit'`) and wait/click `.bsim-seg-tab` in `process`/`settings`.
- Add regression test `e2e probes handle auto-opened right tabs, scoped BizSim focus, and .bsim-cases-page` in `tests/checks/e2e/probes-ia.test.mjs`.
- 明确不做：不修改产品源码 `packages/bizsim-pack/` 或 `vendor/dsh/`，仅对齐 `probes/e2e/` 探针。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: process-only E2E probe alignment with current host DOM and `Cases` / `BizSim` cockpit selectors

## Impact

- Owner files: `probes/e2e/page-replay.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `tests/checks/e2e/probes-ia.test.mjs`
- Compatibility: E2E probe scripts only; zero impact on shipped plugin runtime (`--skip-specs`).
- Acceptance: `tests/checks/e2e/probes-ia.test.mjs`, `pnpm backlog:prove-red BUG-300-e2e-probes-head-regressions-dsh-page-journey-shot`, live Chrome `probes/e2e/dsh-page.mjs`, and live Chrome `probes/e2e/cockpit-shot.mjs --view process --dark`.

## Decomposition

- source_issue: `BUG-300-e2e-probes-head-regressions-dsh-page-journey-shot`
- change_count: 1
- this_change: `e2e-probes-head-live-alignment`
- carried_issues: none
- why_this_many: one probe-alignment change fixing the three DOM selector regressions across `page-replay.mjs`, `journey.mjs`, and `cockpit-shot.mjs`
- not_split_because: all three probes read the exact same right-sidebar tab strip and `.bsim-cases-page` DOM on HEAD
- landing_order: 8

## Change Focus

- primary owner: `probes/e2e/page-replay.mjs`
- seam: ui
- bounded question: Do `page-replay.mjs`, `journey.mjs`, and `cockpit-shot.mjs` reliably open right-sidebar `BizSim` and read `.bsim-cases-page` under live HEAD DOM?
- adjacent contracts: `CaseProgressDock` auto-open, `TabPanel` `[data-dockkit-add-tab]` / `[data-sidebar-right-tab]`, `Cases` `.bsim-cases-page`
- evidence seam: `tests/checks/e2e/probes-ia.test.mjs` + live Chrome `dsh-page.mjs` / `cockpit-shot.mjs`
- not in scope: `packages/bizsim-pack/src/` or `vendor/dsh/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/page-replay.mjs`
- discovery entry: `probes/e2e/dsh-page.mjs`, `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`
- earliest capture layer: `tests/checks/e2e/probes-ia.test.mjs`
