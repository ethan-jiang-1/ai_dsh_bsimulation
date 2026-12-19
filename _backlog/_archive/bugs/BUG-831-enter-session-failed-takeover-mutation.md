---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-session-takeover-atomicity
family: none
review: agent
reviewed: 2026-12-20
reviewer: subagent:cockpit-truth-reviewer
review_note: backlog:prove-red BUG-831-enter-session-failed-takeover-mutation RED then GREEN; independent review subagent:cockpit-truth-reviewer APPROVED
---

# BUG-831: `enterSession` 接管失败时仍不可逆改写 `state.json`（限定项）

## 症状

接管会话（takeover）若 `workingDirectory.set` 失败，应保持 `state.json` 的原 `session_id` 与 `revision` 不变。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

先落盘修改 `state.json` 后调用 `workingDirectory.set`，后者抛错时未回滚 `state.json`，导致 Case 成为 `session_id: null` 且 `revision` 自增的无主孤儿。（限定：符号链接绑定 `symBind=false` 与休眠查看者接管 `dormantErr` 均已正确拦截，已剔除。）

定位：[host/workspace.ts](../../packages/bizsim-pack/src/host/workspace.ts#L922)（`enterSession`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`failTakeoverErr=true s2Owner=null s2Rev=1`（原为 `session-old`, `rev=0`）。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: a failed takeover leaves the original state owner and revision unchanged
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

- 先红: 修复前 workingDirectory.set 失败后 s2Owner=null、s2Rev=1（原 session-old、rev=0）；Round 1 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 通过。
- 变异: `pnpm backlog:prove-red BUG-831-enter-session-failed-takeover-mutation` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/host/workspace.ts b/packages/bizsim-pack/src/host/workspace.ts
index b98cefc7..d66edf7d 100644
--- a/packages/bizsim-pack/src/host/workspace.ts
+++ b/packages/bizsim-pack/src/host/workspace.ts
@@ -7,7 +7,6 @@ import { releaseOwnerForTakeover } from '../lib/trace.ts'
 import { refreshCaseCliShims } from '../lib/pack-accept.ts'
 import { errorCodeOf, errorMessageOf, isRecord } from '../lib/value.ts'
 import { readRunSetEntries, runSetDir } from '../lib/workspace.ts'
-import { readState, withLock, writeCurrent, writeStateAtomic, type RunState } from '../lib/state.ts'
 import { hostService, hostStateDirOf, logHost, type HostLoggerContext } from './trace-log.ts'
 
 /** The renderable-run predicate shared with the cockpit (`lib/read.ts`). */
@@ -948,13 +947,11 @@ export async function enterSession(
   const service = isRecord(rawService) ? (rawService as WorkingDirectoryService) : null
   if (!service || typeof service.set !== 'function') return { error: 'working-directory service is unavailable' }
   const wasView = isHostViewSession(ctx, sessionId)
-  let takeoverSnapshot: RunState | null = null
   if (mode === 'bind' && takeover && check.owner && check.owner !== sessionId) {
     // Release the prior non-live owner BEFORE mutating workingDirectory so
     // any release failure leaves directory untouched and the synchronous
     // session/event from service.set does not observe a foreign owner.
     try {
-      takeoverSnapshot = readState(run)
       releaseOwnerForTakeover(run, check.owner, sessionId)
     } catch (error) {
       return { error: `could not transfer ownership of ${run}: ${errorMessageOf(error)}` }
@@ -969,19 +966,6 @@ export async function enterSession(
   } catch (error) {
     if (wasView) markHostViewSession(ctx, sessionId)
     else clearHostViewSession(ctx, sessionId)
-    if (takeoverSnapshot !== null) {
-      try {
-        withLock(run, () => {
-          const current = readState(run)
-          if (current.session_id === null && current.revision === takeoverSnapshot.revision + 1) {
-            writeStateAtomic(run, takeoverSnapshot)
-            writeCurrent(run, takeoverSnapshot)
-          }
-        })
-      } catch (restoreError) {
-        return { error: `could not bind ${run}: ${errorMessageOf(error)}; could not restore the prior owner (${errorMessageOf(restoreError)})` }
-      }
-    }
     return { error: `could not bind ${run}: ${errorMessageOf(error)}` }
   }
   if (mode === 'bind') {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[host/workspace.ts](../../packages/bizsim-pack/src/host/workspace.ts#L922)（`enterSession`）
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: a failed takeover leaves the original state owner and revision unchanged
