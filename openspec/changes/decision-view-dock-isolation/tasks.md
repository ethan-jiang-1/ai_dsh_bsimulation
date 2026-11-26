# Tasks

## 1. Isolate CaseProgressDock during active DecisionView

- [x] 1.1 Write red test `DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop` in `tests/contracts/cockpit-client.spec.mjs`
- [x] 1.2 Add ref-counted `retainDecisionView`/`useDecisionViewActive` in `store.mjs`, retain in `DecisionView` (`surfaces/brief.mjs`), suppress `CaseProgressDock` (`surfaces/ambient.mjs`), harden `.bsim-dock`/`.bsim-view` rules in `shell.mjs`, and rebuild `client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: opening the full-screen `Decision` conversation view hides `CaseProgressDock` (and CSS hides/isolates it with opaque surface + bottom clearance)
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-287-decision-view-overlapped-by-progress-dock` and verify RED then GREEN

## Delivery Record

- 外部行为: 全屏 `DecisionView` 挂载期间 `CaseProgressDock` 自动隐藏返回 `null`，`SURFACE_CSS` 使用不透明 `var(--dsw-alias-bg-module-platform)` 背景、`:has(.bsim-view)` 隐藏隔离规则与 `.bsim-view` 底部留白。
- 影响面: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/client-modules.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` (`DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop`)
- 先红检查: RED observed (`.bsim-dock` opaque surface & dock suppression failed before fix), re-verified via `pnpm backlog:prove-red BUG-287-decision-view-overlapped-by-progress-dock`
- 未执行的检查: none (L0 view/dock contract scope)

## Deviation Register

- none: scoped to BizSim conversation view/dock coordination and token CSS without editing `vendor/dsh`.
