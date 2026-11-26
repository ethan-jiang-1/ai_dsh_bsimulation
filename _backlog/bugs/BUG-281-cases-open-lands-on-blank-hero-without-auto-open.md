---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-281: 从 Cases 打开案件落入空白 Hero 且未触发顶栏、决策页与右栏自动展开

## 症状

在 `Cases` 左栏视图中对任一已有案件（例如 `case-rich` 或 `case-nogo`）点击「打开」（`打开` / `Open`）后，页面未打开为可交互的已绑定会话：

1. 中栏停留在 DSH 空白 `hero` 阶段（`summaryBlank === true`），顶部工作区胶囊仍显示「选择工作区」，输入区提示「选择一个工作区开始」且处于不可输入/待选状态；左栏该新会话被归入「未分组 → 新会话」而非目标项目工作区。
2. 因处于 `hero` 阶段，宿主未挂载 `conversation.session.header.utilities`（顶栏 `SessionHeaderChip`）、`conversation.input.dock`（`CaseProgressDock`）与 `conversation.view`（「决策」标签页）。
3. 右侧栏停留在 DSH「开始」引导页（`开始`），**`BizSim` 标签页不会一次性自动展开**；只有用户手动点击右上角切换或发送一条真实消息退出 `hero` 阶段后，上述槽位才出现。

## 根因

- **Trigger → Mechanism → Symptom**: `surfaces/cases.mjs` 点击「打开」时调用 `surfaces/actions.mjs` 的 `openCase(ctx, workspaceId, runPath, { view: true, workspacePath })`。`openCase` 先通过 `sessions.create({ cwd: workspacePath, agentPreset: 'lead' })` 创建一个零回合的空白草稿会话，随后调用 `POST /bizsim/session/enter`（`mode: 'view'`）将工作目录改为 `<project>/runs/<slug>` 并以 `uiWorkspace.openSession(sessionId)` 打开。由于该会话 `summaryBlank === true` 且没有任何历史消息，DSH 宿主 `ConversationMainPanel` 将其渲染在 `hero` 阶段；工作区选择仍停在空白草稿态，而 `conversation.session.header.utilities` 与 `conversation.view` 仅在非 `hero` 会话阶段挂载，导致挂载于 `SessionHeaderChip` 内的 `useOneShotAutoOpen`（`surfaces/ambient.mjs`）从不执行。
- **Adjacent boundaries**: 通过 `New simulation`（`uiWorkspace.startSession(..., { agentPreset: 'lead' })`）发起新会话、以及点击左栏已有带历史消息的会话行必须继续按 D145 / 原生工作流工作；`Cases` 「打开」也必须延续不篡改既有案件 `state.session_id`（`view` 模式语义）的约束。
- **Falsifiable observation**: 若从 `Cases` 打开案件后工作区栏直接显示目标项目、出现 `SessionHeaderChip` 与「决策」视图、且右侧栏首次自动切换到 `BizSim` 简报标签页，则本因被修复或证伪。

## 复现

1. 启动隔离 DSH Web GUI（`DSH_HOME=runtime/harness-home tools/dev/gui.sh`），保证工作区中存在至少 1 个可读案件（如 `case-rich`）。
2. 在左侧主导航点击「案件」（`Cases`），在列表中任意案件卡片上点击「打开」。
3. 观察中栏、左栏与右侧栏（实机复现截图：`runtime/e2e/audit/wave2/03-case-rich-brief-dark.png`、`runtime/e2e/audit/wave2/09-case-nogo-brief.png`）。

## 本该红的检查

- 缺失面向真实 DSH 宿主交互链路的 E2E 断言：`tests/contracts/cockpit-shell.spec.mjs` / `tests/contracts/cockpit-client.spec.mjs` 仅以 mock 上下文断言 `openCase` 调用参数与 `/bizsim/session/enter` HTTP 响应，未在真实 `ConversationMainPanel` DOM 中断言打开后是否离开 `hero` 阶段、挂载 `SessionHeaderChip` 并触发右栏展开；`probes/e2e/journey.mjs` 也已因旧四 Tab 选择器失效而未跑通。

## 修复编组

- 编组: solo
- 不并组: `BUG-282`（服务端单案启发式误投影）与 `BUG-284`（`CaseDetailPane` 预览 key 选择）属于不同契约边界。

## 修好判据

- 从 `Cases` 点击「打开」后：不再落入「未分组 / 选择工作区」空白 `hero`；顶栏 `SessionHeaderChip`、左栏归属工作区、「决策」视图及右栏 `BizSim` 首次自动展开均正常就绪，且不篡改原案件 `state.session_id`。
- 永久回归: `probes/e2e/journey.mjs` :: `openCase from Cases mounts active view and triggers one-shot right sidebar auto-open`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`（`openCase`）
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`SessionHeaderChip` / `useOneShotAutoOpen`）
- `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`Cases` `openItem`）
- `vendor/dsh/packages/client/ui-conversation/src/client/skeleton/ConversationMainPanel.tsx`（参照宿主 `hero` 阶段边界，不改动 vendor）
