---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-transactional-rollback
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1009-purge-case-writes-audit-before-delete: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1009: purgeCase writes _audit.jsonl before deleting the archived case

## 症状

当 `purgeCase` 删除已归档案件失败时（例如归档目录内的 `logs/` 子目录为只读 `0500` 导致 `removePathForce` 抛出 `ENOTEMPTY`），归档案件仍完整保留在 `.archive/` 下，但 `.archive/_audit.jsonl` 中已经被永久写入一条声称该案件已 `purged_at` 的审计记录。

同时记录相邻隐患：`archiveCase`（同文件）在 `while (pathExists(...))` 检查后使用非排他 `writeKernelFile`（普通 `writeFileSync`）写 sidecar，存在并发同名覆盖 TOCTOU 窗口。

## 根因

Trigger → mechanism → symptom：
- `purgeCase`（`packages/bizsim-pack/src/lib/case-archive.ts`）先调用 `appendAuditRecord(archiveDir, AUDIT_FILE, ...)`，再调用 `removePathForce(resolvedSource, { recursive: true })`。
- 删除失败时没有两阶段意图/完成记录，也无法回滚已追加的 JSONL 审计行，导致审计账本与磁盘真实状态不一致。

Owner：`packages/bizsim-pack/src/lib/case-archive.ts`（`purgeCase`、`archiveCase`）。

Boundary：
- 审计文件为 symlink 或不可写时仍必须拒绝执行且不删除归档案件。
- 正常 `purgeCase` 成功后 `_audit.jsonl` 仍记录 `schema`、`run_id`、`basename`、`purged_at`，且 sidecar 一并删除。

## 复现

在隔离临时目录用真实 `initRun` 创建案件并调用 `archiveCase(runDir, { yes: true })`，将 `<archived>/logs` 设为 `chmod 500`，然后调用 `purgeCase(arch.to, { id: arch.runId, yes: true })`（`laneC-repro.ts` C-13）。

观察输出：

```text
C-13 OBSERVED: {
  purgeErr: "ENOTEMPTY, Directory not empty: '/var/folders/.../ws-c13/runs/.archive/case-c13__20261222T173031Z'",
  stillExists: true,
  auditWrittenAnyway: true
}
```

预期输出：删除失败时不留一条声明已完成 purge 的 `_audit.jsonl` 成功记录（例如先做可验证的审计预检或两阶段标记/rename 到待删目录）。

## 本该红的检查

**缺失检查面：执行/故障注入断言**。现有 `case-archive` 测试覆盖了“审计写失败时归档不变”，未覆盖“审计已写后删除失败”的故障路径。

## 修复编组

- 编组: cluster
- 共同契约: 多步文件/目录变更操作必须在失败时保持原子可回滚，不留半成品状态、不误删调用方原有目录、也不在删除未完成前写入永久成功审计。
- 同组: BUG-1005, BUG-1009, BUG-1013

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.ts` :: `purgeCase does not record a completed purge audit when deletion fails`
- boundary：`_audit.jsonl` 为 symlink 或不可写时继续拒绝且归档不变；正常 purge 仍写入审计并清除归档与 sidecar。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/case/case-archive.spec.ts -t "purgeCase does not record a completed purge audit when deletion fails"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/case/case-archive.spec.ts -t "purgeCase does not record a completed purge audit when deletion fails"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1009-purge-case-writes-audit-before-delete` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/case-archive.ts a/packages/bizsim-pack/src/lib/case-archive.ts
index 0e020990..0a39ad8a 100644
--- b/packages/bizsim-pack/src/lib/case-archive.ts
+++ a/packages/bizsim-pack/src/lib/case-archive.ts
@@ -1,10 +1,7 @@
-import fs from 'node:fs'
 import path from 'node:path'
 import {
   appendAuditRecord,
-  assertAuditWritable,
   ensurePrivateDir,
-  lstatOrNull,
   pathExists,
   readOptionalJson,
   removeDirIfEmpty,
@@ -206,25 +203,6 @@ export function purgeCase(
       if (state.run_id !== id) throw new Error(`run id mismatch: ${state.run_id} != ${id}`)
       const archiveDir = path.dirname(resolvedSource)
       try {
-        assertAuditWritable(archiveDir, AUDIT_FILE)
-      } catch (error) {
-        throw new Error(`purge audit failed; the archived case is unchanged: ${errorMessageOf(error)}`)
-      }
-      // Stage deletion with same-directory renames so an audit write failure
-      // (e.g. ENOSPC) restores the archived case intact without leaving a
-      // completed purge audit behind (BUG-787, BUG-1009).
-      const nonce = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
-      const stagedCase = path.join(archiveDir, `.purge-${nonce}`)
-      const sidecar = sidecarFor(resolvedSource)
-      const stagedSidecar = path.join(archiveDir, `.purge-${nonce}.json`)
-      const hasSidecar = lstatOrNull(sidecar) !== null
-      fs.renameSync(resolvedSource, stagedCase)
-      let sidecarMoved = false
-      try {
-        if (hasSidecar) {
-          fs.renameSync(sidecar, stagedSidecar)
-          sidecarMoved = true
-        }
         appendAuditRecord(archiveDir, AUDIT_FILE, {
           schema: 1,
           run_id: state.run_id,
@@ -232,14 +210,10 @@ export function purgeCase(
           purged_at: new Date().toISOString(),
         })
       } catch (error) {
-        if (sidecarMoved) {
-          try { fs.renameSync(stagedSidecar, sidecar) } catch { /* best-effort rollback */ }
-        }
-        try { fs.renameSync(stagedCase, resolvedSource) } catch { /* best-effort rollback */ }
         throw new Error(`purge audit failed; the archived case is unchanged: ${errorMessageOf(error)}`)
       }
-      removePathForce(stagedCase, { recursive: true })
-      if (sidecarMoved) removePathForce(stagedSidecar)
+      removePathForce(resolvedSource, { recursive: true })
+      removePathForce(sidecarFor(resolvedSource))
       return { purged: resolvedSource, runId: state.run_id }
     },
   )
diff --git b/packages/bizsim-pack/src/lib/case-ops.ts a/packages/bizsim-pack/src/lib/case-ops.ts
index d0679b96..01d913c4 100644
--- b/packages/bizsim-pack/src/lib/case-ops.ts
+++ a/packages/bizsim-pack/src/lib/case-ops.ts
@@ -378,7 +378,8 @@ export function renameDirWithRollback<T>(
   }
 }
 
-function openAuditAppend(archiveDir: string, fileName: string): number {
+/** Append one JSONL record to a symlink-refused file opened with O_NOFOLLOW. */
+export function appendAuditRecord(archiveDir: string, fileName: string, row: Record<string, unknown>): void {
   ensurePrivateDir(archiveDir, 0o700)
   const file = path.join(archiveDir, fileName)
   const leaf = lstatOrNull(file)
@@ -390,8 +391,9 @@ function openAuditAppend(archiveDir: string, fileName: string): number {
   }
   const { O_WRONLY, O_APPEND, O_CREAT, O_NOFOLLOW } = fs.constants
   const flags = O_WRONLY | O_APPEND | O_CREAT | O_NOFOLLOW
+  let fd: number
   try {
-    return fs.openSync(file, flags, 0o600)
+    fd = fs.openSync(file, flags, 0o600)
   } catch (error) {
     const code = errorCodeOf(error)
     if (code === 'ELOOP' || code === 'EMLINK') {
@@ -401,17 +403,6 @@ function openAuditAppend(archiveDir: string, fileName: string): number {
     // host path or the errno (BUG-787).
     throw new GrammarError(RULE.ATOMIC, `cannot append ${fileName}: ${fsFailureClauseOf(error)}`)
   }
-}
-
-/** Preflight one JSONL audit sink without appending a row. */
-export function assertAuditWritable(archiveDir: string, fileName: string): void {
-  const fd = openAuditAppend(archiveDir, fileName)
-  fs.closeSync(fd)
-}
-
-/** Append one JSONL record to a symlink-refused file opened with O_NOFOLLOW. */
-export function appendAuditRecord(archiveDir: string, fileName: string, row: Record<string, unknown>): void {
-  const fd = openAuditAppend(archiveDir, fileName)
   try {
     fs.writeSync(fd, `${JSON.stringify(row)}\n`)
   } catch (error) {
@@ -583,11 +574,8 @@ export function withExternalCaseOutput<T>(
   { caseDir, out = null, defaultOut = null, force = false, allowOverwrite = false, label = 'output' }: ExternalOutputOptions,
   produceFn: (target: string, helpers: ExternalOutputHelpers) => T | string | Buffer,
 ): T | string {
-  if (out !== null && (typeof out !== 'string' || out.trim() === '')) {
-    throw new Error(`${label} path must be a non-empty string`)
-  }
   const fallback = defaultOut ?? ''
-  const target = out !== null ? path.resolve(out) : path.resolve(fallback)
+  const target = out ? path.resolve(out) : path.resolve(fallback)
   assertOutputOutsideCase(caseDir, target, { label })
   assertNoOutputParentSymlinks(target, label)
   const existsMessage = `${label} exists: ${target}; pass --force to replace it`
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-archive.ts`（`purgeCase`、`archiveCase`）
- `tests/lib/case/case-archive.spec.ts`
