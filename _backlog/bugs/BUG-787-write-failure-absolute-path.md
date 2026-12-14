---
status: 已落修
opened: 2026-12-14
severity: P2
fix: write-failure-identity
family: diagnostic-identity
---

# BUG-787: A failed audit or atomic write leaks the host absolute path and raw errno

## 症状

`logs/checks.md` 是目录或符号链接时，`bsim check` 的失败行把宿主机绝对路径和内核 errno
直接写给用户：

~~~text
bsim: could not append the check audit row: G19: append failed for checks.md: EISDIR: illegal operation on a directory, open '/var/folders/.../case/logs/checks.md'

bsim: could not append the check audit row: G18: /private/var/folders/.../case/logs/checks.md is a symlink -> /etc/hosts; refusing to write through it
~~~

`bsim publish` / `bsim rerun` / `bsim research plan` 的失败也有同样的形状（`G19: ... EACCES:
... '/var/.../plan.json.<pid>.<rand>.tmp'`）。

契约：`CHARTER.md §3`「a gate returns data, never a raw fs exception」；BUG-775/778 已把
「命名 artifact 一次、不泄绝对路径/parser 文本」用于 gate 和 CLI 读路径，audit/writer 失败
路径仍保留 `errorMessageOf(error)` 的宿主细节。

## 根因

`packages/bizsim-pack/src/lib/write.ts::writeAtomic` 的 `GrammarError` 用
`errorMessageOf(error)` 拼 `atomic write failed for <basename>: <raw errno + absolute path>`；
`appendContained` 与 `appendCheckLog` 复用同一段文本。`errorMessageOf` 保留 Node 的
`open '<absolute>'`。owner 是 `write.ts` 的错误渲染，不是某个命令。

falsifier：把 `write.ts` 的句子换回 `errorMessageOf`、把 containment walker 换回绝对
`cursor`（即卡末反向补丁），命名回归立刻在「no host path」断言处变红。

边界：错误仍必须点名 run-relative artifact（`logs/checks.md`、`research/plan.json`）和类别
（directory/symlink/permission/atomic failure）；仍必须保留 rule id（G18/G19/G20）；不得
把绝对路径、临时文件名、`EISDIR/ENOENT` 原文暴露给用户。只读/成功路径不变。

## 复现

~~~sh
rm <case>/logs/checks.md && mkdir <case>/logs/checks.md
node packages/bizsim-pack/scripts/bsim/cli.mjs check <case> --gate structure 2>&1 | tail -1
# bsim: could not append the check audit row: G19: append failed for checks.md: EISDIR: ...
#   open '/var/folders/.../case/logs/checks.md'

rm <case>/logs/checks.md && ln -s /etc/hosts <case>/logs/checks.md
node packages/bizsim-pack/scripts/bsim/cli.mjs check <case> --gate structure 2>&1 | tail -1
# G18: /private/var/.../logs/checks.md is a symlink -> /etc/hosts
~~~

## 本该红的检查

`tests/cli/commands-errors.spec.ts` 覆盖 status/research/case-tar 等读路径，没有覆盖
`appendCheckLog` / `writeAtomic` 的失败；`tests/lib/gates/artifact-gates.spec.ts` 的
「names rule and artifact exactly once」只测 gate 返回的 `GrammarError`，不测 CLI 包装后的
绝对路径。BUG-775/778 的永久回归因此没有覆盖 audit sink。

## 修复编组

- 编组: solo
- 共同契约: 错误文本只命名 run-relative artifact 与失败类别，不暴露宿主路径、临时名或 errno 原文。
- 同组: —
- 不并组: BUG-781..786（提交边界；它们的修复会触发这些文本，但错误渲染是独立 owner）

## 修好判据

- 永久回归: `tests/cli/commands-errors.spec.ts` :: `a failed audit append names the artifact, not the host path`
- 边界: 正常 audit 成功行、G18/G19/G20 rule id、错误类别（directory/symlink/permission）保持不变；
  不含 ` /var/`、`/private/`、`/Users/`、`EISDIR`、`ENOENT`、`.tmp`。

## 红绿证据

- 先红: `tests/cli/commands-errors.spec.ts :: a failed audit append names the artifact, not the host path`
  在修复前失败于 `no host path, errno, or temp name`，收到
  `G19: append failed for checks.md: EISDIR: ... open '/var/folders/.../logs/checks.md'`；
  符号链接分支同时泄漏 `/private/var/...`，`research plan` 的派生写泄漏 `.tmp`（实测）。
- 后绿: 同一条用例通过（`logs/checks.md`、`research/RESEARCH_PLAN.md` + `G18/G19` + 类别，
  无宿主路径/errno/临时名）；`pnpm test` 305 files / 2900 cases 全绿；`pnpm verify --strict-warnings`
  32 gates PASS（四条证据线全 ✅）。
- 变异: `pnpm backlog:prove-red BUG-787-write-failure-absolute-path` → RED then GREEN
  （下方反向补丁在一次性 worktree 中应用后，上面那条用例重新变红）。

```diff
diff --git b/packages/bizsim-pack/src/lib/paths.ts a/packages/bizsim-pack/src/lib/paths.ts
index 1c00d396..20900653 100644
--- b/packages/bizsim-pack/src/lib/paths.ts
+++ a/packages/bizsim-pack/src/lib/paths.ts
@@ -124,18 +124,13 @@ function uncollapsedRelative(raw: string, resolvedRoot: string, canonicalRoot: s
 
 function walkContainedSegments(
   canonicalRoot: string,
+  resolvedRoot: string,
   rawRel: string,
   targetPath: string,
   rejectSymlinks: boolean,
   requireDirectory = false,
 ): string {
   let cursor = canonicalRoot
-  // A diagnostic names the run-relative artifact, never the host's absolute
-  // path: the walker is the one place every write refusal is rendered (BUG-787).
-  const shown = (absolute: string): string => {
-    const rel = path.relative(canonicalRoot, absolute)
-    return rel === '' ? targetPath : rel.split(path.sep).join('/')
-  }
   for (const part of rawRel.split(path.sep)) {
     if (part === '' || part === '.') continue
     if (part === '..') {
@@ -160,15 +155,15 @@ function walkContainedSegments(
         linkTarget = 'unresolved'
       }
       if (rejectSymlinks) {
-        throw new GrammarError(RULE.SYMLINK, `${shown(cursor)} is a symlink -> ${linkTarget}; refusing to write through it`)
+        throw new GrammarError(RULE.SYMLINK, `${cursor} is a symlink -> ${linkTarget}; refusing to write through it`)
       }
       const hop = canonicalPath(cursor)
       if (!insidePath(canonicalRoot, hop)) {
-        throw new GrammarError(RULE.SYMLINK, `symlink ${shown(cursor)} -> ${linkTarget} leaves the case root; refusing to write through it`)
+        throw new GrammarError(RULE.SYMLINK, `symlink ${cursor} -> ${linkTarget} leaves the case root (${resolvedRoot})`)
       }
       cursor = hop
     } else if (stat !== null && requireDirectory && !stat.isDirectory()) {
-      throw new GrammarError(RULE.CONTAINMENT, `${shown(cursor)} is not a directory; a case path is a chain of real directories`)
+      throw new GrammarError(RULE.CONTAINMENT, `${cursor} is not a directory; a case path is a chain of real directories`)
     }
   }
   return cursor
@@ -202,7 +197,7 @@ export function assertContainedPath(
     }
     throw new GrammarError(RULE.CONTAINMENT, `presented file is outside the case: ${targetPath}`)
   }
-  const walked = walkContainedSegments(canonicalRoot, rawRel, targetPath, rejectSymlinks, requireDirectory)
+  const walked = walkContainedSegments(canonicalRoot, resolvedRoot, rawRel, targetPath, rejectSymlinks, requireDirectory)
   const canonicalTarget = canonicalPath(walked)
   const rel = path.relative(canonicalRoot, canonicalTarget)
   if ((!allowRoot && rel === '') || rel.startsWith('..') || path.isAbsolute(rel)) {
diff --git b/packages/bizsim-pack/src/lib/read.ts a/packages/bizsim-pack/src/lib/read.ts
index 7cce3c79..c0f440d1 100644
--- b/packages/bizsim-pack/src/lib/read.ts
+++ a/packages/bizsim-pack/src/lib/read.ts
@@ -10,7 +10,7 @@
 import fs from 'node:fs'
 import path from 'node:path'
 import { assertContainedPath, type ContainedPath } from './paths.ts'
-import { assertNever, errorCodeOf, errorMessageOf, fsFailureCategoryOf, isRecord } from './value.ts'
+import { assertNever, errorCodeOf, errorMessageOf, isRecord } from './value.ts'
 
 export interface ReadTextOk {
   readonly ok: true
@@ -114,10 +114,8 @@ export function readTextResult(runDir: string, target: string): ReadTextResult {
     const code = errorCodeOf(error)
     // A directory or a permission failure is named as the artifact, never as a
     // kernel errno: the gates that read JSON directly owe the same sentence the
-    // rest of the case reader uses (BUG-744), and reads and writes share one
-    // classifier rather than each keeping its own errno table (BUG-787).
-    const category = fsFailureCategoryOf(error)
-    const kind = category === 'directory' ? 'a directory' : category === 'permission' ? 'unreadable' : null
+    // rest of the case reader uses (BUG-744).
+    const kind = code === 'EISDIR' ? 'a directory' : code === 'EACCES' || code === 'EPERM' ? 'unreadable' : null
     const shown = path.relative(path.resolve(runDir), resolved).replaceAll('\\', '/') || target
     const err = kind !== null
       ? Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
@@ -203,8 +201,7 @@ export function caseFiles(runDir: string): CaseFilesHandle {
         // kernel errno the operator has to decode (CHARTER §3), and never a
         // host path: the diagnostic carries the run-relative artifact (BUG-744).
         const code = errorCodeOf(error)
-        const category = fsFailureCategoryOf(error)
-        const kind = category === 'directory' ? 'a directory' : category === 'permission' ? 'unreadable' : null
+        const kind = code === 'EISDIR' ? 'a directory' : code === 'EACCES' || code === 'EPERM' ? 'unreadable' : null
         if (kind !== null) {
           const shown = path.relative(root, resolved).replaceAll('\\', '/') || target
           throw Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
diff --git b/packages/bizsim-pack/src/lib/value.ts a/packages/bizsim-pack/src/lib/value.ts
index 80906960..a997a6e5 100644
--- b/packages/bizsim-pack/src/lib/value.ts
+++ a/packages/bizsim-pack/src/lib/value.ts
@@ -34,41 +34,6 @@ export function errorMessageOf(error: unknown): string {
   return error instanceof Error ? error.message : asText(error)
 }
 
-/** The coarse class of a failed case-file operation, shared by read and write surfaces. */
-export type FsFailureCategory = 'directory' | 'permission' | 'symlink' | 'space' | 'missing' | 'unknown'
-
-/**
- * Classify a filesystem failure by its cause, never by its rendered message.
- *
- * The kernel's text carries the host's absolute path and the errno name, which a
- * case diagnostic may not carry: it owes the run-relative artifact and a bounded
- * class (CHARTER §3). The reader and the writer ask this one function, so the two
- * surfaces cannot drift into two vocabularies (BUG-787).
- * @param error - the thrown fs failure
- * @returns the class a sentence may name
- */
-export function fsFailureCategoryOf(error: unknown): FsFailureCategory {
-  switch (errorCodeOf(error)) {
-    case 'EISDIR':
-      return 'directory'
-    case 'EACCES':
-    case 'EPERM':
-    case 'EROFS':
-      return 'permission'
-    case 'ELOOP':
-    case 'EMLINK':
-      return 'symlink'
-    case 'ENOSPC':
-    case 'EDQUOT':
-      return 'space'
-    case 'ENOENT':
-    case 'ENOTDIR':
-      return 'missing'
-    default:
-      return 'unknown'
-  }
-}
-
 /** Safely coerce an arbitrary value into text while preserving JS `toString()` semantics. */
 export function asText(value: unknown, fallback = ''): string {
   if (value === null || value === undefined) return fallback
diff --git b/packages/bizsim-pack/src/lib/write.ts a/packages/bizsim-pack/src/lib/write.ts
index c4e041dd..99bd0a46 100644
--- b/packages/bizsim-pack/src/lib/write.ts
+++ a/packages/bizsim-pack/src/lib/write.ts
@@ -10,7 +10,7 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { GrammarError, RULE } from './document.ts'
 import { archivedReplacementHint, assertContainedPath, assertRealPath, type ContainedPath } from './paths.ts'
-import { asText, errorCodeOf, errorMessageOf, fsFailureCategoryOf } from './value.ts'
+import { asText, errorCodeOf, errorMessageOf } from './value.ts'
 
 export type RenameSyncFn = (oldPath: fs.PathLike, newPath: fs.PathLike) => void
 
@@ -39,37 +39,6 @@ function tempFor(file: string): string {
   return `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
 }
 
-/**
- * The failure clause a case-file write may show.
- *
- * An fs failure is named by class; its kernel text is never shown because it
- * carries the host's absolute path, the temp name, and the errno (BUG-787). A
- * caller's own error (an injected rename hook, a refused mode) has no `code` and
- * keeps its sentence: it is not the host talking.
- */
-function failureClauseOf(error: unknown): string {
-  if (errorCodeOf(error) === undefined) return errorMessageOf(error)
-  switch (fsFailureCategoryOf(error)) {
-    case 'directory':
-      return 'it is a directory, not a regular file'
-    case 'permission':
-      return 'permission denied'
-    case 'symlink':
-      return 'refusing to write through a symlink'
-    case 'space':
-      return 'the volume is out of space'
-    case 'missing':
-      return 'a parent directory is missing or not a directory'
-    default:
-      return 'the write failed'
-  }
-}
-
-/** One sentence for a failed case-file write: the run-relative artifact and the class. */
-function writeFailureText(rel: string, error: unknown, verb: 'write' | 'append'): string {
-  return `cannot ${verb} ${rel}: ${failureClauseOf(error)}`
-}
-
 /** Refuse to recreate a missing/archived case root directory on late writes. */
 function assertExistingRootDir(rootDir: string): void {
   const resolved = path.resolve(rootDir)
@@ -133,7 +102,7 @@ export function writeAtomic(rootDir: string, targetFile: string, content: unknow
   } catch (error) {
     fs.rmSync(tmp, { force: true })
     if (error instanceof GrammarError) throw error
-    throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'write'))
+    throw new GrammarError(RULE.ATOMIC, `atomic write failed for ${path.basename(target)}: ${errorMessageOf(error)}`)
   }
   return target
 }
@@ -162,10 +131,8 @@ export function writeTransaction(
   })
   const temps: string[] = []
   const renamed: CommitPlan[] = []
-  let current: CommitPlan | null = null
   try {
     for (const plan of plans) {
-      current = plan
       ensureSubdirBelowRoot(rootDir, plan.rel)
       plan.tmp = tempFor(plan.file)
       fs.writeFileSync(plan.tmp, plan.text, { encoding: 'utf8', mode: 0o600 })
@@ -173,7 +140,6 @@ export function writeTransaction(
       temps.push(plan.tmp)
     }
     for (const plan of plans) {
-      current = plan
       rename(plan.tmp, plan.file)
       renamed.push(plan)
     }
@@ -190,7 +156,7 @@ export function writeTransaction(
           fs.rmSync(plan.file, { force: true })
         }
       } catch (rollbackError) {
-        rollbackErrors.push(`${plan.rel}: ${failureClauseOf(rollbackError)}`)
+        rollbackErrors.push(`${path.basename(plan.file)}: ${errorMessageOf(rollbackError)}`)
       } finally {
         fs.rmSync(rollbackTmp, { force: true })
       }
@@ -202,10 +168,7 @@ export function writeTransaction(
       throw error
     }
     const suffix = rollbackErrors.length > 0 ? ` (rollback failed: ${rollbackErrors.join('; ')})` : ''
-    // The failing artifact is the one whose temp or rename broke: a caller with
-    // four entries needs to know which one, and never the host path (BUG-787).
-    const rel = current?.rel ?? 'the commit'
-    throw new GrammarError(RULE.TRANSACTION, `cannot commit ${rel}: ${failureClauseOf(error)}${suffix}`)
+    throw new GrammarError(RULE.TRANSACTION, `transaction commit failed: ${errorMessageOf(error)}${suffix}`)
   }
   return plans.map(plan => plan.file)
 }
@@ -233,19 +196,19 @@ export function appendContained(rootDir: string, targetFile: string, content: un
     if (error instanceof GrammarError) throw error
     const code = errorCodeOf(error)
     if (code === 'ELOOP' || code === 'EMLINK') {
-      throw new GrammarError(RULE.SYMLINK, `refusing to append through a symlinked ${rel}`)
+      throw new GrammarError(RULE.SYMLINK, `refusing to append through a symlinked ${path.basename(target)}`)
     }
-    throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'append'))
+    throw new GrammarError(RULE.ATOMIC, `append failed for ${path.basename(target)}: ${errorMessageOf(error)}`)
   }
   try {
     const stat = fs.fstatSync(fd)
     if (!stat.isFile()) {
-      throw new GrammarError(RULE.ATOMIC, `cannot append ${rel}: it is not a regular file`)
+      throw new GrammarError(RULE.ATOMIC, `append failed for ${path.basename(target)}: target is not a regular file`)
     }
     fs.writeSync(fd, asText(content), undefined, 'utf8')
   } catch (error) {
     if (error instanceof GrammarError) throw error
-    throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'append'))
+    throw new GrammarError(RULE.ATOMIC, `append failed for ${path.basename(target)}: ${errorMessageOf(error)}`)
   } finally {
     fs.closeSync(fd)
   }
```

## 修复关联

修复 change: `write-failure-identity`（archive 后落 `openspec/changes/archive/`）。

落地的系统路径：`packages/bizsim-pack/src/lib/write.ts`（`writeAtomic`/`appendContained`/
`writeTransaction` 的统一句子与 `failureClauseOf`）、`packages/bizsim-pack/src/lib/paths.ts`
（`walkContainedSegments` 的 `G17/G18` 句子改为 run-relative）、
`packages/bizsim-pack/src/lib/value.ts`（`fsFailureCategoryOf` 唯一 errno→类别表）、
`packages/bizsim-pack/src/lib/read.ts`（删掉两处 errno 表副本，句子不变）。

同一机制扫过并就地修掉的写面：`appendCheckLog`、`appendJournal`、`appendFeedback`、
`research` 的 `writePlan`/`writeResults`/`appendSourceRow`（都经 `write.ts` 渲染，无需各自改）。
显式不动的：`case-ops.ts` 的目录移动错误（另一个 owner，句子里带目标路径是必要信息）、
成功路径的提示文本、读路径的 `ReadResult` 状态词表。
