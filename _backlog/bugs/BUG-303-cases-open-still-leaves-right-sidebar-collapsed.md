---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-303: Cases 点击打开后右侧栏仍保持折叠且停在「开始」引导页（BUG-294 回归）

## 症状

尽管 `BUG-294` 已归档，在真实 DSH Host 中从左侧「案件 (`Cases`)」页面点击案件卡片的「打开」按钮时（无论目标案件是未挂接 `session_id: null`、挂接失效 `sessionId`、还是已挂接会话），虽然主视图关闭 `Cases` 并在对话区下方挂载了 `CaseProgressDock`（显示「打开简报」），但右侧边栏仍保持折叠状态；且即使用户手动点击右上角展开右侧边栏，默认停留的仍是「开始 (`Start`)」引导页而非自动打开的 `BizSim` 简报标签页。

实测证据：`runtime/e2e/audit-r3/wave2/06-after-cases-open-rich.png`、`runtime/e2e/audit-r3/wave2/07-evidence-basis-symlink-preview.png`、`runtime/e2e/audit-r3/wave2/report.json`（`C1.cases-open-3-branches-and-auto-open` 连续 4 次 `rightCockpitText: null`）、以及 `runtime/e2e/audit-r3/wave2b/02-after-open-linked-rich.png`。

## 根因

`packages/bizsim-pack/src/client/surfaces/actions.mjs` 的 `triggerAutoOpenWhenMounted` 订阅 `sidebarRight.mounted`（即 `sessions.onScreen`），且在调用 `sidebarRight.openTab(KIND, { params: { section: 'brief' } })` 之前就调用 `markAutoOpenedSession(sessionId)`。在真实 DSH 宿主（`vendor/dsh/packages/client/ui-sidebar-right/src/client/service.ts` `SidebarRightController.require`）中，`openTab` 同时要求 `this.mounted.getSnapshot()` 已指向目标会话且 `this.adopted.get(sessionId)` 已经挂载；在从 `Cases` 面板切回会话面板的时序窗口内，`mounted` 变更或首次触发时 `adopted` 尚未就绪，导致 `openTab` 无法打开 `BizSim`（或抛错被拒绝）且会话已被标记为已自动打开，不再重试。

## 复现

1. 启动 `dsh --profile bizsim` 并切到包含可用案件（如 `case-unlinked`、`case-rich`）的项目工作区；
2. 点击左侧「案件 (`Cases`)」→ 点击任意案件卡片的「打开」；
3. 观察主画面：右上角右侧边栏仍处于折叠态（`aria-label="打开右侧边栏"`），`CaseProgressDock` 仍显示「打开简报」；手动点开右侧边栏看到的是「开始」引导页，而非 `BizSim` 简报。

## 本该红的检查

`tests/contracts/cockpit-cases-client.spec.mjs` 等前置测试仅用同步伪造的 `sidebarRight.mounted`（调用 `openTab` 不检查 `adopted` 门店是否挂载，也不模拟从 `mainPanel` `Cases` 切回会话的异步 React 挂载时序）验证了 `BUG-294`，因此没在真实宿主拦截该时序缺陷。

## 修复编组

- 编组: solo
- 共同契约: 从 `Cases` 打开任意案件并切入会话后，必须等到右侧边栏可接纳该会话且成功打开 `BizSim` 简报标签页，并在确认打开前不得提前消费一次性自动展开标记。
- 同组: none

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs :: Cases open waits until sidebarRight session surface is adopted before consuming auto-open`（并实机验证 `Cases -> 打开` 对 linked/stale/unlinked 3 分支均自动展开右侧 `BizSim` 简报页）。

## 红绿证据

- 先红: real DSH Host `Cases -> 打开` on `case-unlinked` / `case-stale` / `case-rich` -> right sidebar stays collapsed on `开始` (`rightCockpitText: null`)
- 后绿: pending fix
- 变异: pending fix

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `vendor/dsh/packages/client/ui-sidebar-right/src/client/service.ts`
- `tests/contracts/cockpit-cases-client.spec.mjs`
