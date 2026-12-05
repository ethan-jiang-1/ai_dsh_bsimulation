---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-573: useCases 写入 passiveBySession 丢弃结论推荐且刷新永不更新，侧栏会话悬浮态长期过时

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions"）规定左侧栏会话行标记（`SessionRowMark`）与悬浮卡（`SessionRowHover`）通过被动投影缓存实时反映案件状态。
- **实际观察**（核对 `packages/bizsim-pack/src/client/store.mjs:369-377` 与 `surfaces/ambient.mjs:250-269` 并用双轮刷新脚本验证）：
  1. **丢弃结论推荐（`recommendation`）**：`POST /bizsim/cases` 已返回每个案件的 `run.recommendation`（如 `conditional_go`），但 `useCases` 写入 `passiveBySession[run.sessionId]` 时仅存了 `{ run, readiness, ask }`，完全丢弃 `recommendation`。导致鼠标悬停左侧栏未打开过的会话行（`SessionRowHover`）只能看到就绪度（`有已记录的缺口`）而非决策结论（`有条件进入`），与已打开会话的悬浮卡片显示不一致。
  2. **刷新永不更新（永久陈旧）**：第 372 行使用 `&& !passiveBySession[run.sessionId]` 守卫，一旦某个会话被首次写入（包括曾处于空白无案件态被标为 `{ data: null, noCase: true }`，或早期处于 `not_ready` / `frame_run`），此后无论用户点击多少次 `Cases` 刷新、案件已推进到 `ready` / `go` / 新建案件绑定，`passiveBySession[run.sessionId]` 都**永远不会更新**，左侧栏行标记与悬浮态永久停留在过期状态直至手动打开该会话。

## 根因

- **Trigger**：用户打开/刷新 `Cases` 列表（调用 `useCases`），而某些会话此前已被记录在 `passiveBySession` 中（如新建空白会话 `noCase: true`，或案件在后台推进了阶段/结论）。
- **Mechanism**：`store.mjs`（`useCases`）在回填 `passiveBySession[run.sessionId]` 时未携带 `brief.call.recommendation`（仅对 `ready`/`ready_with_gaps` 且非 `legacy` 案件），且以 `!passiveBySession[run.sessionId]` 粗暴跳过已有缓存项，未区分「完整投影缓存」与「`noCase` / 早期种子缓存」。
- **Boundary**：已由 `/bizsim/projection` 加载的完整投影缓存不应被较粗的 `useCases` 行降级覆盖；非 BizSim 会话仍须保持 `noCase: true` 不渲染标记。
- **Falsifier**：
  1. 第一轮 `useCases` 写入 `sess-1` 为 `not_ready` / `frame_run`，第二轮刷新 `sess-1` 为 `ready` / `go` / `pending: null`：修复前 `getCachedProjection('sess-1')` 仍停留在 `not_ready` / `frame_run`；修复后同步更新并通知 `SessionRowMark` / `SessionRowHover` 重渲染。
  2. 首次写入 `case-rich`（`ready_with_gaps` + `conditional_go`）后渲染 `SessionRowHover`：修复前显示 `有已记录的缺口`，修复后显示 `有条件进入`。

## 复现

1. 用 Node 调用 `useCases` 对同一 `sess-1` 连续两次加载 `/bizsim/cases`：
   - 第 1 次：`{ ready: 'not_ready', pending: 'frame_run', recommendation: null }`
   - 第 2 次：`{ ready: 'ready', pending: null, recommendation: 'go' }`
2. 检查 `getCachedProjection('sess-1')`：仍为 `{"noCase":false,"data":{"run":{"id":"..."},"readiness":{"state":"not_ready"},"ask":{"hitl":{"type":"frame_run"}}}}`（既未更新阶段也无 `recommendation`）。
3. 对 `case-rich`（`ready: 'ready_with_gaps', recommendation: 'conditional_go'`）首次填充后渲染 `SessionRowHover`，仅输出 `BizSim: case-rich 有已记录的缺口` 而非 `有条件进入`。

## 本该红的检查

- **断言缺口**：`tests/contracts/cockpit-surface.spec.mjs` 仅测试了首次从空缓存到填充的一次性通知，未测试二次刷新更新、`noCase -> bound` 跃迁以及 `recommendation` 保真。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract
- 同组: none

## 修好判据

- 永久回归: 待定（`useCases` 对 `passiveBySession` 携带合法就绪案件的 `recommendation`，并在刷新时更新 `noCase` 与种子缓存项而不降级完整投影）

## 红绿证据

- 先红: 待补
- 后绿: 待补
- 变异: 待补

## 修复关联

- `packages/bizsim-pack/src/client/store.mjs`
- `packages/bizsim-pack/src/client/surfaces/ambient.mjs`
