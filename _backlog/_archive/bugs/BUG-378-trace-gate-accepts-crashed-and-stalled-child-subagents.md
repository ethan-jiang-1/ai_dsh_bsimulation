---
status: 已修
opened: 2026-12-03
severity: P2
fix: dsh-v4-turn-end-and-child-trace
review: agent
reviewed: 2026-12-03
reviewer: subagent:4f178b1e-c32e-4115-8642-6efdd9b404f3
review_note: independent review PASS; backlog:prove-red BUG-378-trace-gate-accepts-crashed-and-stalled-child-subagents RED then GREEN
---

# BUG-378: bsim check --gate trace accepts crashed (401/malformed) or permanently stalled child subagents as fulfilling required worker roles

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C5（`runtime/explore/c5-r2-2026-12-02/`）。注：与 `BUG-376` 独立——即使修复 `summarizeSessionLog` 识别 `turn/end.data.reason.kind`，`childSessionsForRun` 也未透传子会话完成/失败状态且 `checkTrace` 未校验。

## 症状

在 `decision_review` 案件中，Lead 派发 `analyst` / `critic` / `panelist` / `validator` 4 个子代理并对其注入故障：
- **场景 A（全部 4 个子代理崩溃）**：4 个子会话日志的唯一 `turn/end` 均为 `AUTH 401` 或 `MALFORMED_RESPONSE`，零助手输出，Lead 收到 `Background subagent ... failed before it finished. It left no closing message.`。但 `bsim check <run> --gate trace` 仍返回 **exit 0 `PASS trace (child sessions: 4)`**。
- **场景 B（`analyst` 永久 `stall`）**：`analyst` 子代理在 SSE 首包后永久卡死，取消 Lead 后子代理仍无 `turn/end`（`events=23, lastEnd=undefined`，零输出），但 `bsim check <run> --gate trace` 已将其算作满足 `analyst` 角色（只报缺少 `critic`，不报 `analyst` 未完成/失败）。
- `/bizsim/projection?detail=process` 的 `subagents[]` 将上述崩溃/卡死子代理一律标为 `{ mode: "one-shot", available: true }`。

预期行为出处：`openspec/specs/run/gates/spec.md` §The trace gate reports child session evidence；`CHARTER.md` §5（Every failure leaves an artifact）。

## 根因

- **trigger**：`decision_review` / `stress_test` / `quick_review` 案件中，子代理（`analyst` / `critic` / `panelist` / `validator`）以 DSH v4 `turn/end` (`reason.kind: 'error' | 'aborted'`) 崩溃、零可见助手输出结束，或中途卡死无 `turn/end`。
- **mechanism**：`packages/bizsim-pack/src/lib/trace.mjs::childSessionsForRun` 虽已调用 `summarizeSessionLog(log)`，但在构建返回对象时丢弃了 `turnEnded`、`lastTurnOutcome`、`aborted` 与 `assistantText`；`packages/bizsim-pack/src/lib/gates/trace.mjs::checkTrace` 仅检查 `!child.unavailable` 与角色名存在，将崩溃或未结束的子代理直接计入 `presets` 满足必需角色且不报任何错误。
- **owner**：`packages/bizsim-pack/src/lib/trace.mjs::childSessionsForRun`（透传子会话完成状态）与 `packages/bizsim-pack/src/lib/gates/trace.mjs::checkTrace`（拒绝崩溃/未完成/无输出子会话，且不将其计入已满足的必需角色）。
- **boundary**：
  - 正常以 `turn/end` (`completed` 或省略 `reason`) 且有可见 `assistant/message` 文本结束的子代理仍全部 PASS；
  - `cockpit/process.mjs::readSubagents` 保持 `{ sessionId, mode, role, available }` 契约（`available` 表示可打开会话日志，`cockpit-documents.spec.mjs` 锁定该形状）。
- **falsifier**：反向补丁撤回 `childSessionsForRun` 透传与 `checkTrace` 的子会话完成校验，崩溃（`reason.kind: 'error'`）与卡死（无 `turn/end`）子代理在 `trace` 门禁测试中立即误报 PASS 变红。

## 复现

```sh
node --test --test-name-pattern="trace gate rejects crashed, stalled, and zero-output child subagents instead of satisfying required roles" tests/lib/evidence/trace.spec.mjs
```

在未修复代码上，4 个子代理均以 `turn/end` (`reason.kind: 'error'`, AUTH 401) 崩溃零输出，或 `analyst` 无 `turn/end` 卡死，`runGate(runDir, 'trace')` 仍将其算作满足对应必需角色。

## 本该红的检查

- **assertion**：`tests/lib/evidence/trace.spec.mjs` 仅测试子代理角色缺失、role-clone 与不可读日志，从未测试子代理崩溃（`turn/end` error）、卡死（无 `turn/end`）或零可见输出。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort
- 同组: BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort, BUG-378-trace-gate-accepts-crashed-and-stalled-child-subagents
- 不并组: BUG-345/346/347/356/392..396 (session scan boundedness / home resolution)

## 修好判据

- 永久回归: tests/lib/evidence/trace.spec.mjs :: trace gate rejects crashed, stalled, and zero-output child subagents instead of satisfying required roles
- 边界保持绿：正常完成且含可见 `assistant/message` 的子代理继续通过 `trace` 门禁；`tests/contracts/cockpit-documents.spec.mjs` 保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="trace gate rejects crashed, stalled, and zero-output child subagents instead of satisfying required roles" tests/lib/evidence/trace.spec.mjs` -> FAIL (`AssertionError: crashed child subagents must fail trace gate (true !== false)`)
- 后绿: 同一命令 -> pass (1/1); 7 套证据/契约/CLI 套件 108/108 pass
- 变异: `pnpm backlog:prove-red BUG-378-trace-gate-accepts-crashed-and-stalled-child-subagents`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/trace.mjs
+++ b/packages/bizsim-pack/src/lib/gates/trace.mjs
@@ -27,29 +27,6 @@ function checkRunGoal(state, summary, errors) {
   }
 }
 
-/** Collect presets of available child sessions that completed a turn with visible output. */
-function completedChildPresets(childSessions, errors) {
-  const completed = new Set();
-  for (const child of childSessions) {
-    if (child.unavailable) continue;
-    const roleLabel = child.agentPreset ?? 'unknown';
-    if (child.lastTurnOutcome !== 'end') {
-      errors.push(
-        child.lastTurnOutcome
-          ? `child session ${child.id} (${roleLabel}) last turn ended as ${child.lastTurnOutcome}, not completed`
-          : `child session ${child.id} (${roleLabel}) has no completed turn/end`,
-      );
-      continue;
-    }
-    if (!child.hasAssistantText) {
-      errors.push(`child session ${child.id} (${roleLabel}) has no assistant message`);
-      continue;
-    }
-    if (child.agentPreset) completed.add(child.agentPreset);
-  }
-  return completed;
-}
-
 export function checkTrace(runDir) {
   const files = caseFiles(runDir);
   const errors = [];
@@ -133,12 +110,12 @@ export function checkTrace(runDir) {
     else if (!child.unavailable) errors.push(`child ${child.id}: agentPreset is missing`);
   }
   for (const child of unavailable) errors.push(`child session ${child.id} unavailable: ${child.unavailable}`);
-  const completedPresets = completedChildPresets(childSessions, errors);
+  const presets = new Set(childSessions.map((child) => child.agentPreset).filter(Boolean));
   const required = state?.run_type === 'decision_review' || state?.run_type === 'stress_test'
     ? ['analyst', 'critic', 'panelist', 'validator']
     : ['analyst', 'critic'];
   for (const preset of required) {
-    if (!completedPresets.has(preset)) errors.push(`full run missing ${preset} child`);
+    if (!presets.has(preset)) errors.push(`full run missing ${preset} child`);
   }
   const notes = [];
   if (childSessions.length > 0) notes.push(`child sessions: ${childSessions.length}`);
--- a/packages/bizsim-pack/src/lib/trace.mjs
+++ b/packages/bizsim-pack/src/lib/trace.mjs
@@ -240,10 +240,7 @@ export function traceRun(runDir) {
     ...(children.length > 0
       ? children.map((child) => {
           const base = `- ${child.id}: preset=${child.agentPreset ?? 'unknown'} depth=${child.delegationDepth ?? '?'} label=${child.label ?? 'none'}`;
-          if (child.unavailable) return `${base} unavailable: ${child.unavailable}`;
-          return child.lastTurnOutcome && child.lastTurnOutcome !== 'end'
-            ? `${base} outcome=${child.lastTurnOutcome}`
-            : (!child.turnEnded ? `${base} outcome=incomplete` : base);
+          return child.unavailable ? `${base} unavailable: ${child.unavailable}` : base;
         })
       : ['none recorded']),
     '',
@@ -439,10 +436,6 @@ export function childSessionsForRun(runDir, leadSessionId) {
       delegationDepth: summary?.delegationDepth ?? header.delegationDepth ?? null,
       label: summary?.label ?? null,
       unavailable: error,
-      turnEnded: summary ? Boolean(summary.turnEnded) : false,
-      lastTurnOutcome: summary?.lastTurnOutcome ?? null,
-      aborted: summary?.counts?.aborted ?? 0,
-      hasAssistantText: Boolean(summary?.assistantText?.trim()),
     });
   }
   return children;
```

## 修复关联

- 修复 change：`dsh-v4-turn-end-and-child-trace`
- 落地系统路径：`packages/bizsim-pack/src/lib/trace.mjs`、`packages/bizsim-pack/src/lib/gates/trace.mjs`
- 回归测试：`tests/lib/evidence/trace.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`childSessionsForRun` 直接透传 `summarizeSessionLog` 的完成状态，`checkTrace` 以同一套完成判定校验 Lead 与子代理，不再把崩溃/未结束子代理算作已满足必需角色。
- 关联卡：`_backlog/bugs/BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort.md`
