---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-shell-and-host-fences
family: round6-role-guard-scope
review: agent
reviewed: 2026-12-22
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red BUG-993-panelist-owned-verdicts-poisoned-pre-commit: RED (× failed or rejected panelist write does not permanently poison ownedVerdicts 137ms) / prove-red BUG-993-panelist-owned-verdicts-poisoned-pre-commit: GREEN (tests/lib/host/host-role-guards.spec.ts :: failed or rejected panelist write does not permanently poison ownedVerdicts); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-993: `evaluatePanelistWrite` mutates `ownedVerdicts` pre-commit, poisoning ownership on failed writes

## 症状

违反守卫无副作用原则（被后续守卫拒绝或执行失败的调用不得永久改变授权状态）。当一个 panelist 会话首次尝试写入 `panel/verdicts/typo.json` 通过了 `role-guard` 但随后被其他 guard 拒绝或执行失败（文件未创建）时，它再重试写入 `panel/verdicts/real.json` 会被永久拒绝。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/role-guard.ts` 的 `evaluatePanelistWrite` 在同步 pre-execute guard 阶段直接执行 `ownedVerdicts.set(ownerKey, hits[0].canonTarget)`，早于工具真正执行与落盘。一旦首写未成功（如拼写错误被其他校验拒绝、磁盘错误或 `apply_patch` preflight 失败），内存映射中仍锁定了那个从未落盘的路径。

boundary：panelist 成功写入自己拥有的 verdict 文件后，仍须禁止其再去写第二个不同 verdict 文件或他人拥有的 verdict 文件。

## 复现

1. 用空 `owned = new Map()` 调用 `evaluateHostToolGuard` 模拟 panelist `pan-1` 写入 `panel/verdicts/typo.json`（假设随后执行失败，文件未写入磁盘）。
2. 再次调用 `evaluateHostToolGuard` 模拟 `pan-1` 写入 `panel/verdicts/real.json`。

- Observed: 第一次返回 `ALLOW` 且 `owned.get('pan-1')` 已被设为 `.../panel/verdicts/typo.json`；第二次返回 `DENY (BIZSIM_ROLE_WRITE_SCOPE: role write denied: panelist session already owns a different verdict file)`。
- Expected: 第一次未落盘时不应永久锁定 `ownedVerdicts`，第二次应被允许（待真正写入成功后再锁定）。

## 本该红的检查

现有 panelist 单 verdict 归属测试仅覆盖“成功写入第一个后再写第二个”场景，未覆盖首写失败/未提交场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/host/host-role-guards.spec.ts :: failed or rejected panelist write does not permanently poison ownedVerdicts

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/host/host-role-guards.spec.ts :: failed or rejected panelist write does not permanently poison ownedVerdicts` 失败（见 `pnpm backlog:prove-red BUG-993-panelist-owned-verdicts-poisoned-pre-commit`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-993-panelist-owned-verdicts-poisoned-pre-commit`（反向补丁见下）。

```diff
diff --git b/packages/bizsim-pack/src/hitl/role-guard.ts a/packages/bizsim-pack/src/hitl/role-guard.ts
index a432a018..f1999091 100644
--- b/packages/bizsim-pack/src/hitl/role-guard.ts
+++ a/packages/bizsim-pack/src/hitl/role-guard.ts
@@ -51,10 +51,7 @@ const CRITIC_WORK_FILE_RE = /^work\/red-team\.md$/i
 const PANEL_VERDICT_FILE_RE = /^panel\/verdicts\/[^/]+\.json$/i
 const PANEL_VERDICTS_DIR_RE = /^panel\/verdicts(?:\/.*)?$/i
 const PANELIST_ENCLOSING_DIRS_RE = /^(?:\.|panel)$/i
-const VALIDATOR_ENCLOSING_DIRS_RE = new RegExp(
-  '^(?:\\.|panel|pev(?:/[^/]+(?:/iter-\\d+)?)?|candidates(?:/[^/]+(?:/pev(?:/[^/]+(?:/iter-\\d+)?)?)?)?)$',
-  'i',
-)
+const VALIDATOR_ENCLOSING_DIRS_RE = /^(?:\.|panel|pev(?:\/[^/]+(?:\/iter-\d+)?)?|candidates(?:\/[^/]+(?:\/pev(?:\/c(?:\/iter-\d+)?)?)?)?)$/i
 const PEV_VALIDATE_RE = /^(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/VALIDATE\.md$/i
 const PEV_EXECUTE_RE = /^(?:candidates\/[^/]+\/)?pev\/[^/]+\/iter-\d+\/EXECUTE\.md$/i
 const FINAL_DELIVERABLE_RE = /^deliverables\/FINAL[^/]*\.md$/i
@@ -603,29 +600,6 @@ function resolveGuardToolsService(
   return null
 }
 
-/** Release a panelist's verdict reservation when a tool write failed before creating the file. */
-export function releasePanelistVerdictOnFailure(
-  ownedVerdicts: Map<string, string>,
-  sessionId: string | null | undefined,
-  caseDirs: string | readonly string[] | null | undefined,
-  relOrTarget: string | null | undefined,
-): boolean {
-  const ownerKey = sessionId ?? ANONYMOUS_PANELIST_KEY
-  const reserved = ownedVerdicts.get(ownerKey)
-  if (!reserved) return false
-  if (typeof relOrTarget !== 'string' || relOrTarget === '') return false
-  if (canonicalPath(relOrTarget) !== reserved) return false
-  const dirs = typeof caseDirs === 'string'
-    ? [caseDirs]
-    : Array.isArray(caseDirs) ? caseDirs : []
-  for (const caseDir of dirs) {
-    if (typeof caseDir !== 'string' || caseDir === '') continue
-    const rel = path.relative(canonicalPath(caseDir), reserved).replaceAll('\\', '/')
-    if (rel && !rel.startsWith('..') && caseFiles(caseDir).exists(rel)) return false
-  }
-  return ownedVerdicts.delete(ownerKey)
-}
-
 /**
  * Mount the unified monotonic `ctx.tools.guard()` fence on DSH `ToolsService`,
  * returning an idempotent disposer for clean plugin-fiber teardown.
@@ -635,33 +609,11 @@ export function installHostToolGuards(ctx: HostRoleGuardContext): () => void {
   if (!tools) return () => {}
   const ownedVerdicts = new Map<string, string>()
   const disposeGuard = tools.guard(execution => evaluateHostToolGuard(ctx, execution, ownedVerdicts))
-  const maybeOn = isRecord(ctx) && typeof ctx.on === 'function'
-    ? (ctx.on as (event: string, listener: (exec: unknown, result: unknown) => void) => unknown)
-    : null
-  const offResult = maybeOn?.('tools/result', (exec, result) => {
-    if (!isRecord(result) || result.isError !== true || !isRecord(exec)) return
-    const toolName = typeof exec.name === 'string' ? exec.name : ''
-    if (!WRITE_TOOLS.has(toolName)) return
-    const meta = sessionMetaOf(exec.agent)
-    const ownerKey = meta.sessionId ?? ANONYMOUS_PANELIST_KEY
-    const reserved = ownedVerdicts.get(ownerKey)
-    if (!reserved) return
-    const scope = fenceScopeOf(ctx, exec.agent)
-    const baseDir = scope.run ?? scope.cases[0] ?? scope.workspace ?? effectiveWorkingDirOf(ctx, exec.agent) ?? ''
-    const rawPaths = argPathsOf(toolName, exec.arguments)
-    const matchingTarget = rawPaths
-      .map(raw => canonicalPath(baseDir !== '' ? path.resolve(baseDir, expandHome(raw)) : path.resolve(expandHome(raw))))
-      .find(target => target === reserved)
-    if (!matchingTarget) return
-    const caseDirs = scope.run ? [scope.run, ...scope.cases] : scope.cases
-    releasePanelistVerdictOnFailure(ownedVerdicts, meta.sessionId, caseDirs, matchingTarget)
-  })
   let disposed = false
   return () => {
     if (disposed) return
     disposed = true
     ownedVerdicts.clear()
-    if (typeof offResult === 'function') (offResult as () => void)()
     disposeGuard()
   }
 }
```

## 修复关联

- `packages/bizsim-pack/src/hitl/role-guard.ts`（`evaluatePanelistWrite`, `installHostToolGuards`）
- `tests/lib/host/host-role-guards.spec.ts`
