---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-host-fences-and-session-lifecycle
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
review_note: backlog:prove-red BUG-1071-panelist-verdict-wedge-str-replace-and-basedir RED -> GREEN; APPROVED by subagent:8c6c6969-6188-4eaf-bdc4-11d845269dc6
---

# BUG-1071: role-guard tools/result release omits str_replace_editor and reverses baseDir precedence

## 症状

After a panelist first verdict write fails before creating the file, it can be permanently blocked from writing its corrected verdict path for the rest of the host process (`BIZSIM_ROLE_WRITE_SCOPE: panelist session already owns a different verdict file`).

## 根因

`packages/bizsim-pack/src/hitl/role-guard.ts` (`installHostToolGuards` vs `evaluateGuardedInvocation`): (1) `tools/result` checks `if (!WRITE_TOOLS.has(toolName)) return`, omitting `str_replace_editor` even though `isWriteInvocation` reserves `ownedVerdicts` for non-`view` `str_replace_editor` calls; (2) `baseDir` puts `scope.run ?? scope.cases[0] ?? scope.workspace` before `effectiveWorkingDirOf`, reversing `evaluateGuardedInvocation` precedence. Boundary: successful writes and other panelist sessions remain locked.

## 复现

- `str_replace_editor(create, "panel/verdicts/market.json")` allowed → `tools/result { isError: true }` → retry `financial.json` → `BIZSIM_ROLE_WRITE_SCOPE`.
- `write("runs/case-b/panel/verdicts/tech.json")` with `effectiveWorkingDirOf = ws` allowed → `tools/result { isError: true }` → retry `ops.json` → `BIZSIM_ROLE_WRITE_SCOPE`.

## 本该红的检查

`panelist` 失败回滚测试未覆盖 `str_replace_editor` 与 `effectiveWorkingDirOf !== scope.cases[0]` 相对路径场景。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/host/round7-host-fences.spec.ts` :: `releases panelist verdict reservation on failed str_replace_editor and cwd-relative writes`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "releases panelist verdict reservation on failed str_replace_editor and cwd-relative writes" tests/lib/host/round7-host-fences.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1071-panelist-verdict-wedge-str-replace-and-basedir`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/hitl/role-guard.ts a/packages/bizsim-pack/src/hitl/role-guard.ts
index 50483ce4..a432a018 100644
--- b/packages/bizsim-pack/src/hitl/role-guard.ts
+++ a/packages/bizsim-pack/src/hitl/role-guard.ts
@@ -641,14 +641,13 @@ export function installHostToolGuards(ctx: HostRoleGuardContext): () => void {
   const offResult = maybeOn?.('tools/result', (exec, result) => {
     if (!isRecord(result) || result.isError !== true || !isRecord(exec)) return
     const toolName = typeof exec.name === 'string' ? exec.name : ''
-    if (!WRITE_TOOLS.has(toolName) && toolName !== 'str_replace_editor') return
-    if (toolName === 'str_replace_editor' && isRecord(exec.arguments) && exec.arguments.command === 'view') return
+    if (!WRITE_TOOLS.has(toolName)) return
     const meta = sessionMetaOf(exec.agent)
     const ownerKey = meta.sessionId ?? ANONYMOUS_PANELIST_KEY
     const reserved = ownedVerdicts.get(ownerKey)
     if (!reserved) return
     const scope = fenceScopeOf(ctx, exec.agent)
-    const baseDir = effectiveWorkingDirOf(ctx, exec.agent) ?? scope.run ?? scope.workspace ?? scope.cases[0] ?? ''
+    const baseDir = scope.run ?? scope.cases[0] ?? scope.workspace ?? effectiveWorkingDirOf(ctx, exec.agent) ?? ''
     const rawPaths = argPathsOf(toolName, exec.arguments)
     const matchingTarget = rawPaths
       .map(raw => canonicalPath(baseDir !== '' ? path.resolve(baseDir, expandHome(raw)) : path.resolve(expandHome(raw))))
```

## 修复关联

- `tests/lib/host/round7-host-fences.spec.ts`
- fix change: `round7-host-fences-and-session-lifecycle`
- `packages/bizsim-pack/src/hitl/role-guard.ts` (`installHostToolGuards`, `evaluateGuardedInvocation`)
- 来源：Round 7 Hunter #1。
