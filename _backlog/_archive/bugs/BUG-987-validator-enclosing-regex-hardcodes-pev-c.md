---
status: 已修
opened: 2026-12-23
severity: P0
source: contract
fix: round6-shell-and-host-fences
family: round6-role-guard-scope
review: agent
reviewed: 2026-12-22
reviewer: subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
review_note: pnpm backlog:prove-red BUG-987-validator-enclosing-regex-hardcodes-pev-c: RED (× validator blind-read guard blocks grep and glob on non-c candidate pev lanes 238ms) / prove-red BUG-987-validator-enclosing-regex-hardcodes-pev-c: GREEN (tests/lib/host/host-role-guards.spec.ts :: validator blind-read guard blocks grep and glob on non-c candidate pev lanes); approved by subagent:ecb10744-3705-4e33-b5a4-eb7e7b06ae9d
---

# BUG-987: `VALIDATOR_ENCLOSING_DIRS_RE` hardcodes `/pev/c`, letting validator read `EXECUTE.md` via `grep`/`glob`

## 症状

违反 validator 盲评隔离契约（validator 不得读取 `EXECUTE.md` 推理过程）。当 candidate 的 PEV lane 名称不是 `c`（例如 `candidates/cand-1/pev/pricing/iter-1/EXECUTE.md`）时，validator 会话通过 `grep` 或 `glob` 扫描该目录（即使 `pattern` 为 `'**/EXECUTE.md'`）均被放行；而对照的 `candidates/cand-1/pev/c` 会被正确拒绝。

## 根因

`trigger → mechanism → symptom`：`packages/bizsim-pack/src/hitl/role-guard.ts` 中 `VALIDATOR_ENCLOSING_DIRS_RE` 将路径片段硬编码为 `pev(?:\/c(?:\/iter-\d+)?)?`，而同文件的 `PEV_EXECUTE_RE` 使用的是通配段 `[^/]+`。因此对任意非 `c` 的 lane 目录，`isBlindSearchBlocked` 返回 `false`，且搜索目录本身又不匹配文件级 `PEV_EXECUTE_RE`，导致盲读拦截完全失效。

boundary：validator 仍应允许读取自己可访问的 `VALIDATE.md` 与 `basis/`/`work/` 等非盲评路径；`pev/c` 的拒绝行为保持不变。

## 复现

在包含 `candidates/cand-1/pev/pricing/iter-1/EXECUTE.md` 的临时 case 中，以 `preset: 'validator'`, `origin: 'subagent'` 调用 `evaluateHostToolGuard`：

- `grep { path: 'candidates/cand-1/pev/pricing', pattern: 'secret' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- `glob { path: 'candidates/cand-1/pev/pricing', pattern: '*' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- `glob { path: 'candidates/cand-1/pev/pricing', pattern: '**/EXECUTE.md' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- `grep { path: 'candidates/cand-1/pev/pricing/iter-1', pattern: 'secret' }` → Observed: `ALLOW` / Expected: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`
- Control `grep { path: 'candidates/cand-1/pev/c', pattern: 'secret' }` → Observed: `DENY (BIZSIM_VALIDATOR_BLIND_READ)`

## 本该红的检查

validator 盲读测试夹具仅使用了固定 lane 名 `c`，未覆盖任意 lane 名。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/host/host-role-guards.spec.ts :: validator blind-read guard blocks grep and glob on non-c candidate pev lanes

## 红绿证据

- 先红: 反向补丁回退生产修复后 `tests/lib/host/host-role-guards.spec.ts :: validator blind-read guard blocks grep and glob on non-c candidate pev lanes` 失败（见 `pnpm backlog:prove-red BUG-987-validator-enclosing-regex-hardcodes-pev-c`）。
- 后绿: 恢复修复后同一回归测试通过。
- 变异: `pnpm backlog:prove-red BUG-987-validator-enclosing-regex-hardcodes-pev-c`（反向补丁见下）。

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

- `packages/bizsim-pack/src/hitl/role-guard.ts`（`VALIDATOR_ENCLOSING_DIRS_RE`, `isBlindSearchBlocked`, `evaluateValidatorRead`）
- `tests/lib/host/host-role-guards.spec.ts`
