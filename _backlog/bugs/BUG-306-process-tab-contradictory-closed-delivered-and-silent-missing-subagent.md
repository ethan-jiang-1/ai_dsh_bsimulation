---
status: 调查中
opened: 2026-11-27
severity: P2
fix: none
---

# BUG-306: Process 页非关闭阶段错标「已关闭并交付」且缺失子会话打开后静默空白

## 症状

在 `ProcessTab` 中发现两处误导与空白体验问题：

1. **未关闭阶段自相矛盾显示「已关闭并交付」**：当一个案件的 `phase` 处于非 `closed`（如 `validated` / `reviewed`）但磁盘上已有 `deliverables/FINAL.md`（例如重跑或手工遗留）时，「已关闭」行左侧点为灰色、右侧状态显示「**待走**」，但中间副标题却显示「**已关闭并交付**」；
2. **点击缺失的子代理会话日志后分屏静默空白**：在 `state.subagents` 列出的某子会话已不在 `$DSH_HOME/sessions/` 时，点击 `ProcessTab` 的「查看子会话 (`<role>`)」按钮会分屏打开 `dsh-resource://subagentchat/session/...`，界面除底部提示「一次性子智能体记录 — 一次性任务不支持后续消息，可在这里查看完整执行记录」外，对话内容区域**整片空白且没有任何找不到/无法加载记录的提示**。

实测证据：`runtime/e2e/audit-r3/wave2b/05-stress-process-blocked-truncated-subagents.png` 与 `runtime/e2e/audit-r3/wave2b/07-subagent-missing-chat.png`。

## 根因

1. `packages/bizsim-pack/src/cockpit/process.mjs` 在构造 `closed` 阶段摘要（`summary`）时仅判定 `finalPresent` 是否为真，未联动检查 `state.phase === 'closed'`；
2. `packages/bizsim-pack/src/client/surfaces/process.mjs` 在渲染子代理跳转按钮前及跳转后均未校验目标子会话在宿主中是否可读，直接把任意 `subagents[].sessionId` 交给 DSH `dsh-resource://subagentchat/session/<id>`，后者在会话缺失时只显示空白与一次性说明条。

## 复现

1. 打开 `phase: 'validated'` 且存在 `deliverables/FINAL.md` 的案件，切到 `BizSim -> 过程` 查看最后一行「已关闭」；
2. 在 `state.subagents` 中配置一个磁盘不存在的 `sessionId`，点击「查看子会话 (`validator`)」，观察右侧分屏。

## 本该红的检查

`tests/lib/cockpit/cockpit-process.spec.mjs` 未测试「`phase !== 'closed'` 且存在 `FINAL.md`」时的 `closed` 阶段摘要语义，且 `BUG-297` 回归测试未覆盖 `subagents` 目标会话不存在或已清理时的 UI 降级反馈。

## 修复编组

- 编组: solo
- 共同契约: `ProcessTab` 的阶段摘要必须与阶段状态（`pending` vs `done`）语义一致，且无效或缺失的子代理对话记录需给出明确的不可用反馈（禁止静默打开空白分屏）。
- 同组: none

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs :: unclosed phase never claims closedDelivered summary and missing subagent session surfaces clear unavailable state`

## 红绿证据

- 先红: real DSH Host `ProcessTab` on `phase: 'validated'` with `FINAL.md` + missing subagent id -> renders `已关闭并交付` alongside `待走` and opens empty subagent split pane
- 后绿: pending fix
- 变异: pending fix

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.mjs`
- `packages/bizsim-pack/src/client/surfaces/process.mjs`
- `tests/lib/cockpit/cockpit-process.spec.mjs`
