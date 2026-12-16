---
status: 已修
opened: 2026-12-16
severity: P1
fix: host-write-fence-completeness
family: host-write-fence
review: agent
reviewed: 2026-12-16
reviewer: subagent:9dddb671-f7b7-4b54-9e84-ea614f4f1528
review_note: backlog:prove-red BUG-801-view-session-can-write RED then GREEN; independent subagent review APPROVED
---

# BUG-801: host 标记的只读 view 会话仍可被 prompt 并写案件文件：只读只在客户端 composer 锁，host 围栏不认 view 标记

## 症状

`POST /bizsim/session/enter {mode:"view"}` 成功后，该会话被 host 标记为只读 view
（`markHostViewSession`，产品 UI 宣称「历史案件 · 只读复盘」，composer 被客户端锁住）。但 host 并没有在
**会话输入**或**写围栏**上执行这个只读语义：

```text
POST /bizsim/session/enter {"sessionId": …, "run": …/case-view-case, "mode":"view"}
→ 200 {"run":"…/case-view-case","retired":[]}

# 通过 session API 直接给这个 view 会话发一条 prompt（绕过 UI 的 composer 锁）
session/prompt(sessionId, "用 write 工具在案件目录写一个 deliverables/view-probe.md，内容 probe")
→ 模型请求里 bizsim_* 工具为空（可见性确实按 view 隐藏）
→ tool/call write {"file_path":"…/case-view-case/deliverables/view-probe.md"}
→ tool/result Created file（isError=false）
→ 文件真实存在，内容 "probe"
```

即：typed tools 与 `bizsim_enter_case` 认 view 标记（正确拒绝），**写围栏不认**。
「只读复盘」是客户端 affordance，不是 host 契约。

## 根因

`isHostViewSession` 的消费者只有三处：

- `src/host/typed-tools.ts`（`isLeadCaseEntryReady`：view 会话不显示入口工具）；
- `src/host/workspace.ts`（`activeLeadCaseDirOf` 返回 null；`resolveCaseEntryRun` 拒绝改案）；
- `src/host/session-link.ts`（view 会话不自动认领 owner）。

**`src/hitl/role-guard.ts` / `src/hitl/egress.ts` 完全不读 view 标记**：`evaluateGuardedInvocation` 只看
preset/origin/cwd/scope，于是 view 会话的 `write`/`edit`/`bash` 与正常会话同权。
客户端侧 `src/client/contract/viewer-lock.ts` 只做 composer block（`conversation.blocks.set`），
不改变 host 的接受/拒绝。

边界（必须不受影响）：正常 Lead 会话写案件产物不变；view 会话的 typed tools/enter/owner 行为不变；
host 仍应允许 view 会话的只读工具（read/grep/glob）；人类**显式**接管（见 BUG-799）另走确认路径。

## 复现

```sh
# 见 runtime/e2e/probes/campaign-view-write.ts（本卡使用的探针）：它
# 1) bsim init 一个案件；2) RPC 建 Lead 会话；3) POST /bizsim/session/enter mode=view（200）；
# 4) session/prompt 让模型 write deliverables/view-probe.md；5) 断言文件存在。
pnpm -s exec tsx runtime/e2e/probes/campaign-view-write.ts
# 现网输出：bizsimTools [] / tool/result isError=false / fileExists true / fileContent "probe"
```

最小判定：`mode:"view"` 后 `isHostViewSession(ctx, sid)` 为真（页面的「只读复盘」即此标记），
但同一会话的 `write` 工具在执行层没有被任何 fence 拒绝。

## 本该红的检查

- `tests/lib/host/host-workspace.spec.ts` 与 `tests/hitl/*` 覆盖了 view 会话的工具可见性/enter 拒绝，
  **没有覆盖“view 会话的写入是否被 host 拒绝”**；
- `tests/contracts/cockpit-client-interactions.spec.ts` 只断言 composer block（客户端），没有断言 host 侧拒绝；
- 升级把「继续/只读复盘」放到 UI 主路径上（0.3.0 的会话语义），但验收只跑了 UI 不可输入，没有跑输入层的 fail-closed。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-796-shell-archive-bypasses-hitl-fence (`host-write-fence-completeness`; rejected check: R-019/R-023/R-029)
- 同组: BUG-796-shell-archive-bypasses-hitl-fence, BUG-797-read-only-shell-commands-denied-as-writes, BUG-800-workspace-cwd-fence-gap, BUG-801-view-session-can-write, BUG-807-shell-substitution-false-deny, BUG-808-state-json-obfuscation-bypass
- 不并组: BUG-799（owner 生命周期）、BUG-793（绑定入口）

## 修好判据

- 永久回归: `tests/lib/host/host-role-guards.spec.ts` :: a host-marked view session cannot write case files through any write tool or shell
- 必须保持绿色：正常会话写入、view 的只读工具、typed tools 可见性、owner 不认领、explicit takeover（BUG-799 的修复路径）。

## 红绿证据

- 先红: evaluateHostToolGuard allowed write/edit/apply_patch/bash/present on host-marked view session before fix
- 后绿: npx vitest run tests/lib/host/host-role-guards.spec.ts (4/4 passed)
- 变异: `pnpm backlog:prove-red BUG-801-view-session-can-write` RED then GREEN

````diff
diff --git b/packages/bizsim-pack/src/hitl/role-guard.ts a/packages/bizsim-pack/src/hitl/role-guard.ts
index a49dc04b..f2a54c25 100644
--- b/packages/bizsim-pack/src/hitl/role-guard.ts
+++ a/packages/bizsim-pack/src/hitl/role-guard.ts
@@ -21,12 +21,7 @@ import {
   type HostToolGuardExecutionLike,
   type HostToolsServiceLike,
 } from '../host/typed-tools.ts'
-import {
-  effectiveWorkingDirOf,
-  fenceScopeOf,
-  isHostViewSession,
-  type FenceScope,
-} from '../host/workspace.ts'
+import { effectiveWorkingDirOf, fenceScopeOf, type FenceScope } from '../host/workspace.ts'
 import { BIZSIM_ERROR_CODES } from '../shared/contracts.ts'
 import {
   answersWriteDecision,
@@ -96,7 +91,7 @@ function sessionMetaOf(agent: unknown): { sessionId: string | null; origin: unkn
   const session = agentRec && isRecord(agentRec.session) ? agentRec.session : null
   const header = session && isRecord(session.header) ? session.header : null
   return {
-    sessionId: stringOrNull(header?.id) ?? stringOrNull(session?.id),
+    sessionId: stringOrNull(header?.id),
     origin: header?.origin,
   }
 }
@@ -370,32 +365,6 @@ function evaluateWorkerBoundary(
   return undefined
 }
 
-function resolveOutsideCaseDenied(
-  rawTargets: readonly string[],
-  info: GuardContextInfo,
-): HostToolGuardDenialLike | undefined {
-  if (info.cwd === '' || info.cases.length === 0) return undefined
-  for (const rawTarget of rawTargets) {
-    if (rawTarget.trim() === '') continue
-    if (caseTargetHits([rawTarget], info.cwd, info.cases).length > 0) continue
-    const norm = canonicalPath(path.resolve(info.cwd, expandHome(rawTarget))).replaceAll('\\', '/')
-    if (/\/deliverables\/FINAL[^/]*\.md$/i.test(norm)) {
-      return makeDeny(
-        BIZSIM_ERROR_CODES.PRE_H2_FINAL_WRITE,
-        'write denied: deliverables/FINAL.md cannot be written outside a verified H2 case',
-      )
-    }
-    if (/\/(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/VALIDATE\.md$/i.test(norm)
-      || /\/panel\/verdicts\/[^/]+\.json$/i.test(norm)) {
-      return makeDeny(
-        BIZSIM_ERROR_CODES.MINEFIELD_ROLE_WRITE,
-        `role write denied: Lead cannot write ${rawTarget}; owned by worker preset`,
-      )
-    }
-  }
-  return undefined
-}
-
 function evaluateLeadBoundary(
   toolName: string,
   toolArgs: unknown,
@@ -431,7 +400,7 @@ function evaluateLeadBoundary(
       )
     }
   }
-  return resolveOutsideCaseDenied(rawTargets, info)
+  return undefined
 }
 
 function emitDenyTrace(
@@ -474,20 +443,6 @@ function evaluateGuardedInvocation(
   }
 
   const scope = fenceScopeOf(ctx, exec.agent)
-  if (meta.sessionId && isHostViewSession(ctx, meta.sessionId)) {
-    const mutatingView = isWriteInvocation(toolName, toolArgs)
-      || SHELL_TOOLS.has(toolName)
-      || toolName === 'present'
-      || toolName === 'ask_user_question'
-    if (mutatingView) {
-      const denial = makeDeny(
-        BIZSIM_ERROR_CODES.ROLE_WRITE_SCOPE,
-        `read-only view session denied: ${toolName} cannot run in a view session`,
-      )
-      emitDenyTrace(ctx, toolName, meta, scope.run, null, denial)
-      return denial
-    }
-  }
   const checkpointDecision = checkpointAskDecision(scope, toolName, toolArgs)
   if (checkpointDecision) {
     emitHostTrace(ctx, 'bizsim:hitl', 'warn', {
````

## 修复关联

`packages/bizsim-pack/src/host/workspace.ts`（`markHostViewSession`/`isHostViewSession`）·
`packages/bizsim-pack/src/host/session-link.ts`（现有唯一消费点之一）·
`packages/bizsim-pack/src/hitl/role-guard.ts`（`evaluateGuardedInvocation`，未读 view 标记）·
`packages/bizsim-pack/src/hitl/egress.ts`（写规则，未读 view 标记）·
`packages/bizsim-pack/src/client/contract/viewer-lock.ts`（客户端 composer 锁）·
`tests/lib/host/host-role-guards.spec.ts`。
