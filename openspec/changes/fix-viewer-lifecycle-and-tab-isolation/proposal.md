# Proposal: fix-viewer-lifecycle-and-tab-isolation

## Why

1. `BUG-557`: `wrapUiWorkspace` (`surfaces/actions.mjs`) checks `uiWorkspace.openWorkspace === wrappedOpenWorkspace` on dispose. On real DSH Cordis `Service` proxies (`UiWorkspaceService`), every property read returns a newly allocated `createShadowMethod` wrapper, so equality is always `false`. Dispose deletes `__bizsimViewerGuard` without removing the wrapper, and remounting adds a stacked duplicate wrapper that calls `retireWorkspaceViewers` multiple times.
2. `BUG-563`: In concurrent multi-tab usage, Tab B calling `openCase` or `+ New session` includes Tab A's actively viewed read-only blank viewer in `blankWorkspaceMembers` `candidates`, and `host/workspace.mjs` (`retirePriorViewers`) archives it unconditionally, evicting Tab A onto an empty workspace selection screen.

## 可观察断言

- 入口: DSH 客户端 `UiWorkspaceService`（打开案件查看器、多标签切换、点击新建会话及插件重载/dispose）。
- 看到: 插件卸载并重挂后只安装一层 `openWorkspace` 守卫；Tab B 打开其他案件或新建会话时不驱逐 Tab A 正在主视图查看的只读查看器，同时单标签切走后的孤儿空白查看器仍正常退场。
- 反例: 若继续在 Cordis Proxy 上用 `===` 还原方法或未排除跨标签活跃查看器/`retainedBy.mainView > 0` 与宿主 `activeSessions`/`running` agent，则 remount 后触发多次 retire，且 Tab B 会把 Tab A 踢回空页面。

## What Changes

- Replace proxy-sensitive `===` teardown in `wrapUiWorkspace` (`surfaces/actions.mjs`) with prototype-aware restore + shared mutable guard state (`__bizsimViewerGuard.active`) that deactivates on dispose and reactivates in-place without stacking.
- Add lightweight cross-tab active-viewer tracking (`src/client/viewer-tabs.mjs`) synchronized on `sessions.list`, `activateCaseSession`, `dispose`, and `pagehide`/`beforeunload`, excluding external `retainedBy.mainView > 0` and other tabs' active viewers in `blankWorkspaceMembers`, and passing `activeSessions` in `POST /bizsim/session/enter`.
- Forward `activeSessions` through `sessionEnterRoute` (`cockpit/routes.mjs`) and guard `retirePriorViewers` (`host/workspace.mjs`) against retiring sessions in `activeSessions` or with `agents.get(id)?.status === 'running'`.
- 明确不做：不修改 `vendor/dsh/`（strictly read-only），不新增 HTTP 路由或新增 `fetch` 调用点，不关闭单标签离场后的孤儿空白查看器退场回收。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/viewer-tabs.mjs`, `packages/bizsim-pack/src/client/README.md`, `packages/bizsim-pack/src/host/workspace.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/client/client.js`.
- Compatibility: additive optional `activeSessions` JSON body field on `POST /bizsim/session/enter`.
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/contracts/client-modules.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`.

## Decomposition

- source_issue: `BUG-557-viewer-reuse-guard-proxy-identity-leak-on-dispose`
- change_count: 1
- this_change: fix-viewer-lifecycle-and-tab-isolation
- carried_issues: `BUG-563-multitab-viewer-retire-evicts-active-tab-to-empty-screen`
- why_this_many: Both bugs govern the same read-only viewer lifecycle guard (`installViewerReuseGuard` / `blankWorkspaceMembers` -> `POST /bizsim/session/enter` -> `retirePriorViewers`) under `cockpit/ui` viewer isolation and Cordis dispose invariants.
- not_split_because: Both share `surfaces/actions.mjs` viewer lifecycle installation/teardown and test verification on DSH Cordis runtime + `openCase`/`openWorkspace`.
- landing_order: 1) RED tests in `dsh-whole-client.vitest.ts`, `cockpit-cases-client.spec.mjs`, `host-workspace.spec.mjs`; 2) implement `viewer-tabs.mjs`, `surfaces/actions.mjs`, `host/workspace.mjs`, `cockpit/routes.mjs` + rebuild `client.js`; 3) verify GREEN, prove-red x2, independent subagent review, archive.

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/actions.mjs` & `packages/bizsim-pack/src/host/workspace.mjs`
- seam: protocol
- bounded question: How does BizSim cleanly dispose/remount its `UiWorkspaceService.openWorkspace` reuse guard on Cordis proxies and prevent one tab/session transition from archiving a blank viewer actively open in another tab without breaking single-tab orphan viewer retirement?
- adjacent contracts: `cockpit/ui::Case session binding, viewer retirement, and new-case entry stay isolated`, `cockpit/ui::Client plugin activates safely on strict Cordis contexts and cleans up on dispose`
- evidence seam: real Cordis `TestClient` lifecycle (`dsh-whole-client.vitest.ts`), client contract suite (`cockpit-cases-client.spec.mjs`), and host workspace unit suite (`host-workspace.spec.mjs`)
- not in scope: changes to `vendor/dsh`, new host HTTP routes, or changes to `state.json` ownership rules
- triggered policies: openspec/policies/simple-reliable-control.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/changes/fix-viewer-lifecycle-and-tab-isolation`
- discovery entry: `_backlog/bugs/BUG-557-viewer-reuse-guard-proxy-identity-leak-on-dispose.md`
- earliest capture layer: `tests/contracts/cockpit-cases-client.spec.mjs` + `tests/contracts/dsh-whole-client.vitest.ts` + `tests/lib/host/host-workspace.spec.mjs`
