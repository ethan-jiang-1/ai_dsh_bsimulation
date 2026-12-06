# Tasks

## 1. Readonly viewer & intake isolation fixes (BUG-596, BUG-597)

- [x] 1.1 Write red regression test for BUG-596 (`tests/contracts/dsh-whole-client.vitest.ts :: readonly case viewer dock opens brief instead of sidebar studio and avoids stale 决策工作台 copy`) and confirm RED (`expected '决策工作台' to be '决策台'`).
- [x] 1.2 Write red regression test for BUG-597 (`tests/contracts/dsh-whole-client.vitest.ts :: QuickstartDock and sibling intake controls stay hidden on run-bound readonly viewers while projection is loading or errored`) and confirm RED (`expected <section class="bsim-intake-strip"> to be null`).
- [x] 1.3 Land BUG-596 fix across `ambient.mjs`, `cockpit-hub.mjs`, and `dictionaries-{zh,en}-intake.mjs`, and align legacy BUG-549 assertions in `cockpit-client.spec.mjs` and `cockpit-intake-concierge.spec.mjs`.
- [x] 1.4 Land BUG-597 fix by introducing single-owner `canShowBlankIntake` (`intake-actions.mjs`) backed by `deriveSessionMode`/`sessionCapabilities` (`view-model.mjs`) and reactive `isViewSession`/`subscribeViewSessions` (`viewer-lock.mjs`), wiring `QuickstartDock`, `HeroOptionsEntry`, and `ImportFolderEntry`, and rebuilding `packages/bizsim-pack/client/client.js`.
- [x] 1.5 Record per-symptom reverse-patch red→green evidence on `BUG-596` and `BUG-597`.

## 2. Sighting

- [x] 2.1 Real entry: 66-plugin real DSH Web runtime (`TestClient.start` + real `SessionInputShell` + real `ui-primitives`) verifies readonly dock opens `brief`, `CockpitHub` never embeds `.bsim-studio`, and `QuickstartDock`/`HeroOptionsEntry`/`ImportFolderEntry` stay null on loading/errored readonly viewers while rendering cleanly on unbound `blank_intake` sessions.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-596-readonly-dock-sidebar-studio-branch` and `pnpm backlog:prove-red BUG-597-quickstart-mounts-over-locked-viewer` each apply their minimal reverse patch in a throwaway worktree, observe RED, and then observe GREEN on HEAD.

## Delivery Record

- 外部行为: 只读历史案件操作栏改为打开「简报」（移除旧词「决策工作台」与窄右栏嵌入宽屏 `DecisionView`），且所有空白接待台入口（`QuickstartDock`、`HeroOptionsEntry`、`ImportFolderEntry`）在只读绑案会话加载中或投影报错时保持完全隐藏。
- 影响面: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/view-model.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/client/client.js`, `tests/contracts/dsh-whole-client.vitest.ts`, `tests/contracts/cockpit-client.spec.mjs`, `tests/contracts/cockpit-intake-concierge.spec.mjs`, `_backlog/bugs/BUG-596-readonly-dock-sidebar-studio-branch.md`, `_backlog/bugs/BUG-597-quickstart-mounts-over-locked-viewer.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: client UI readonly-viewer capability bypass (sidebar studio embed + intake strip mount over locked composer during loading/error states)
- 选层理由: 66 插件真实客户端测试（`dsh-whole-client.vitest.ts`）同时挂载真实 `SessionInputShell`、`ui-primitives`、`CaseProgressDock`、`CockpitHub` 与三处 intake 组件，能直接观测跨组件状态隔离与字典渲染，且无浏览器进程开销。
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-intake-concierge.spec.mjs tests/contracts/cockpit-view-model.spec.mjs`, `vendor/dsh/node_modules/.bin/vitest run --config checks/test/whole-client.vitest.config.ts -t "readonly case viewer dock opens brief|QuickstartDock and sibling intake controls stay hidden" tests/contracts/dsh-whole-client.vitest.ts`, `pnpm backlog:prove-red BUG-596-readonly-dock-sidebar-studio-branch`, `pnpm backlog:prove-red BUG-597-quickstart-mounts-over-locked-viewer`, `pnpm verify:fast`
- 证据坐标: `tests/contracts/dsh-whole-client.vitest.ts :: readonly case viewer dock opens brief instead of sidebar studio and avoids stale 决策工作台 copy`, `tests/contracts/dsh-whole-client.vitest.ts :: QuickstartDock and sibling intake controls stay hidden on run-bound readonly viewers while projection is loading or errored`
- 先红检查: BUG-596 先红报 `expected '决策工作台' to be '决策台'`，修复后 1/1 pass；BUG-597 先红报 `expected <section class="bsim-intake-strip"> to be null`，修复后 1/1 pass。
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants`, `pnpm test:page`, `pnpm verify`（将在本批全部缺陷修复完成后统一跑全量门禁与基线结算）

## Deviation Register

- none: landed as planned
