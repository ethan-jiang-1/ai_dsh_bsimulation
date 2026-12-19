---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-retry-breaker-guard-order
family: none
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-820-retry-breaker-shadowed-by-role-guard RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-820: `src/index.ts` 守卫注册顺序遮蔽重试熔断器

## 症状

连续策略拒绝后应触发熔断错误码而非无限返回角色拒绝。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

角色守卫注册在熔断守卫之前，每次拒绝均短路返回 `BIZSIM_TOOL_ROLE_DENIED`，熔断器连续 4 次未能生效。

定位：[index.ts](../../packages/bizsim-pack/src/index.ts#L353)（`installRetryCircuitBreakerGuard`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C2` — 多 Agent / 只读隔离与守卫顺序。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-11 [P1] guards=3 codes=["BIZSIM_TOOL_ROLE_DENIED","BIZSIM_TOOL_ROLE_DENIED","BIZSIM_TOOL_ROLE_DENIED","BIZSIM_TOOL_ROLE_DENIED"]`。
```

## 本该红的检查

- 现有 `role-guard` / `checkpointAskDecision` / retry-breaker 套件没有覆盖这个路径（`ownedVerdicts` 执行前登记、只读会话委托、选项文案或守卫注册顺序）；缺负控红测。
- 修就绪时须先在建议泳道（`tests/hitl/egress.spec.ts / tests/lib/host`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: a fourth identical policy denial trips the retry circuit breaker before the role guard
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前四次同码角色拒绝全部返回 BIZSIM_TOOL_ROLE_DENIED，第四次没有变成 BIZSIM_RETRY_CIRCUIT_BREAKER；前置 retry guard 的 poison session getter 未被安全吸收；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-820-retry-breaker-shadowed-by-role-guard` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/index.ts b/packages/bizsim-pack/src/index.ts
index 9287847d..a06a05b5 100644
--- a/packages/bizsim-pack/src/index.ts
+++ b/packages/bizsim-pack/src/index.ts
@@ -337,6 +337,14 @@ export function apply(ctx: HostContext, config: BizSimHostConfig = {}): void {
   // Expose Lead-only case-scoped typed tools, monotonic role/egress guards,
   // and the non-mutating observe+guard retry circuit breaker when DSH ToolsService activates.
   ctx.inject(['tools'], (child) => {
+    child.effect(
+      () => installBizSimTypedTools(child, bizsimService),
+      'bizsim: typed tools',
+    )
+    child.effect(
+      () => installHostToolGuards(child),
+      'bizsim: role and egress guards',
+    )
     child.effect(
       () => {
         const childOn = 'on' in child ? child.on : undefined
@@ -350,14 +358,6 @@ export function apply(ctx: HostContext, config: BizSimHostConfig = {}): void {
       },
       'bizsim: retry circuit breaker',
     )
-    child.effect(
-      () => installHostToolGuards(child),
-      'bizsim: role and egress guards',
-    )
-    child.effect(
-      () => installBizSimTypedTools(child, bizsimService),
-      'bizsim: typed tools',
-    )
   })
 
   // Refresh Lead case compass across turns and compaction without mutating static sections (T-012).
diff --git a/packages/bizsim-pack/src/host/retry-breaker.ts b/packages/bizsim-pack/src/host/retry-breaker.ts
index fe0ba55b..9596349a 100644
--- a/packages/bizsim-pack/src/host/retry-breaker.ts
+++ b/packages/bizsim-pack/src/host/retry-breaker.ts
@@ -60,26 +60,16 @@ export function createRetryBreakerTracker(): RetryBreakerTracker {
 }
 
 function sessionIdFromSession(session: unknown): string | null {
-  try {
-    if (!isRecord(session)) return null
-    const header = isRecord(session.header) ? session.header : null
-    const fromHeader = typeof header?.id === 'string' && header.id.trim() !== '' ? header.id.trim() : null
-    if (fromHeader) return fromHeader
-    return typeof session.id === 'string' && session.id.trim() !== '' ? session.id.trim() : null
-  } catch (error) {
-    if (error instanceof Error) return null
-    throw error
-  }
+  if (!isRecord(session)) return null
+  const header = isRecord(session.header) ? session.header : null
+  const fromHeader = typeof header?.id === 'string' && header.id.trim() !== '' ? header.id.trim() : null
+  if (fromHeader) return fromHeader
+  return typeof session.id === 'string' && session.id.trim() !== '' ? session.id.trim() : null
 }
 
 function sessionIdFromAgent(agent: unknown): string | null {
-  try {
-    if (!isRecord(agent)) return null
-    return sessionIdFromSession(agent.session)
-  } catch (error) {
-    if (error instanceof Error) return null
-    throw error
-  }
+  if (!isRecord(agent)) return null
+  return sessionIdFromSession(agent.session)
 }
 
 function normalizeFirstLine(text: string): string {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[index.ts](../../packages/bizsim-pack/src/index.ts#L353)（`installRetryCircuitBreakerGuard`）
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: a fourth identical policy denial trips the retry circuit breaker before the role guard
