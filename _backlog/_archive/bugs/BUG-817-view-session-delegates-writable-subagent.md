---
status: 已修
opened: 2026-12-20
severity: P0
source: contract
fix: 2026-12-20-host-role-isolation-boundary
family: host-role-isolation-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:hostguard-reviewer
review_note: backlog:prove-red BUG-817-view-session-delegates-writable-subagent RED then GREEN; independent review subagent:hostguard-reviewer APPROVED
---

# BUG-817: 只读 `mode: 'view'` 会话允许委派可写子代理 `analyst`

## 症状

只读查看会话禁止通过任何工具或子代理产生写入副作用。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`view` 模式禁止列表未拦截可写子代理工具 `analyst`。（限定：`web_fetch` 在无审批计划下被 `BIZSIM_WEB_UNBOUND_CASE` 拦截，本轮未以已审批计划测试 `web_fetch`。）

定位：[role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C2` — 多 Agent / 只读隔离与守卫顺序。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-08 [P0] view->analyst=undefined view->web_fetch(no-plan)=BIZSIM_WEB_UNBOUND_CASE`。
```

## 本该红的检查

- 现有 `role-guard` / `checkpointAskDecision` / retry-breaker 套件没有覆盖这个路径（`ownedVerdicts` 执行前登记、只读会话委托、选项文案或守卫注册顺序）；缺负控红测。
- 修就绪时须先在建议泳道（`tests/hitl/egress.spec.ts / tests/lib/host`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Role boundaries follow the authenticated host session identity: a panelist may only write its own new verdict and a read-only viewer may only invoke read tools.
- 同组: BUG-813-panelist-owned-verdicts-hijack, BUG-817-view-session-delegates-writable-subagent
- 不并组: BUG-810..818 的 shell parser 家族；BUG-819 的 H2 选项家族；BUG-820 的 retry breaker 家族。
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/hitl/round1-host-guard-boundary.spec.ts` :: a host-marked view session cannot delegate to a writable subagent
- 必须保持绿色：既有 `tests/hitl/write-fence-matrix.spec.ts`、`tests/hitl/egress.spec.ts`、`tests/hitl/bash-differential.e2e.ts`、`tests/lib/host/host-role-guards.spec.ts` 的合法读写与角色边界样本，以及普通 `work/` 写入。

## 红绿证据

- 先红: 修复前 host-marked view session 调用 analyst 子代理时 evaluateHostToolGuard 返回 undefined；首轮 `tests/hitl/round1-host-guard-boundary.spec.ts` 11/11 红。
- 后绿: 修复后该命名回归通过；`tests/hitl` 与 `tests/lib/host` 全量 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-817-view-session-delegates-writable-subagent` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/hitl/role-guard.ts b/packages/bizsim-pack/src/hitl/role-guard.ts
index 3deeabc7..a49dc04b 100644
--- a/packages/bizsim-pack/src/hitl/role-guard.ts
+++ b/packages/bizsim-pack/src/hitl/role-guard.ts
@@ -15,8 +15,6 @@ import {
   type HostLoggerContext,
 } from '../host/trace-log.ts'
 import {
-  BIZSIM_CASE_ENTRY_TOOL_NAME,
-  BIZSIM_TYPED_TOOL_NAMES,
   resolveCallerPreset,
   type BizSimToolsHostContext,
   type HostToolGuardDenialLike,
@@ -44,7 +42,6 @@ const SEARCH_TOOLS = new Set(['glob', 'grep', 'list_dir', 'fs_grep', 'fs_glob'])
 const WORKER_PRESETS = new Set(['analyst', 'critic', 'panelist', 'validator'])
 const H2_UNLOCKED_PHASES = new Set(['reviewed', 'validated', 'closed'])
 const ANONYMOUS_PANELIST_KEY = '__anonymous_panelist__'
-const HOST_TYPED_TOOL_NAMES = new Set<string>([...BIZSIM_TYPED_TOOL_NAMES, BIZSIM_CASE_ENTRY_TOOL_NAME])
 
 const ANALYST_WORK_FILE_RE = /^work\/[^/]+\.md$/i
 const CRITIC_WORK_FILE_RE = /^work\/red-team\.md$/i
@@ -490,7 +475,11 @@ function evaluateGuardedInvocation(
 
   const scope = fenceScopeOf(ctx, exec.agent)
   if (meta.sessionId && isHostViewSession(ctx, meta.sessionId)) {
-    if (!isReadInvocation(toolName, toolArgs) && !HOST_TYPED_TOOL_NAMES.has(toolName)) {
+    const mutatingView = isWriteInvocation(toolName, toolArgs)
+      || SHELL_TOOLS.has(toolName)
+      || toolName === 'present'
+      || toolName === 'ask_user_question'
+    if (mutatingView) {
       const denial = makeDeny(
         BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
         `read-only view session denied: ${toolName} cannot run in a view session`,
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[role-guard.ts](../../packages/bizsim-pack/src/hitl/role-guard.ts)
- 永久回归落点：`tests/hitl/round1-host-guard-boundary.spec.ts` :: a host-marked view session cannot delegate to a writable subagent
