# Proposal: fix-readonly-viewer-surface-isolation

## Why

Two UX v8 post-landing defects broke the read-only blank historical case viewer boundary (`view-model.mjs` `readonly_viewer` / `readonly_resumable_hitl`):

- **BUG-596**: On read-only historical case viewers without pending HITL, `CaseProgressDock` still rendered a stale `决策工作台` (`ambient.openStudio`) button that navigated `CockpitHub` to `section: 'decision'`, squeezing the wide-screen `DecisionView` (charts, `WhatIfLab`, and write-intent `Ask in chat` cues) into the narrow right sidebar while the composer was locked read-only — violating `openspec/specs/cockpit/ui/spec.md` (`Unified right-sidebar tab is read-only, discoverable, and session-local`, `Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions`, and `Every cockpit string is bilingual and key-complete`).
- **BUG-597**: When a blank read-only historical viewer opened a malformed or still-loading case (e.g., `case-malformed` while `/bizsim/projection` was in flight or returned an error), `QuickstartDock` (and sibling `HeroOptionsEntry` / `ImportFolderEntry`) checked only `view?.data?.run && !view.data.error` instead of `deriveSessionMode`/`sessionCapabilities` + `isViewSession`/`workingDirectory`, rendering the 3 blank-intake concierge cards directly over the read-only locked composer — violating `openspec/specs/cockpit/ui/spec.md` (`Blank Lead Quickstart dock and case document actions stay scoped and draft-only`).

Shared contract: a read-only blank historical case viewer renders strictly the calm read-only handoff banner (opening `brief`, never narrow sidebar `decision` studio or stale `决策工作台` copy) and never mounts blank-intake concierge surfaces (`QuickstartDock`, `HeroOptionsEntry`, `ImportFolderEntry`) even while projection is loading or errored.

## 可观察断言

- 入口: 在安装了 `dsh-bizsim-pack` 的 DSH Web 中从「案件」打开已完成的历史案件或损坏/加载中的案件（只读复盘会话）。
- 看到: 只读操作栏仅提供「打开简报」与「开启全新商业推演」（`<= 2` 按钮，无「决策工作台」），右栏 `CockpitHub` 保持 `简报 | 过程` 分段不嵌入宽屏 `DecisionView`；加载中或报错的只读查看器绝不挂载空白接待台卡片、`HeroOptionsEntry` 或 `ImportFolderEntry`。
- 反例: 恢复 `ambient.mjs`/`cockpit-hub.mjs`/`dictionaries-*-intake.mjs` 或 `quickstart.mjs`/`intake-actions.mjs` 的旧分支；`tests/contracts/dsh-whole-client.vitest.ts` 对应两条回归必红。

## What Changes

- 收敛 `CaseProgressDock` 只读分支：删除 `!vm.legacy` 下调用 `openCockpitTab(..., 'decision')` 的 `ambient.openStudio` 分支，统一打开 `'brief'`（`ambient.openBrief`）。
- 收敛 `CockpitHub`：从 `HUB_SECTIONS` 移除 `'decision'` 并移除 `isReadonlyViewer` 嵌入式 `DecisionView` 分支，任何遗留 `section: 'decision'` 导航一律回落到 `'brief'`。
- 将 `dictionaries-{zh,en}-intake.mjs` 的 `ambient.openStudio` 统一净化为 `决策台` / `Decision Desk`。
- 在 `viewer-lock.mjs` 导出 `isViewSession` 与 `subscribeViewSessions`（并在 `markViewSession` 时通知订阅者），在 `intake-actions.mjs` 新增单一守卫 `canShowBlankIntake` 消费 `deriveSessionMode`/`sessionCapabilities`（含 `workingDirectory`、`isViewSession`、带 `run` 的投影以及只读锁定态 `viewer.composerBlocked`），删除 `QuickstartDock`、`HeroOptionsEntry` 与 `ImportFolderEntry` 三处重复的 ad-hoc `hasBoundRun` 判断。
- 重新构建 `packages/bizsim-pack/client/client.js`，并在 66 插件真实客户端测试 `tests/contracts/dsh-whole-client.vitest.ts` 中新增 BUG-596 与 BUG-597 两条独立回归，同步收敛历史 BUG-549 单测断言。
- 明确不做：不修改只读 `vendor/dsh/`，不改变活跃非空白会话主画布 `conversation.view` 中的 `决策台` 与 `WhatIfLab`，不改变未绑案 `blank_intake` 会话的 3 卡接待台及通用 `composerBlock` 降级行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/viewer-lock.mjs`, `packages/bizsim-pack/src/client/view-model.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs`, `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`, `packages/bizsim-pack/client/client.js`
- Compatibility: 严格符合现有 `cockpit/ui` 契约，不改宿主路由或持久化格式。
- Acceptance: `tests/contracts/dsh-whole-client.vitest.ts` 两条新回归、`tests/contracts/cockpit-{client,intake-concierge,view-model}.spec.mjs` 104/104 通过，且 `BUG-596` 与 `BUG-597` 各自 `pnpm backlog:prove-red` RED → GREEN。

## Decomposition

- source_issue: `BUG-596-readonly-dock-sidebar-studio-branch`
- change_count: 1
- this_change: 1/1
- carried_issues: `BUG-597-quickstart-mounts-over-locked-viewer`
- why_this_many: one contract family (`readonly-viewer-isolation`): blank read-only case viewers enforce one capability matrix across dock, right sidebar, and intake strip; 2 cards, 1 landing.
- not_split_because: both defects stem from surfaces bypassing `view-model.mjs` readonly-viewer boundaries and share the same 66-plugin real-client verification harness.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/{ambient,cockpit-hub,quickstart,intake-actions,viewer-lock}.mjs` + `packages/bizsim-pack/src/client/view-model.mjs`
- seam: ui
- bounded question: How do all composer-dock and right-sidebar surfaces enforce one consistent read-only viewer boundary without narrow sidebar studio embeds or blank-intake leaks during loading/error states?
- adjacent contracts: Active live-case main-canvas `DecisionView`, resumable HITL handoff (`canResumeInChat`), and clean `blank_intake` sessions (including generic model `composerBlock`).
- evidence seam: 66-plugin real DSH Web runtime (`tests/contracts/dsh-whole-client.vitest.ts`) + spec contract suites.
- not in scope: `vendor/dsh`, `BUG-595`, `BUG-598`, `BUG-599`, `BUG-600/601`.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs` (`canShowBlankIntake`) + `packages/bizsim-pack/src/client/surfaces/cockpit-hub.mjs`
- discovery entry: real DSH Web opening finished (`case-whatif`) and malformed (`case-malformed`) cases from `Cases`
- earliest capture layer: `tests/contracts/dsh-whole-client.vitest.ts`
