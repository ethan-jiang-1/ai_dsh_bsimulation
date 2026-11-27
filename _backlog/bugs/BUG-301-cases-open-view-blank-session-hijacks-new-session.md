---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-301: Cases 打开已有会话的案件后点「新会话」，新建会话被旧案件劫持

## 症状

在存在多个案件的项目中，用户从左栏「案件 (`Cases`)」点击「打开」查看某个已挂接其他会话的案件（`mode: 'view'`，未在打开的会话中发送消息）后，再点击顶部或工作区栏的「新会话」（期望得到一个未绑定任何案件的全新空会话，右栏 `Brief` 显示「这个会话还没有打开案件」），结果新建的会话却仍然带着刚才浏览的旧案件（如 `case-rich`）的 `CaseProgressDock` 与 `Brief` / `DecisionView`。

实测证据：`runtime/e2e/audit-r3/wave1/journey/J12-no-case-session.png` 与 `runtime/e2e/audit-r3/wave1/journey/report.json`（`J12 no-case-session FAIL`：`no-case state: false`、`no stale brief: false`）。

## 根因

触发链路：`Cases -> 打开`（以 `mode: 'view'` 打开案件）→ `openCase` 调用 `/bizsim/session/enter` 设置了该会话的 `workingDirectory = <oldCase>` → 用户未在此会话发消息，该会话仍保持 `blank === true` 且未归档 → 用户点击「新会话」→ DSH `uiWorkspace.startSession` / `createInWorkspace`（`vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts` `createInWorkspace`）按 `summary.blank && summary.cwd === workspace.path && !archived.includes(id)` 复用工作区内首个未归档空白会话 → **直接复用了刚才那个仍指向旧案件的 viewer 空白会话**。

`packages/bizsim-pack/src/client/surfaces/actions.mjs` 的 `blankWorkspaceMembers` 仅在「再次调用 `openCase(..., { view: true })` 时」清理*此前更早的* viewer 空白会话，并不会阻止 DSH「新会话」复用*当前这一次*尚未归档的 viewer 空白会话。

## 复现

1. 在包含 2 个以上案件（其中 `case-rich` 已挂接任意 `session-*`）的工作区启动 `dsh --profile bizsim`；
2. 点击左侧「案件」→ 点击 `case-rich` 的「打开」（`mode: 'view'`），不发送任何消息；
3. 点击左侧栏顶部「新会话」（或运行 `node probes/e2e/journey.mjs --only J12`）；
4. 打开右侧栏 `BizSim -> 简报` 或查看输入区上方 `CaseProgressDock`：仍显示 `case-rich`，而非「这个会话还没有打开案件」。

## 本该红的检查

`probes/e2e/journey.mjs` (`J12 no-case-session`) 已在真实浏览后尝试通过 `新会话` 验证无案空白态，但因 E2E 探针未在门禁重跑导致合入前未发现；现有 `tests/contracts/` 仅通过 mock 验证 `blankWorkspaceMembers` 传递了旧会话列表，未覆盖「打开 viewer 后直接点 DSH `新会话`」的真实 blank reuse 语义。

## 修复编组

- 编组: solo
- 共同契约: 从「案件」以只读预览方式进入已有案件并离开/新开会话时，DSH「新会话」不得复用绑定在旧 `workingDirectory`（run dir）上的空白 viewer 会话。
- 同组: none

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs :: clicking New session after Cases view open does not reuse run-bound blank viewer`（需与真实 `uiWorkspace.createInWorkspace` / `/bizsim/session/enter` 契约对齐，且 `probes/e2e/journey.mjs` `J12` 实跑变绿）。

## 红绿证据

- 先红: `node probes/e2e/journey.mjs --only J12` -> `FAIL J12 no-case-session — no-case state; no stale brief`
- 后绿: pending fix
- 变异: pending fix

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/actions.mjs`
- `packages/bizsim-pack/src/cockpit/routes.mjs`
- `vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts`
- `probes/e2e/journey.mjs` (`J12`)
