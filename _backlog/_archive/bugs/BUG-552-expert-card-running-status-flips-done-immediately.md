---
status: 已修
opened: 2026-12-05
severity: P0
fix: fix-expert-room-host-contracts
family: expert-room-host-contract
review: agent
reviewed: 2026-12-05
reviewer: subagent:e5f32a84-96e8-4cb2-8063-75474c18522d
review_note: backlog:prove-red BUG-552-expert-card-running-status-flips-done-immediately RED then GREEN; reviewed by subagent:e5f32a84-96e8-4cb2-8063-75474c18522d PASS (2026-12-05-fix-expert-room-host-contracts)
---

# BUG-552: Live Expert Room 后台专家子代理刚启动即误标为已完成（未订阅 useSessionStatus）

## 症状

- **契约要求**：`openspec/specs/cockpit/ui/spec.md`（"Live Expert Room renders role-specific subagent tool views"）与 `docs/architecture/cockpit.md` 规定 `analyst` / `critic` / `panelist` / `validator` 专家卡片必须通过实时状态展示 `DshTextShimmer` 进行中进度，并在专家真正完成后再切换为完成态。
- **实际观察**（核对 `packages/bizsim-pack/src/client/surfaces/tool-views.mjs` 与真实 `vendor/dsh` `session-controller` / `ui-subagent` 实现）：
  - DSH 的后台子代理工具（`tool-subagent`）在派发专家子代理后的数毫秒内即以 `started subagent <childId>` 结束工具调用（进入 `phase === 'result'`），而专家子代理本身会在后台继续执行 30–120+ 秒。
  - `ExpertToolCard` 仅读取 `props.useSessions(state => state.byId[childId])` 的 `running` / `status` 字段。但在真实 DSH `vendor/dsh/packages/api/session-controller/src/client/sessions/service.ts`（第 654–661 行）中，`sessions.list.byId[childId].running` 仅反映「已在前端标签页打开的 session scope」，**对未点开的后台子代理恒为 `false`**，且 `SessionSummary` 根本没有 `.status` 属性。
  - 真实后台运行状态位于 DSH `GlobalStandardProps.useSessionStatus`（DSH 自身 `vendor/dsh/packages/client/ui-subagent/src/client/SubagentHeaderLineage.tsx` 第 461/473 行即读取 `statuses.get(entry.id)?.running ?? summaries[entry.id]?.running`）。
  - 结果：每当主理人派发证据分析师、红队质疑官、独立评审席或独立验证官，Live Expert Room 卡片在毫秒内就变绿显示「已提交记录」并停止 shimmer 动画，严重误导用户以为全部专家分析已完成而实际后台仍在漫长运行。

## 根因

- **Trigger**：主理人调用任意后台专家子代理工具（`analyst` / `critic` / `panelist` / `validator`），工具返回 `started subagent <childId>` 后子代理继续在后台执行且用户未手动打开该子会话标签。
- **Mechanism**：`surfaces/tool-views.mjs`（`ExpertToolCard`）将 `isRunning` 绑定到 `props.useSessions(state => state.byId[childId])` 的 `.running` / `.status`，忽略了 DSH 专门承载未打开子会话实时运行态的 `props.useSessionStatus`。由于 `sessions.list` 对未打开的目录项固定输出 `running: false` 且无 `status` 字段，`isRunning` 在工具结果返回瞬间即沦为 `false`。
- **Boundary**：已真正结束的后台子代理（`useSessionStatus` 与 `useSessions` 均非 running）必须正确显示「已提交记录」；出错的工具调用（`block.isError === true`）仍显示「执行异常」；在无 `useSessionStatus` 的极简测试宿主上保持优雅回退不抛错。
- **Falsifier**：在真实 DSH 客户端运行时（`TestClient` / 真实 GUI）模拟子代理工具返回 `started subagent <childId>` 且 `useSessionStatus` 报告 `<childId>` 为 `running: true` 而 `sessions.list.byId[childId].running === false`：修复前卡片立刻渲染「已提交记录」绿点；修复后卡片保持 `DshTextShimmer` 激活与「推演分析中…」，直至 `useSessionStatus` 变为 `running: false` 才切为「已提交记录」。

## 复现

1. 检查 `vendor/dsh/packages/api/session-controller/src/client/sessions/service.ts` 第 654–661 行确认未打开子会话在 `sessions.list.byId[id]` 中 `running` 为 `this.scopes.get(id)?.session.getSnapshot().running ?? false`（恒 `false`），而 `vendor/dsh/packages/client/ui-subagent/src/client/SubagentHeaderLineage.tsx` 第 461–473 行通过 `useSessionStatus` 读取实时 `running`。
2. 在真实 `ExpertToolCard` 传入 `phase: 'result'`, `block: { kind: 'tool-result', content: [{ type: 'text', text: 'started subagent sub-1' }] }`, `useSessions: () => ({ id: 'sub-1', running: false })`, `useSessionStatus: () => ({ running: true })`。
3. 观察 `ExpertToolCard` 渲染状态为 `已提交记录`（`dotState = 'done'`, `DshTextShimmer active={false}`），而非 `推演分析中…`。

## 本该红的检查

- **入口 / 契约缺口**：`tests/contracts/cockpit-expert-onboarding.spec.mjs` 用手写 fake `useSessions` 强行把未打开子会话设为 `running: true` / `status: 'running'`，违背了真实 `vendor/dsh` `SessionSummary` 契约，掩盖了未接入 `useSessionStatus` 的缺陷。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-551-expert-card-partial-args-during-start（已核查 `openspec/rejected/cockpit.md`）
- 同组: BUG-551-expert-card-partial-args-during-start

## 修好判据

- 永久回归: tests/contracts/cockpit-expert-onboarding.spec.mjs :: ExpertToolCard reads useSessionStatus running true for unopened background subagent even when sessions summary running is false
- 边界保持绿色: 当 `useSessionStatus` 与 `useSessions` 均非 running 时显示完成态；`block.isError === true` 时显示错误态；无 `useSessionStatus` 的极简宿主优雅回退。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="ExpertToolCard reads useSessionStatus running true for unopened background subagent even when sessions summary running is false" tests/contracts/cockpit-expert-onboarding.spec.mjs` -> `AssertionError: 'tool.role.analyst tool.status.done Background audit' did not match /tool\.status\.running/`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-552-expert-card-running-status-flips-done-immediately`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/tool-views.mjs
@@ -168,20 +168,9 @@ export function ExpertToolCard(props) {
     })
     : null;
   var childSession = sessionInfo && sessionInfo.child;
-  var childStatus = typeof props.useSessionStatus === 'function'
-    ? props.useSessionStatus(function (statuses) {
-      if (!childId || !statuses) return null;
-      return typeof statuses.get === 'function' ? (statuses.get(childId) || null) : (statuses[childId] || null);
-    })
-    : null;
   var isError = phase === 'result' && Boolean(block.isError);
-  var hasStatusRunning = Boolean(childStatus && typeof childStatus.running === 'boolean');
-  var childRunning = !isError && Boolean(
-    hasStatusRunning
-      ? childStatus.running
-      : (childSession && (childSession.running === true || childSession.status === 'running' || childSession.status === 'streaming'))
-  );
-  var isRunning = !isError && (phase === 'preparing' || phase === 'start' || childRunning);
+  var isRunning = phase === 'preparing' || phase === 'start'
+    || Boolean(childSession && (childSession.running === true || childSession.status === 'running' || childSession.status === 'streaming'));
   var dotState = isError ? 'blocked' : (isRunning ? 'active' : 'done');
   var statusKey = isError ? 'tool.status.error' : (isRunning ? 'tool.status.running' : 'tool.status.done');
   var statusLabel = tr(t, statusKey);
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-expert-room-host-contracts/proposal.md`
- `packages/bizsim-pack/src/client/surfaces/tool-views.mjs`
- `packages/bizsim-pack/client/client.js`
- `tests/contracts/cockpit-expert-onboarding.spec.mjs`
