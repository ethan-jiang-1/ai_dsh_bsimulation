# Proposal: e2e-probes-unified-ia-sync

## Why

The unified IA refactoring moved `Cases` to left-sidebar `sidebar.panellist` (`案件` / `Cases`), merged `Brief`, `Process`, and `Run settings` into a single right-sidebar `BizSim` tab (`SegmentedTabs`: `简报`/`Brief`, `过程`/`Process`, `推演设置`/`Run settings`), added 5 ambient perception slots, and hyphenated English `recommendation.no_go` to `'No-go'`. Three `probes/e2e/` scripts still target the retired four-tab right-sidebar IA and old English string: `journey.mjs` fails at `J1 boot-and-tabs` looking for retired right-sidebar guide labels (`BUG-290`), `cockpit-shot.mjs` still probes retired `BizSim Cockpit` / `推演过程` right tabs (`BUG-290`), and `dom-replay.mjs --locale en` asserts stale `'No go'` instead of `'No-go'` while missing `--dsw-radius-*` / `--dsw-alias-bg-module-platform` / dark theme tokens (`BUG-291`).

## 可观察断言

- 入口: `probes/e2e/journey.mjs`、`probes/e2e/cockpit-shot.mjs`、`probes/e2e/dom-replay.mjs`（与 `probes/e2e/README.md`）
- 看到: `journey.mjs`（`J1..J19`）与 `cockpit-shot.mjs` 统一改为左栏 `Cases` 入口 + 右栏唯一 `BizSim` tab 及其 `.bsim-seg-tab` 分段标签导航；`node probes/e2e/dom-replay.mjs --locale zh` 与 `--locale en` 均以 `EN['recommendation.no_go']`（`'No-go'`）和完整浅/深色 `THEME` 令牌真实 Chrome 跑通（`ok: true`）；回归测试覆盖 `tests/checks/e2e/probes-ia.test.mjs`
- 反例: 若回退 `probes/e2e/{journey,cockpit-shot,dom-replay}.mjs` 的选择器、`'No go'` 旧断言或缺失主题令牌，`tests/checks/e2e/probes-ia.test.mjs` 中两项回归测试分别立即转红

## What Changes

- Update `probes/e2e/journey.mjs` (`openCases`, `focusRightSection`, `openCase`, `J1`, `J9`, `J10`, `J12`, `J13`, `J14`, `J19`) to target left-sidebar `Cases` (`sidebar.panellist`) and unified right-sidebar `BizSim` `SegmentedTabs` (`简报`/`过程`/`推演设置`).
- Update `probes/e2e/cockpit-shot.mjs` (`--view cases|brief|process|settings|decision`) to click left-sidebar `Cases` (`案件`/`Cases`) or unified right-sidebar `BizSim` `SegmentedTabs` without retired `'BizSim Cockpit'` labels.
- Update `probes/e2e/dom-replay.mjs` to match `EN['recommendation.no_go']` (`'No-go'`) and define complete `--dsw-radius-*`, `--dsw-alias-bg-module-platform`, `--dsw-alias-state-business-*`, `--dsw-elevation-panel`, and `--dark` theme tokens.
- Sync `probes/e2e/README.md` and add regression tests in `tests/checks/e2e/probes-ia.test.mjs`.
- 明确不做：不修改产品运行时与 OpenSpec 契约规范（属于已有 UI 信息架构向测试探针层同步）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none: process-only probe tooling alignment with existing unified `cockpit` IA and copy contracts

## Impact

- Owner files: `probes/e2e/journey.mjs`, `probes/e2e/cockpit-shot.mjs`, `probes/e2e/dom-replay.mjs`, `probes/e2e/README.md`, `tests/checks/e2e/probes-ia.test.mjs`, `checks/test/suite-census.json`
- Compatibility: probe tooling only; no shipped product runtime impact (`--skip-specs`).
- Acceptance: `tests/checks/e2e/probes-ia.test.mjs`, `node probes/e2e/dom-replay.mjs --locale zh`, `node probes/e2e/dom-replay.mjs --locale en`, and separate `pnpm backlog:prove-red` for `BUG-290` & `BUG-291`.

## Decomposition

- source_issue: `BUG-290-e2e-probes-stale-four-tab-ia`
- change_count: 1
- this_change: `e2e-probes-unified-ia-sync`
- carried_issues: `BUG-291-dom-replay-en-stale-nogo-copy`
- why_this_many: both defects belong to synchronizing `probes/e2e/` scripts with the already-shipped unified `Cases` + `BizSim` `SegmentedTabs` IA and `45-cockpit-copy.md` EN copy
- not_split_because: all probe files live in `probes/e2e/` and share the single unified cockpit IA / dictionary baseline
- landing_order: Wave E Change 10 (after product cockpit fixes BUG-281..BUG-289)

## Change Focus

- primary owner: `probes/e2e/journey.mjs`
- seam: ui
- bounded question: How do `probes/e2e/` browser probes align with the unified left-sidebar `Cases` + right-sidebar `BizSim` `SegmentedTabs` IA and current EN copy?
- adjacent contracts: `openspec/specs/cockpit/spec.md` and `docs/design/45-cockpit-copy.md`
- evidence seam: `tests/checks/e2e/probes-ia.test.mjs` and Chrome `probes/e2e/dom-replay.mjs`
- not in scope: modifying `packages/bizsim-pack` runtime code or `openspec/specs/`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `probes/e2e/`
- discovery entry: `_backlog/bugs/BUG-290-e2e-probes-stale-four-tab-ia.md`
- earliest capture layer: `tests/checks/e2e/probes-ia.test.mjs`
