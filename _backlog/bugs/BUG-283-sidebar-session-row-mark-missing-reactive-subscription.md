---
status: 调查中
opened: 2026-11-27
severity: P1
fix: none
---

# BUG-283: 会话建案或绑定后左栏 SessionRowMark 与悬停简报未响应式出现

## 症状

在活跃会话首次通过 H0（`bsim init`）建案并自动绑定，或通过 `/bizsim/session/enter` 绑定案件后：

- 中栏 `SessionHeaderChip`、`CaseProgressDock` 与右侧栏 `BizSim` 简报均已实时出现；
- 但左栏工作区树中该会话行前置的 `SessionRowMark`（小罗盘图标）仍为 `0` 个（不显示），且悬停该行时 `SessionRowHover` 简报摘要也不出现（`rowHoverVisible: false`）。直到触发左栏列表重挂载或新建其他会话重绘后，该历史行才突然显示出 `SessionRowMark`。

## 根因

- **Trigger → Mechanism → Symptom**: `packages/bizsim-pack/src/client/surfaces/ambient.mjs` 中的 `SessionRowMark` 与 `SessionRowHover` 直接在渲染函数内同步调用 `store.mjs` 的 `getCachedProjection(props.sessionId)` 读取 `passiveBySession[sessionId]`，而未通过 `React.useEffect` + `useState` 订阅 `session:<id>` 或 `passiveBySession` 变更通知；同时 `store.mjs` 在 `fetch` 完成更新 `passiveBySession` 时只通知注册在对应 `entry(key).listeners` 上的订阅者，左栏会话行在初始挂载时因 `cached` 尚为 `null` 而返回 `null`，后续投影到达时组件不会收到重渲染触发。
- **Adjacent boundaries**: 按 D5 约束，`SessionRowMark` 与 `SessionRowHover` 仍禁止因渲染大量历史列表行而主动发起 N+1 `/bizsim/projection` 请求风暴，必须继续保持只读缓存消费 + 轻量版本号/事件订阅；普通非 BizSim 会话仍须保持静默返回 `null`。
- **Falsifiable observation**: 若 `SessionRowMark` / `SessionRowHover` 订阅 `passiveBySession` 更新通知后，在真机 H0 建案完成或 `/bizsim/session/enter` 后无需切会话/刷新页面即实时出现在左栏对应会话行，则本根因成立并修复。

## 复现

1. 在隔离 DSH Web GUI 启动新会话（工作区为真实 BizSim 项目）。
2. 通过 H0 完成建案绑定（或运行实时同步脚本绑定案件），不刷新页面、不新建第二条会话。
3. 检查左栏该活跃会话行（`[data-slot="sidebar.session.row.leading"]` / `.bsim-row-mark`）并触发 hover（实机截图证据：`runtime/e2e/audit/wave3/01-live-active-brief-and-ambient.png`、`07-live-sidebar-hover.png`、`runtime/e2e/audit/wave3b/02-h0-bound-ui.png`；对比重绘后才出现的截图 `runtime/e2e/audit/wave3c/02-live-plain-silence.png`）。

## 本该红的检查

- 客户端单测仅验证「有预置缓存条目时 `SessionRowMark` 渲染」，未测「组件先以空缓存挂载，随后同会话投影才落库/回传时能否响应重绘」。

## 修复编组

- 编组: solo
- 不并组: 仅涉及 `store.mjs` 被动缓存发布与 `ambient.mjs` 左侧行槽位订阅。

## 修好判据

- 任意正在打开或刚完成 H0 建案绑定的会话，一旦 `store.mjs` 写入有效投影缓存，左栏当前可见的 `SessionRowMark`（及随后的 `SessionRowHover`）无需重建整棵列表即自动显示；普通非 BizSim 会话仍保持 `null` 且不触发额外请求风暴。
- 永久回归: `tests/contracts/cockpit-surface.spec.mjs` :: `SessionRowMark re-renders reactively when passive cache populates after mount`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`（`SessionRowMark`、`SessionRowHover`）
- `packages/bizsim-pack/src/client/store.mjs`（`getCachedProjection`、`passiveBySession` 通知订阅）
