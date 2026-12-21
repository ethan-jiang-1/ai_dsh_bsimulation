---
status: 已修
opened: 2026-12-21
severity: P0
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED (incl. BUG-891 delta); backlog:prove-red BUG-859-casefiles-read-lexical-symlink-escape RED then GREEN; 33 cards in one change
---

# BUG-859: caseFiles.read validates the canonical target but reads the lexical path (symlink + .. escapes the case)

## 症状

`caseFiles(runDir).read('jump/../../secret.txt')` 通过 G18 containment（canonical target 解析为 case 内的 `secret.txt`），却返回 case 外的 `OUTSIDE_SECRET\n`；同一输入 `readTextResult(runDir, ...)` 返回 case 内的 `INSIDE_SECRET\n`。`caseFiles.path()` 也返回词法上在 case 外的 `<tmp>/secret.txt`。违反 G18「realpath before containment」与 `read.ts` 的 caseFiles 契约（every target stays inside the case）。

实测（干净 seed）：

```text
assertContainedPath.target = .../case/secret.txt
lexical path.resolve       = .../secret.txt   (case 外)
readTextResult             = "INSIDE_SECRET\n"
caseFiles.read             = "OUTSIDE_SECRET\n"
```

## 根因

BUG-821 的修复让 `assertContainedPath()` 返回 canonicalTarget 作为 `.target`，`readTextResult` 使用 canonical；但 `caseFiles.read()` 通过 `contained(target)` 校验 canonical 之后，仍对 `lexical(target)`（`path.resolve(root, target)`）执行 `fs.readFileSync`。内部 symlink `jump -> x/y` 让 walker 的 `..` 折叠停在 root 内（`root/x/y/../.. = root`）而通过，但词法 root/jump/../../secret.txt 落到 `<tmp>/secret.txt`。boundary: `readTextResult` 与无 `..`、非 symlink 的 `caseFiles.read` 必须保持原值。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-01-casefiles-read-symlink-dotdot.ts`

脚本在临时 case 里建 `jump -> x/y` 与 root/secret.txt / `<tmp>/secret.txt`，比较 `readTextResult` 与 `caseFiles.read`（见上）。当前 in-tree 调用点多数用 `readTextResult`；这是导出的唯一读入口 API 的不变量缺口，`caseFiles.path()` 同样受影响。

## 本该红的检查

Round 1 的 symlink+`..` 回归用 `jump -> a/b/c`，walker 本身落到 case 外（ENOENT）而抛错；没有 canonical 仍在 case 内、词法拼写逃出的用例，也没有 `caseFiles(root).read(t) === readTextResult(root, t).value` 的 roundtrip 不变量。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape, BUG-860-zstd-multiframe-total-budget, BUG-861-pdf-bfrange-lazy-quadratic, BUG-862-pdf-object-scan-quadratic, BUG-863-ooxml-unclosed-text-quadratic, BUG-864-session-tail-frame-over-window, BUG-865-tar-unicode-casefold-collision, BUG-866-structure-gate-basis-source-crash, BUG-867-deliverables-eacces-path-leak, BUG-868-direct-gates-throw-hostile-artifacts, BUG-869-legacy-v9-agentpack-type-crash, BUG-870-setup-create-workspace-leftover, BUG-871-openspec-archive-unknown-change-archived-card, BUG-872-prepush-rename-destination-only, BUG-873-process-detail-absolute-path-leak, BUG-874-takeover-journal-rollback-incomplete, BUG-875-projection-research-approved-drift, BUG-876-projection-publish-verified-any-receipt, BUG-877-session-takeover-drops-rerun-watermark, BUG-878-rerun-invalidation-not-transactional, BUG-879-route-switch-after-reviewed-h2, BUG-880-ansi-c-quoting-shell-guard-bypass, BUG-881-research-record-backtick-sources-g11, BUG-882-question-leading-whitespace-heading-g8, BUG-883-projection-v8-brief-gate, BUG-884-brief-pending-option-label-roundtrip, BUG-885-closed-gate-line-edit-unchecked, BUG-886-rungates-plural-throws-hostile-artifact, BUG-887-deep-nested-decision-json-gate-crash, BUG-888-unreadable-parent-dir-reported-missing, BUG-889-unknown-command-help-exits-zero, BUG-890-feedback-block-skip-agentpack-assert, BUG-891-bash-line-continuation-write-fence-bypass
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-read-containment.spec.ts :: `caseFiles.read reads the canonical target, not the lexical path`
- 必须保持：`readTextResult`、合法 `caseFiles.read`、G17/G18 拒绝路径。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "caseFiles.read reads the canonical target, not the lexical path" tests/lib/run/round2-read-containment.spec.ts` -> caseFiles.path returned the lexical path instead of the canonical contained target
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-859-casefiles-read-lexical-symlink-escape` -> RED then GREEN（反向补丁见下）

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

- `packages/bizsim-pack/src/lib/read.ts`（`caseFiles.read` / `.path` 与 `readTextResult`）
- `packages/bizsim-pack/src/lib/paths.ts`（`assertContainedPath`）
- 契约：`openspec/specs/run/gates/spec.md` "Case artifact reads stay contained…" · G18
