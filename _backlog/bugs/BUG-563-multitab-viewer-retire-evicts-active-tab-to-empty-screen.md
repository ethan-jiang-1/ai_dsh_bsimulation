---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-563: 多标签页并发打开案件或新建会话时，retirePriorViewers 误归档另一标签正在浏览的只读会话并将其踢回空白选区页

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Case session binding, viewer retirement, and new-case entry stay isolated"）规定临时只读查看器的退场清理不得干扰正在浏览的活跃会话。
- **实际观察**（真实 Chromium 多标签页访问 `http://127.0.0.1:3132` 隔离 dev GUI）：
  1. 在浏览器标签页 A 打开 `案件` → 点击 `case-c2-e2e`（或 `case-rich`）的 `打开`，进入只读查看器，右侧 `BizSim Cockpit` 正常展示决策简报。
  2. 在同一工作区的标签页 B 打开任意案件或点击 `新会话`。
  3. 标签页 B 触发 `POST /bizsim/session/enter`（`mode: 'view'` 或 `mode: 'retire'`）清理历史空白查看器，宿主将标签页 A 正在浏览的空白查看器会话一并归档并通过 WebSocket 推送 `archivedSessionIds`。
  4. 标签页 A 瞬间被强行踢出正在阅读的案件，整个页面跳变为**「选择工作区 / BizSim Lead / 选择一个工作区开始」空状态**（输入框禁用、右侧栏消失、正在看的简报直接丢失）。

## 根因

- **Trigger**：同一工作区下存在两个以上并行打开的浏览器标签页/窗口，标签页 A 正在浏览某个空白只读案件查看器，标签页 B 打开案件或触发新建会话。
- **Mechanism**：客户端 `surfaces/actions.mjs`（`blankWorkspaceMembers`）把同一工作区内除 `keepId` 外的所有未归档空白运行绑定会话都列入 `candidates`，**未排除 `retainedBy.mainView > 0`（正在主视图展示的活跃会话）**；宿主 `host/workspace.mjs`（`retirePriorViewers`）同样无条件归档传入的所有空白只读绑定候选会话，未检查该会话当前是否存在活跃前端连接/订阅者，导致跨标签页误杀正在阅读的会话。
- **Boundary**：单标签页切走后的闲置孤儿空白查看器仍必须在下次打开案件或点击「新会话」时被正确退场归档，防止 DSH 空白复用劫持「新会话」；拥有对话轮次或归属 `state.json` 的会话继续保持不被退场。
- **Falsifier**：在真实 dev GUI 同时打开 Tab A 和 Tab B：Tab A 打开 `case-c2-e2e` 查看简报，随后 Tab B 打开 `case-rich` 或新建会话；修复前 Tab A 在收到 WS `archived` 推送后被踢到「选择一个工作区开始」；修复后 Tab A 保持在 `case-c2-e2e` 简报视图不被驱逐。

## 复现

1. 启动隔离 dev GUI：`bash tools/dev/gui.sh --json`。
2. 在 Chromium 中打开两个标签页（Tab A 与 Tab B）访问同一 dev GUI URL。
3. 在 Tab A 进入 `案件` → 点击 `case-c2-e2e` 的 `打开`，确认右侧栏加载 `case-c2-e2e` 简报且 `bsim-dock--readonly` 显示。
4. 在 Tab B 进入 `案件` → 点击 `case-rich` 的 `打开`（或点击左侧栏 `新会话`）。
5. 切回 Tab A 观察：WS 推送 `{"type":"archived","archivedSessionIds":[...]}` 包含 Tab A 的会话 ID，Tab A 立刻丢失 `BizSim Cockpit` 与简报并退化为「选择工作区 / 选择一个工作区开始」禁用界面。

## 本该红的检查

- **空间缺口**：现有 `tests/lib/cockpit/cockpit-cases.e2e.mjs` 与 `tests/contracts/cockpit-cases-client.spec.mjs` 仅模拟单标签页顺序打开场景，从未验证并发多标签页（存在其他 `retainedBy.mainView > 0` 或活跃前端订阅的查看器）时 `retirePriorViewers` 的边界。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（`blankWorkspaceMembers` 与 `retirePriorViewers` 排除正在活跃展示/订阅中的查看器会话，多标签页互不驱逐）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `packages/bizsim-pack/src/host/workspace.mjs`
