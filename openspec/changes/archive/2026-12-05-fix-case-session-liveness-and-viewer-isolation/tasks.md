# Tasks

## 1. Case-session isolation, liveness parity, and viewer composer lock

- [x] 1.1 Write 5 failing RED regressions (`BUG-574`, `BUG-583`, `BUG-591`, `BUG-592`, `BUG-593`) in `tests/contracts/cockpit-cases-client.spec.mjs` and verify all 5 fail before implementation
- [x] 1.2 Add `enterSession(..., { mode: 'reset' })` in `packages/bizsim-pack/src/host/workspace.mjs` + test in `tests/lib/host/host-workspace.spec.mjs`
- [x] 1.3 Export `currentTabViewer` & self-viewer retirement in `viewer-tabs.mjs`, shared `isLinkedSessionLive`/`sessionLivenessOf` in `cases.mjs`, `openGeneration` + `resetLandedSessionIfNeeded` + `installReadOnlyViewerComposerLock` + `resumePendingCaseInChat` in `surfaces/actions.mjs`
- [x] 1.4 Update `surfaces/cases.mjs`, `surfaces/ambient.mjs`, `surfaces/brief.mjs`, `surfaces/decision-studio.mjs`, `helpers.mjs`, `registration.mjs`, and `dictionaries-{zh,en}.mjs`; rebuild `packages/bizsim-pack/client/client.js`

## 2. Sighting

- [x] 2.1 Real entry: `Cases`, `CaseProgressDock`, `Brief`, `DecisionView`, and `UiWorkspace.openWorkspace` enforce session isolation, liveness tags (`cases.sessionStale`), DSH `conversation.blocks` composer lock, and `viewer.resumePendingInChat` draft recovery
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` for each of `BUG-574`, `BUG-583`, `BUG-591`, `BUG-592`, `BUG-593` proves RED with its reverse patch applied and GREEN cleanly at HEAD

## Delivery Record

- 外部行为: 只读历史查看器原生输入栏锁定、`Cases` 死链会话显式标为「会话已失效」、待决 HITL 查看器提供预填新建对话恢复入口、并发点击打开按最新 generation 激活、从只读查看器开启新推演始终回到项目根目录
- 影响面: `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/client/viewer-tabs.mjs`, `packages/bizsim-pack/src/client/cases.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/registration.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/decision-studio.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client session reuse race / composer block lifecycle / liveness tag skew
- 选层理由: `tests/contracts/cockpit-cases-client.spec.mjs` 与 `tests/contracts/dsh-whole-client.vitest.ts`（真实 66-plugin DSH runtime + `TestClient.start`）能捕获 Cordis Proxy teardown、`openWorkspace` reuse 顺序与 `/runs/` 静态扫描；纯函数测试看不到 `registration` / `UiWorkspace` / `ComposerBlocks` 组装契约
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `tests/contracts/{cockpit-cases-client,cockpit-client,cockpit-documents,dsh-client-contracts}.spec.mjs` + `tests/lib/host/host-workspace.spec.mjs` (134/134 pass), `pnpm test:bilingual`, `pnpm test:client:whole` (3/3 pass), `pnpm backlog:prove-red` x5
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-574`, `BUG-583`, `BUG-591`, `BUG-592`, `BUG-593`), `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-(574|583|591|592|593)" tests/contracts/cockpit-cases-client.spec.mjs` -> 0/5 pass (all 5 failed RED)
- 未执行的检查: none

## Deviation Register

- none: contract-conforming fix cluster within `cockpit/ui`, `host/workspace`, and `R-020`/`R-037`/`R-038`/`R-041`
