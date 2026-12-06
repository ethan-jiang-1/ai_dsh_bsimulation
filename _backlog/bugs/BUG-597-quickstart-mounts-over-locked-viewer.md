---
status: 修就绪
opened: 2026-12-06
severity: P1
fix: none
family: readonly-viewer-isolation
---

# BUG-597: 损坏案件与加载中的只读会话仍显示空白接待台卡片并覆盖锁定输入框

## 症状

违反 [openspec/specs/cockpit/ui/spec.md](../../openspec/specs/cockpit/ui/spec.md) `Requirement: Blank Lead Quickstart dock and case document actions stay scoped and draft-only`：
> "the intake dock renders only on blank Lead sessions without a bound case"

在真实 DSH Web 页面中从「案件」打开 `assessment/DECISION.json` 损坏（或处于 `/bizsim/projection` 加载/报错态）的只读历史案件（如 `case-malformed`）时：
- 预期：该会话已经绑定至 `case-malformed` 且输入框被 `installReadOnlyViewerComposerLock` 锁定为只读复盘模式，不应渲染面向全新空白会话的 3 张接待台卡片（「提交计划书 / 资料包」、「只有一个商业想法」、「1 分钟看完整示例」）。
- 实际：`.bsim-intake-strip`（3 张空白引导卡片）与锁定提示「当前为历史案件只读复盘模式；如需继续决策或开始新推演，请使用上方复盘操作栏。」同时渲染在输入框上方（实测截图可见上方既无只读操作栏、又出现空白引导卡片，点击「只有一个商业想法」或「1 分钟看完整示例」会尝试向只读锁定输入框写入草稿或发起提交）。

## 根因

- **Trigger**：用户打开一个绑定到案件的只读空白会话（`session.blank === true`，`workingDirectory` 已指向某 `runs/case-*` 或已被 `markViewSession` 标记），且 `/bizsim/projection` 尚在加载中、返回错误或返回降级错误态。
- **Mechanism**：[packages/bizsim-pack/src/client/surfaces/quickstart.mjs](../../packages/bizsim-pack/src/client/surfaces/quickstart.mjs) 中 `QuickstartDock` 仅用 `hasBoundRun = Boolean(view && view.data && view.data.run && !view.data.error)` 判断是否挂载，而**未**使用 [view-model.mjs](../../packages/bizsim-pack/src/client/view-model.mjs) 的 `deriveSessionMode` / `capabilities.showIntakeStrip`（或 `composerBlock`、`isRunBoundWorkingDir`、`viewSessions`）。因此在投影尚未就绪或 `view.data.error` 为真时，`QuickstartDock` 误判为空白引导态，与 `installReadOnlyViewerComposerLock` 产生竞态/错配。
- **Boundary**：真正的 `blank_intake`（`blank === true` 且未绑定案件、未进入只读预览、未 `composerBlock`）Lead 会话必须正常显示 3 张接待台卡片与 `default-workspace` 提示；普通非 BizSim 空白会话仍保持静默或只读工作区提示。
- **Falsifier**：在 `session.blank === true` 且 `projectionValues.workingDirectory = '/ws/runs/case-malformed'`（或 `view.loading === true` / `view.data.error`）下渲染 `QuickstartDock`，若返回非 `null` DOM，即证实缺陷仍存在。

## 复现

1. 在包含 `case-malformed`（`assessment/DECISION.json` 为截断 JSON `{"call":`）的工作区启动 DSH Web。
2. 打开「案件」并点击 `case-malformed` 的「打开」。
3. 观察对话页中央：`QuickstartDock` 的 3 张引导卡片（「商业推演幕僚接待台 / 提交计划书 / 只有一个商业想法 / 1 分钟看完整示例」）渲染在已显示「当前为历史案件只读复盘模式」的锁定输入框正上方，且此时右侧投影尚在加载骨架态。

## 本该红的检查

- **缺失面（断言 / 空间）**：`tests/contracts/cockpit-intake-concierge.spec.mjs` 测试了 `hasBoundRun` 为真时 `QuickstartDock` 隐藏，但未测试「`session.blank === true` + `workingDirectory` 已绑至 `runs/...`（或 `composerBlock` 已锁定 / `projection` 尚在 `loading` 或 `error`）」这一真实只读开案过渡态。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-596-readonly-dock-sidebar-studio-branch
- 同组: BUG-596-readonly-dock-sidebar-studio-branch
- 不并组: 与 BUG-595（CSS 级联）、BUG-598（Cases 工作区标签）、BUG-599（H0 商业标题）、BUG-600/601（E2E 探针）分属不同契约家族。
- rejected 检查: R-038（保留 DSH 原生 composer，仅通过 `deriveSessionMode`/`sessionCapabilities` 守卫 `QuickstartDock` 与同族 `HeroOptionsEntry`/`ImportFolderEntry`）、R-043、R-046。

## 修好判据

- 永久回归: tests/contracts/dsh-whole-client.vitest.ts :: QuickstartDock and sibling intake controls stay hidden on run-bound readonly viewers while projection is loading or errored
- Boundary：真正未绑案的 `blank_intake` Lead 会话正常渲染 `QuickstartDock` 三卡、`HeroOptionsEntry`、`ImportFolderEntry` 与 `default-workspace` 切换提示（含通用 `composerBlock` 下的 demo 降级）。

## 红绿证据

<!-- 已落修时补齐 -->

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`
- `packages/bizsim-pack/src/client/view-model.mjs`
- `tests/contracts/cockpit-intake-concierge.spec.mjs`
