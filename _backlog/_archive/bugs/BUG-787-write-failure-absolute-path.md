---
status: 已修
opened: 2026-12-14
severity: P2
fix: write-failure-identity
family: diagnostic-identity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer-787
review_note: backlog:prove-red BUG-787-write-failure-absolute-path RED then GREEN; independent review APPROVE (subagent:reviewer-787)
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
  review 在 HEAD 复放了同一张卡，又发现三个同机制面（rerun 轮转、`.bsim.lock.tmp-*`、purge audit），
  它们已并入同一条回归与 purge/轮转用例（见 `## 修复关联` 的 sweep 清单）。
- 后绿: 命名用例与 purge/轮转用例通过：`logs/checks.md`、`research/RESEARCH_PLAN.md`、
  `history/iter-0`、run lock、`.archive/_audit.jsonl` 都只命名 artifact 与类别
  （`G18/G19/G20` + directory/symlink/permission），不含宿主路径、errno、临时名；
  `pnpm test` 305 files 全绿；`pnpm verify --strict-warnings` 32 gates PASS（四条证据线全 ✅）。
- 变异: `pnpm backlog:prove-red BUG-787-write-failure-absolute-path` → RED then GREEN
  （下方补丁把 `writeAtomic`/`appendContained`/`writeTransaction` 与 containment walker 换回
  `errorMessageOf`/绝对 `cursor`，命名用例立刻在宿主路径断言处变红）。

```diff
diff --git a/packages/bizsim-pack/src/lib/paths.ts b/packages/bizsim-pack/src/lib/paths.ts
index 1c00d396..ce65a2e7 100644
--- a/packages/bizsim-pack/src/lib/paths.ts
+++ b/packages/bizsim-pack/src/lib/paths.ts
@@ -132,10 +132,6 @@ function walkContainedSegments(
   let cursor = canonicalRoot
   // A diagnostic names the run-relative artifact, never the host's absolute
   // path: the walker is the one place every write refusal is rendered (BUG-787).
-  const shown = (absolute: string): string => {
-    const rel = path.relative(canonicalRoot, absolute)
-    return rel === '' ? targetPath : rel.split(path.sep).join('/')
-  }
   for (const part of rawRel.split(path.sep)) {
     if (part === '' || part === '.') continue
     if (part === '..') {
@@ -160,15 +156,15 @@ function walkContainedSegments(
         linkTarget = 'unresolved'
       }
       if (rejectSymlinks) {
-        throw new GrammarError(RULE.SYMLINK, `${shown(cursor)} is a symlink -> ${linkTarget}; refusing to write through it`)
+        throw new GrammarError(RULE.SYMLINK, `${cursor} is a symlink -> ${linkTarget}; refusing to write through it`)
       }
       const hop = canonicalPath(cursor)
       if (!insidePath(canonicalRoot, hop)) {
-        throw new GrammarError(RULE.SYMLINK, `symlink ${shown(cursor)} -> ${linkTarget} leaves the case root; refusing to write through it`)
+        throw new GrammarError(RULE.SYMLINK, `symlink ${cursor} -> ${linkTarget} leaves the case root; refusing to write through it`)
       }
       cursor = hop
     } else if (stat !== null && requireDirectory && !stat.isDirectory()) {
-      throw new GrammarError(RULE.CONTAINMENT, `${shown(cursor)} is not a directory; a case path is a chain of real directories`)
+      throw new GrammarError(RULE.CONTAINMENT, `${cursor} is not a directory; a case path is a chain of real directories`)
     }
   }
   return cursor
diff --git a/packages/bizsim-pack/src/lib/write.ts b/packages/bizsim-pack/src/lib/write.ts
index c3b9f15f..5d3a1a88 100644
--- a/packages/bizsim-pack/src/lib/write.ts
+++ b/packages/bizsim-pack/src/lib/write.ts
@@ -10,7 +10,7 @@ import fs from 'node:fs'
 import path from 'node:path'
 import { GrammarError, RULE } from './document.ts'
 import { archivedReplacementHint, assertContainedPath, assertRealPath, type ContainedPath } from './paths.ts'
-import { asText, errorCodeOf, fsFailureClauseOf } from './value.ts'
+import { asText, errorCodeOf, errorMessageOf, fsFailureClauseOf } from './value.ts'
 
 export type RenameSyncFn = (oldPath: fs.PathLike, newPath: fs.PathLike) => void
 
@@ -115,7 +115,7 @@ export function writeAtomic(rootDir: string, targetFile: string, content: unknow
   } catch (error) {
     fs.rmSync(tmp, { force: true })
     if (error instanceof GrammarError) throw error
-    throw new GrammarError(RULE.ATOMIC, writeFailureText(rel, error, 'write'))
+    throw new GrammarError(RULE.ATOMIC, `atomic write failed for ${path.basename(target)}: ${errorMessageOf(error)}`)
   }
   return target
 }
@@ -181,7 +181,7 @@ export function writeTransaction(
           fs.rmSync(plan.file, { force: true })
         }
       } catch (rollbackError) {
-        rollbackErrors.push(`${plan.rel}: ${fsFailureClauseOf(rollbackError)}`)
+        rollbackErrors.push(`${path.basename(plan.file)}: ${errorMessageOf(rollbackError)}`)
       } finally {
         fs.rmSync(rollbackTmp, { force: true })
       }
@@ -196,7 +196,7 @@ export function writeTransaction(
     // The failing artifact is the one whose temp or rename broke: a caller with
     // four entries needs to know which one, and never the host path (BUG-787).
     const rel = current?.rel ?? 'the commit'
-    throw new GrammarError(RULE.TRANSACTION, `cannot commit ${rel}: ${fsFailureClauseOf(error)}${suffix}`)
+    throw new GrammarError(RULE.TRANSACTION, `transaction commit failed: ${errorMessageOf(error)}${suffix}`)
   }
   return plans.map(plan => plan.file)
 }
@@ -224,19 +224,19 @@ export function appendContained(rootDir: string, targetFile: string, content: un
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

落地的系统路径：
- `packages/bizsim-pack/src/lib/value.ts` — `fsFailureCategoryOf`（唯一 errno→类别表）与 `fsFailureClauseOf`（唯一类别→措辞表）。
- `packages/bizsim-pack/src/lib/write.ts` — `writeAtomic`/`appendContained`/`writeTransaction`/`rotateRunIterationDirs` 统一命名 run-relative artifact 与类别。
- `packages/bizsim-pack/src/lib/paths.ts` — `walkContainedSegments` 的 `G17/G18` 句子改为 run-relative（保留 symlink 目标）。
- `packages/bizsim-pack/src/lib/read.ts` — 删掉两处 errno 表副本，改问同一分类器；读句子不变。
- `packages/bizsim-pack/src/lib/state.ts` — `withLock` 的失败句子（`.bsim.lock.tmp-*` 的 EACCES）。
- `packages/bizsim-pack/src/lib/case-ops.ts` — `appendAuditRecord` 的 pre-check、open/write 失败，以及 `renameDirWithRollback` 的 rollback 句子。

同一机制扫过并就地修掉的写面：`appendCheckLog`、`appendJournal`、`appendFeedback`、
`research` 的 `writePlan`/`writeResults`/`appendSourceRow`、rerun 的轮转、run lock、purge audit sink。

显式不动的：`case-ops.ts` 的目录移动拒绝（`target already exists` 等，命名调用者给的目标路径是必要信息，不是 fs 失败）、
成功路径的提示文本、读路径的 `ReadResult` 状态词表。

回归：`tests/cli/commands-errors.spec.ts`（audit / symlink / derived write / lock / rotation）、
`tests/lib/case/case-archive.spec.ts`（purge audit 的目录、只读、`writeSync` ENOSPC 三种注入）、
`tests/contracts/defensive-coverage.spec.ts`（轮转句子）。
