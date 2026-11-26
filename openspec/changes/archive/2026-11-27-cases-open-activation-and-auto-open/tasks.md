# Tasks

## 1. Reuse live linked session on open and coordinate one-shot auto-open

- [x] 1.1 Write red test `openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open` in `tests/contracts/cockpit-client.spec.mjs`
- [x] 1.2 Move `autoOpenedSessions` tracker to `packages/bizsim-pack/src/client/store.mjs`, update `openCase` in `packages/bizsim-pack/src/client/surfaces/actions.mjs`, pass `sessionId` from `surfaces/cases.mjs`, wire `CaseProgressDock` auto-open in `surfaces/ambient.mjs`, and rebuild `client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: clicking Open on a case with a live non-blank linked session opens that session out of hero and activates the `BizSim` right-sidebar tab once per session
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-281-cases-open-lands-on-blank-hero-without-auto-open` and verify RED then GREEN

## Delivery Record

- 外部行为: 从 `Cases` 打开已有活绑非空白会话的案件时直接复用该会话（离开空白 hero）并触发右栏 `BizSim`（`brief`）标签页打开；`CaseProgressDock` 共享 `autoOpenedSessions` 一次性展开状态且不重复触发。
- 影响面: `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/client-modules.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs` (`openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open`)
- 先红检查: RED observed (`sessions.create` called for blank session instead of reusing `session-live`), re-verified via `pnpm backlog:prove-red BUG-281-cases-open-lands-on-blank-hero-without-auto-open`
- 未执行的检查: none (L0 client open-case/auto-open contract scope)

## Deviation Register

- none: coordinates existing `uiWorkspace.openSession` and `sidebarRight.openTab` extension points without editing `vendor/dsh`.
