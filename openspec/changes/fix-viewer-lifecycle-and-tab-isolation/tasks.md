# Tasks

## 1. Viewer Lifecycle & Cross-Tab Isolation

- [x] 1.1 Add RED regression tests in `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-cases-client.spec.mjs`, and `tests/lib/host/host-workspace.spec.mjs` covering Cordis proxy dispose/remount (`BUG-557`) and cross-tab `localStorage` / `retainedBy.mainView` / `activeSessions` / `running` agent protection (`BUG-563`).
- [x] 1.2 Implement `packages/bizsim-pack/src/client/viewer-tabs.mjs`, update `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/host/workspace.mjs`, and `packages/bizsim-pack/src/cockpit/routes.mjs`, and rebuild `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Add fault-injection coverage in `tests/contracts/defensive-coverage.spec.mjs`, update `checks/test/suite-census.json`, and verify `pnpm test:client:whole` + `pnpm verify:fast` + `pnpm openspec:check`.

## 2. Sighting

- [x] 2.1 Real entry: `apply -> dispose -> apply -> uiWorkspace.openWorkspace` on real Cordis `TestClient` proxy (`dsh-whole-client.vitest.ts`) fires 0 calls while disposed and 1 retire call after remount; multi-tab `openCase` / `enterSession` spares active other-tab/retained/running viewers while retiring single-tab idle orphans.
- [x] 2.2 Falsifier: Reversing each hunk via `pnpm backlog:prove-red` for `BUG-557` and `BUG-563` drives its regression tests RED and restoring returns GREEN.

## Delivery Record

- 外部行为: Client plugin dispose cleanly deactivates and restores Cordis `UiWorkspaceService.openWorkspace` without stacking duplicate retire calls on remount, and switching cases or clicking `+ New session` in one tab no longer archives a blank viewer active in another tab.
- 影响面: `packages/bizsim-pack/src/client/viewer-tabs.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol and Cordis Service proxy lifecycle drift (`openWorkspace` shadow-method identity + cross-tab viewer retirement)
- 选层理由: Real Cordis `TestClient` (`dsh-whole-client.vitest.ts`) exercises true `createShadowMethod` proxies (`UiWorkspaceService`), paired with `cockpit-cases-client.spec.mjs` and `host-workspace.spec.mjs` (`R-046`); static lint alone cannot observe runtime Proxy identity or host agent guards.
- 台阶: 2
- 实际跑了什么: `pnpm build:client`, `cockpit-cases-client.spec.mjs`, `host-workspace.spec.mjs`, `client-modules.spec.mjs`, `defensive-coverage.spec.mjs`, `cockpit-client.spec.mjs`, `cockpit-cases.e2e.mjs`, `cockpit-async-interleaving.spec.mjs`, `pnpm test:client:whole`, `pnpm test:census`, `pnpm verify:fast`.
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`
- 先红检查: Before fixes, `cockpit-cases-client.spec.mjs` failed on disposed proxy guard (`1 !== 0`) and cross-tab candidate exclusion (`true !== false`); `dsh-whole-client.vitest.ts` threw `cannot get required service "workspaces" in inactive context`; `host-workspace.spec.mjs` retired `activeSessions`.
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:page`, `pnpm test:mutants` (deferred to final 26-bug settlement).

## Deviation Register

- none: all changes verified on real DSH Cordis proxy runtime, host workspace tests, and `prove-red`.
