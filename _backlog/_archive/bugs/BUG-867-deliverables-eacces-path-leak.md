---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-867-deliverables-eacces-path-leak RED then GREEN
---

# BUG-867: chmod 000 deliverables/ leaks raw EACCES and an absolute host path through brief/final/structure

## 症状

把 `<runDir>/deliverables` 设为 0o000 后，`runGate` 的 structure / brief / final（及 all、full、组合）都返回原始 Node 错误：

```text
{"ok":false,"errors":["EACCES: permission denied, lstat '/private/var/folders/.../case/deliverables/FINAL.md'"]}
```

既泄漏 kernel errno 与绝对宿主路径，也没有把 artifact 名当作分类错误。违反 gates spec「SHALL NOT surface a kernel errno … absolute path」与「wrong file kind (a directory or an unreadable entry) as data」。

## 根因

`read.ts` 的 `finalFile()` 对 `fs.lstatSync` 只把 ENOENT/ENOTDIR 映射为 absent，EACCES 原样 rethrow；`isArtifactReadError` 认出它（code+syscall）后 `evaluateGate` 直接返回 `errorMessageOf(error)` = 原始 Node 文案（含 lstat '<abs>'）。`assertContainedPath` 的 walk 同样吞掉 EACCES lstat。hostile matrix 没有 chmod 000 的 unreadable-parent 形状，也不检查 `EACCES:`/`lstat '`。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F2 段）

## 本该红的检查

没有 unreadable-parent（chmod 000）矩阵行；没有对 fs 失败断言「无 errno、无绝对路径、命名 artifact」。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: `unreadable deliverables directory is a contained gate error`
- 必须保持：FINAL.md 缺失/目录/合法三种已有行为。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "unreadable deliverables directory is a contained gate error" tests/lib/gates/hostile-artifact-matrix.spec.ts` -> gate error leaks the run dir: EACCES: permission denied, lstat '<runDir>/deliverables/FINAL.md'
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-867-deliverables-eacces-path-leak` -> RED then GREEN（反向补丁见下）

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

- `packages/bizsim-pack/src/lib/read.ts`（`finalFile`）
- `packages/bizsim-pack/src/lib/gates/structure.ts` / gates/brief.ts / gates/final.ts
- 契约：`openspec/specs/run/gates/spec.md` "Case artifact reads stay contained…"
