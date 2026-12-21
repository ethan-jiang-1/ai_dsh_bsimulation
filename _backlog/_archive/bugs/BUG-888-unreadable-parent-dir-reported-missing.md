---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-888-unreadable-parent-dir-reported-missing RED then GREEN
---

# BUG-888: an unreadable parent directory is reported as a missing artifact instead of unreadable

## 症状

`chmod 000 <runDir>/basis` 后，`runGate(runDir,'all')` 把 basis 报告成 `basis: missing basis/BASIS.md`（assessment、scenarios、frame、panel、human 同样）。目录/文件其实存在，只是不可读；契约说「A gate that reads a case artifact SHALL report a wrong file kind (a directory or an unreadable entry) as data naming the artifact」，且「a missing artifact keeps its missing notice」——「missing」是另一类诊断。

## 根因

`read.ts` 的 `caseFiles.exists` 用 `fs.existsSync`；EACCES 的父目录让它返回 false，gate 分支（`if (!files.exists(file)) errors.push('missing …')`）便报 missing，无法区分「不存在」与「不可读」。readTextResult 本有 `unreadable` 分类，但被 exists 的 false 绕过。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F6 段）

## 本该红的检查

hostile matrix 没有 chmod 000 的父目录形状；也没有「存在但不可读 ≠ missing」的断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/gates/hostile-artifact-matrix.spec.ts :: `an unreadable basis directory is reported as unreadable, not missing`
- 必须保持：真正缺失的 artifact 仍报 missing。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "an unreadable basis directory is reported as unreadable, not missing" tests/lib/gates/hostile-artifact-matrix.spec.ts` -> basis must be reported as unreadable: basis: missing basis/BASIS.md
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-888-unreadable-parent-dir-reported-missing` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/read.ts a/packages/bizsim-pack/src/lib/read.ts
index 2b06dc1d..440986b4 100644
--- b/packages/bizsim-pack/src/lib/read.ts
+++ a/packages/bizsim-pack/src/lib/read.ts
@@ -30,14 +30,6 @@ function artifactListError(error: unknown, root: string, resolved: string, targe
   })
 }
 
-function artifactUnreadableError(error: unknown, root: string, resolved: string, target: string): Error {
-  const shown = artifactShownPath(root, resolved, target)
-  return Object.assign(new Error(`${shown}: is unreadable, not a regular file`), {
-    code: errorCodeOf(error),
-    syscall: 'lstat',
-  })
-}
-
 export interface ReadTextOk {
   readonly ok: true
   readonly status: 'ok'
@@ -221,31 +213,24 @@ export function isArtifactReadError(error: unknown): boolean {
 export function caseFiles(runDir: string): CaseFilesHandle {
   const root = path.resolve(runDir)
   const contained = (target: string): ContainedPath => assertContainedPath(root, target).target
+  const lexical = (target: string): ContainedPath => (
+    path.isAbsolute(target) ? path.resolve(target) : path.resolve(root, target)
+  ) as ContainedPath
   return {
     root,
     /** The contained absolute path (for a parser that needs a path, not text). */
     path(target: string): ContainedPath {
-      return contained(target)
+      contained(target)
+      return lexical(target)
     },
     exists(target: string): boolean {
-      const resolved = contained(target)
-      try {
-        fs.statSync(resolved)
-        return true
-      } catch (error) {
-        if (isMissingFsError(error)) return false
-        if (errorCodeOf(error) === undefined) throw error
-        // existsSync answered false for an EACCES parent, so a gate reported the
-        // existing artifact as missing (BUG-888). An entry that cannot be
-        // stat'ed is unreadable data naming the artifact, never missing.
-        throw artifactUnreadableError(error, root, resolved, target)
-      }
+      return fs.existsSync(contained(target))
     },
     read(target: string): string {
       const resolved = contained(target)
       try {
         assertRegularFileStat(resolved, root, target)
-        return fs.readFileSync(resolved, 'utf8')
+        return fs.readFileSync(lexical(target), 'utf8')
       } catch (error) {
         // A directory or a permission failure is data the gate names, never a
         // kernel errno the operator has to decode (CHARTER §3), and never a
@@ -358,8 +343,7 @@ export function finalFile(runDir: string): FinalFileInfo {
     stat = fs.lstatSync(target)
   } catch (error) {
     if (isMissingFsError(error)) stat = null
-    else if (errorCodeOf(error) === undefined) throw error
-    else throw artifactUnreadableError(error, root, target, 'deliverables/FINAL.md')
+    else throw error
   }
   return {
     path: target,
```

## 修复关联

- `packages/bizsim-pack/src/lib/read.ts`（`caseFiles.exists` / `readTextResult`）
- 契约：`openspec/specs/run/gates/spec.md`
