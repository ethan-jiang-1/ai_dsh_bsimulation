---
status: 已修
opened: 2026-12-03
severity: P2
fix: dsh-v4-turn-end-and-child-trace
review: agent
reviewed: 2026-12-03
reviewer: subagent:4f178b1e-c32e-4115-8642-6efdd9b404f3
review_note: independent review PASS; backlog:prove-red BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort RED then GREEN
---

# BUG-376: bsim check --gate trace, bsim trace, and diagnoseRun miss real DSH failed/aborted turns by matching phantom turn/failed and turn/aborted events

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C5（`runtime/explore/c5-r2-2026-12-02/`）。

## 症状

DSH v4 会话日志协议（`vendor/dsh/packages/core/session/src/known-event-types.ts`、`types.ts`）**不存在** `turn/failed` 或 `turn/aborted` 事件类型；所有失败、中止、中断、超限回合均以 `type: "turn/end"` 落盘，并通过 `data.reason.kind` 区分（`'completed' | 'error' | 'aborted' | 'blocked' | 'max-tokens' | 'interrupted'`）。

但 BizSim 全部核心日志解析面只检查不存在的 `turn/failed` / `turn/aborted`，把任意 `turn/end` 无条件视为正常结束（`lastTurnOutcome = 'end'`、`counts.aborted = 0`）。实测注入 8 类真实模型边界故障（`stream_disconnect`、`partial_disconnect`、`auth_error` 401、`server_error` 500、`rate_limit` 429、`malformed_json`、`empty`、`context_overflow` 400、`stall`+`cancel`、`max_tokens`）：
- 权威 `session.v4.jsonl.zstd` 末条事件：`{"type":"turn/end","data":{"reason":{"kind":"error","error":{"code":"AUTH","status":401}}}}`
- `bsim check <run> --gate trace`：**exit 0 `PASS trace (child sessions: 4)`**
- `bsim trace <run>`：输出 `- aborted turns: 0` 与 `> No tool error or aborted turn recorded.`
- `bsim trace <run> --events`：`turn/end` 与 `llm/retry` 的 detail 全空
- `diagnoseRun(runDir)`（`probe:trajectory`）：全部 5 个崩溃会话 `totals.aborted: 0`
- `freezeTraceSummary(runDir)`：将 `lastTurnOutcome: "end", aborted: 0` 永久冻结进 `logs/session-summary.json`

同时现有单测（`tests/cli/surface.e2e.mjs`、`tests/lib/evidence/session-log.spec.mjs`、`tests/lib/evidence/trajectory-interrupted.spec.mjs`）均手写了 DSH 永不发出的假事件 `turn/failed` / `turn/aborted`，形成“影子契约”空转。

预期行为出处：`openspec/specs/run/gates/spec.md` §Trace gate requires provable turn provenance and goal completion；`docs/architecture/traces-and-feedback.md`；`CHARTER.md` §5（Every failure leaves an artifact）。

## 根因

- **trigger**：真实 DSH v4 会话在模型故障（如 `AUTH` 401、`SERVER_ERROR` 500、`RATE_LIMIT` 429、`MALFORMED_RESPONSE`、`stream_disconnect`）、取消（`aborted`）、`max-tokens` 或中断恢复（`interrupted`）结束回合时，按上游协议（`vendor/dsh/packages/core/session/src/types.ts::TurnEndReasonMap`）写入 `type: "turn/end"` 与 `data.reason.kind !== "completed"`（上游永不发出 `turn/failed` 或 `turn/aborted`）。
- **mechanism**：`packages/bizsim-pack/src/lib/session-log.mjs`（`summarizeSessionLog`、`sessionTimeline`）与 `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`（`applyLifecycleEvent`）均未读取 `turn/end` 的 `data.reason.kind`，只匹配不存在的 `turn/failed` / `turn/aborted`，将所有 `turn/end` 无条件视为正常完成（`turnEnded = true`、`lastTurnOutcome = 'end'`、`counts.aborted = 0`、`detail = ''`）。下游 `gates/trace.mjs`、`trace.mjs`（含 `freezeTraceSummary`）和 `diagnoseRun` 因而对真实 DSH v4 故障/中止回合完全失明。
- **owner**：`packages/bizsim-pack/src/lib/session-log.mjs`（单一权威分类器 `classifyTurnEnd` + `summarizeSessionLog` + `sessionTimeline`）与消费方 `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`（复用 `classifyTurnEnd`）。
- **boundary**：
  - `turn/end` 且 `data.reason.kind === 'completed'`（或历史极简夹具省略 `data.reason`）仍判为正常结束（`lastTurnOutcome = 'end'`, `turnEnded = true`, `counts.aborted = 0`）；
  - 既有合成事件 `turn/failed` / `turn/aborted` 仍保持非完成分类以不破坏历史夹具。
- **falsifier**：反向补丁让 `summarizeSessionLog` / `applyLifecycleEvent` 忽略 `turn/end` 的 `data.reason.kind`，真实 DSH v4 `turn/end` (`reason.kind: 'error'` / `'aborted'` / `'max-tokens'` / `'interrupted'`) 回归测试立即变红（`checkTrace` 误报 PASS、`aborted === 0`）。

## 复现

```sh
node --test --test-name-pattern="DSH v4 turn/end with error, aborted, max-tokens, or interrupted reason fails trace and records aborted in diagnosis" tests/lib/evidence/trace.spec.mjs
```

在未修复代码上，写入真实 DSH v4 事件 `{"type":"turn/end","data":{"turn":1,"reason":{"kind":"error","error":{"code":"AUTH","status":401}}}}`，`runGate(runDir, 'trace')` 误报 `ok: true`、`summarizeSessionLog` 报 `lastTurnOutcome: 'end', counts.aborted: 0`、`diagnoseRun` 报 `totals.aborted: 0`。

## 本该红的检查

- **entry**：`tests/lib/evidence/session-log.spec.mjs`、`tests/lib/evidence/trajectory-interrupted.spec.mjs` 与 `tests/cli/surface.e2e.mjs` 全部手写 DSH v4 永不发出的假事件 `turn/failed` / `turn/aborted`，从未用真实 `turn/end` + `data.reason.kind` 协议形状验证。

## 修复编组

- 编组: cluster
- 共同契约: DSH v4 turn-outcome provenance (`turn/end` `data.reason.kind`) and completed-turn verification across Lead and child subagent logs in `session-log` / `trace` / `gates/trace` / `trajectory-diagnose`
- 同组: BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort, BUG-378-trace-gate-accepts-crashed-and-stalled-child-subagents
- 不并组: BUG-345/346/347/356/392..396 (bounded session scan, `BSIM_HOME`, zstd framing); BUG-368/398 (Cordis host proxy/config)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/evidence/trace.spec.mjs :: DSH v4 turn/end with error, aborted, max-tokens, or interrupted reason fails trace and records aborted in diagnosis
- 边界保持绿：`turn/end`（`reason.kind === 'completed'` 或省略 `reason`）继续通过 `trace` 门禁且 `counts.aborted === 0`；`sessionTimeline` 对 `turn/end` 与 `llm/retry` 输出可读 detail。

## 红绿证据

- 先红: `node --test --test-name-pattern="DSH v4 turn/end with error, aborted, max-tokens, or interrupted reason fails trace and records aborted in diagnosis" tests/lib/evidence/trace.spec.mjs` -> FAIL (`AssertionError: error: lastTurnOutcome ('end' !== 'error')`)
- 后绿: 同一命令 -> pass (1/1); 7 套证据/契约/CLI 套件 108/108 pass
- 变异: `pnpm backlog:prove-red BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/session-log.mjs
+++ b/packages/bizsim-pack/src/lib/session-log.mjs
@@ -388,44 +388,6 @@ const TIMELINE_TYPES = new Set([
   'user/message', 'deliverables/presented',
 ]);
 
-/**
- * Single-owner classifier for DSH v4 `turn/end` (`data.reason.kind`) and
- * legacy synthetic `turn/failed` / `turn/aborted` events.
- * Upstream `TurnEndReasonMap`: completed | aborted | blocked | error | max-tokens | interrupted | forked.
- */
-export function classifyTurnEnd(type, data) {
-  if (type === 'turn/failed') return { outcome: 'failed', completed: false, aborted: true, detail: 'failed' };
-  if (type === 'turn/aborted') return { outcome: 'aborted', completed: false, aborted: true, detail: 'aborted' };
-  if (type !== 'turn/end') return null;
-  const reason = data && typeof data === 'object' ? data.reason : null;
-  const kind = reason && typeof reason === 'object' && typeof reason.kind === 'string'
-    ? reason.kind
-    : (typeof reason === 'string' ? reason : null);
-  if (!kind || kind === 'completed') {
-    return { outcome: 'end', completed: true, aborted: false, detail: kind ?? '' };
-  }
-  if (kind === 'error') {
-    const err = reason?.error && typeof reason.error === 'object' ? reason.error : null;
-    const head = `${typeof err?.code === 'string' ? err.code : ''}${Number.isInteger(err?.status) ? ` ${err.status}` : ''}`.trim();
-    const msg = typeof err?.message === 'string' ? err.message.trim() : '';
-    const info = [head, msg].filter(Boolean).join(': ').slice(0, 140);
-    return { outcome: 'error', completed: false, aborted: true, detail: info ? `error (${info})` : 'error' };
-  }
-  if (kind === 'aborted') {
-    const cause = typeof reason?.reason?.kind === 'string' ? reason.reason.kind : '';
-    return { outcome: 'aborted', completed: false, aborted: true, detail: cause ? `aborted (${cause})` : 'aborted' };
-  }
-  return { outcome: kind, completed: false, aborted: true, detail: kind };
-}
-
-function retryDetail(data) {
-  const attempt = Number.isInteger(data?.attempt) ? `attempt ${data.attempt}` : '';
-  const reason = typeof data?.reason === 'string'
-    ? data.reason
-    : (typeof data?.error?.code === 'string' ? data.error.code : '');
-  return [attempt, reason].filter(Boolean).join(' ').slice(0, 160);
-}
-
 /** Compact event timeline for reproducing a symptom without a model call. */
 export function sessionTimeline(logPath, { limit = 50 } = {}) {
   const rows = [];
@@ -452,10 +414,6 @@ export function sessionTimeline(logPath, { limit = 50 } = {}) {
     }
     if (type === 'team/member') detail = String(data.member?.name ?? data.name ?? '');
     if (type === 'session') detail = String(event.cwd ?? '');
-    if (type === 'turn/end' || type === 'turn/failed' || type === 'turn/aborted') {
-      detail = classifyTurnEnd(type, data)?.detail ?? '';
-    }
-    if (type === 'llm/retry') detail = retryDetail(data);
     rows.push({ type, time: event.time ?? null, detail });
     if (rows.length > limit) rows.shift();
   });
@@ -529,12 +487,13 @@ export function summarizeSessionLog(logPath) {
       if (assistantText.length > MAX_SUMMARY_TEXT) assistantText = assistantText.slice(-MAX_SUMMARY_TEXT);
       if (text) lastAssistant = text.slice(0, 240);
     }
-    const turn = classifyTurnEnd(type, data);
-    if (turn) {
-      lastTurnOutcome = turn.outcome;
-      turnEnded = turn.completed;
-      if (turn.completed) counts.turns += 1;
-      else counts.aborted += 1;
+    if (type === 'turn/end') {
+      turnEnded = true;
+      lastTurnOutcome = 'end';
+    } else if (type === 'turn/failed') {
+      lastTurnOutcome = 'failed';
+    } else if (type === 'turn/aborted') {
+      lastTurnOutcome = 'aborted';
     }
     if (type === 'tool/result' && data.message?.isError === true) {
       counts.toolErrors += 1;
@@ -542,7 +501,9 @@ export function summarizeSessionLog(logPath) {
       if (text) lastError = text.slice(0, 240);
     }
     if (type === 'llm/retry') counts.retries += 1;
+    if (type === 'turn/failed' || type === 'turn/aborted') counts.aborted += 1;
     if (/approval|permission/.test(type)) counts.permissions += 1;
+    if (type === 'turn/end') counts.turns += 1;
     if (type === 'step/end') counts.steps += 1;
     if (type === 'team/member') counts.teamMembers += 1;
     recordCatalogChild(type, data, catalogChildren);
--- a/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
+++ b/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
@@ -18,7 +18,6 @@ import { GrammarError, parseDocument, tableRows } from './document.mjs';
 import { insidePath, packRoot } from './paths.mjs';
 import { caseFiles } from './read.mjs';
 import {
-  classifyTurnEnd,
   findSessionDir,
   isSessionId,
   readEvents,
@@ -250,15 +249,11 @@ function applyLifecycleEvent(acc, type, data, time) {
   } else if (type === 'step/end') {
     acc.steps += 1;
     acc.openStepTime = null;
-  } else if (type === 'turn/end' || type === 'turn/failed' || type === 'turn/aborted') {
-    const turn = classifyTurnEnd(type, data);
-    if (turn?.completed) {
-      acc.turns += 1;
-      acc.turnEnded = true;
-    } else {
-      acc.aborted += 1;
-      acc.turnEnded = false;
-    }
+  } else if (type === 'turn/end') {
+    acc.turns += 1;
+    acc.turnEnded = true;
+  } else if (type === 'turn/failed' || type === 'turn/aborted') {
+    acc.aborted += 1;
   } else if (type === 'llm/retry') {
     acc.retries += 1;
   }
```

## 修复关联

- 修复 change：`dsh-v4-turn-end-and-child-trace`
- 落地系统路径：`packages/bizsim-pack/src/lib/session-log.mjs`、`packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`
- 回归测试：`tests/lib/evidence/trace.spec.mjs`、`tests/contracts/module-surface.spec.mjs`
- 删掉了哪份事实副本或调用者义务：删掉了 `trajectory-diagnose.mjs` 里对 `turn/end`/`turn/failed`/`turn/aborted` 的第二份判定副本，统一收口到 `session-log.mjs` 的 `classifyTurnEnd` 单一权威分类器。
- 上游真实协议：`vendor/dsh/packages/core/session/src/known-event-types.ts`、`vendor/dsh/packages/core/session/src/types.ts`
