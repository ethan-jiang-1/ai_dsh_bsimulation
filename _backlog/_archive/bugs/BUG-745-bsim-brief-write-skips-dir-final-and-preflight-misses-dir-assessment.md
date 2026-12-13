---
status: 已修
opened: 2026-12-13
severity: P1
fix: artifact-file-kind-preflight
family: artifact-file-kind-preflight
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer6
review_note: reviewer6 approve at 8c13f483; pnpm backlog:prove-red BUG-745 RED then GREEN (regenerated patch)
---

# BUG-745: bsim brief --write 静默跳过目录化的 deliverables/FINAL.md，且 preflight 漏检目录化的 assessment/ASSESSMENT.md

## 症状

在 `reviewed` 阶段 `decision_review` 案件中将目标简报文件替换为目录后运行 `bsim brief <run> --write`：
1. 若 `deliverables/FINAL.md` 被替换为目录（`exists === true` 但不是常规文件），`bsim brief <run> --write` **返回退出码 0 并正常打印摘要**，静默跳过目录化的 `FINAL.md` 并进入 `ASSESSMENT.md` 与 `DECISION.json` 的提交路径；
2. 若将 `assessment/ASSESSMENT.md` 替换为可写目录，`bsim brief <run> --write` 通过了 `targetProblem` 预检并直到后续读取阶段才退出，且错误信息泄露宿主绝对路径：`bsim: /var/folders/.../assessment/ASSESSMENT.md: is a directory, not a regular file`。

违反 `openspec/specs/artifacts/decision-brief/spec.md`（"preflight `assessment/ASSESSMENT.md`, `deliverables/FINAL.md` (when present), and `assessment/DECISION.json` as existing writable regular files... Any preflight or commit failure SHALL leave all three documents byte-identical"）。

## 根因

`packages/bizsim-pack/src/lib/brief-render.ts` 存在两处预检漏洞：
1. `writeBrief` 仅凭 `if (final.isFile)` 决定是否校验并更新 `deliverables/FINAL.md`，把“`deliverables/FINAL.md` 不存在”与“`deliverables/FINAL.md` 是目录/非常规文件”混为一谈，从而在目录存在时静默跳过并完成其余两文件提交；
2. `targetProblem` 仅检查 `fs.existsSync(file)` 与 `fs.accessSync(file, fs.constants.W_OK)`（目录同样可写），未调用 `stat.isFile()`（或经 `caseFiles.kind()` 检查常规文件），放过目录化的 `ASSESSMENT.md` 并在提交前读取阶段抛出绝对路径错误。

- 边界（boundary）：H2 尚不存在 `deliverables/FINAL.md`（真正 `absent`）时 `bsim brief --write` 仍应正常跳过 `FINAL.md`；三份目标均为合法可写常规文件时原子写回不变。
- 证伪观察：只要 `deliverables/FINAL.md`（已存在时）或 `assessment/ASSESSMENT.md` 为目录，`writeBrief` 在预检期即以相对路径诊断 fail-closed，三份文档保持字节一致。
- 已查 `openspec/rejected/run.md`：预检失败原子保持文件不变是核心契约。

## 复现

在有效 `reviewed` 阶段 `decision_review` 案件运行真实 CLI：
1. `mkdir -p <run>/deliverables/FINAL.md && bsim brief <run> --write` -> **exit 0**，输出 sha256 摘要，忽略 `deliverables/FINAL.md` 为目录的异常；
2. `rm -rf <run>/deliverables/FINAL.md <run>/assessment/ASSESSMENT.md && mkdir <run>/assessment/ASSESSMENT.md && bsim brief <run> --write` -> exit 2，输出 `bsim: /var/folders/.../project/runs/case-run/assessment/ASSESSMENT.md: is a directory, not a regular file`。

## 本该红的检查

`tests/cli/commands.spec.ts` 与 `tests/lib/cockpit/` 中 `brief --write` 预检测试仅验证了只读权限（`chmod 0o444`）与缺失 `ASSESSMENT.md`，从未测试目标文件被替换为目录的场景。

## 修复编组

- 编组: cluster
- 共同契约: Regular-file artifact preflight and read diagnostics across `caseFiles`, gates, and `brief --write` (`openspec/specs/run/gates/spec.md`, `openspec/specs/artifacts/decision-brief/spec.md`) must reject directory-swapped artifacts fail-closed using relative artifact paths without leaking host absolute paths.
- 同组: BUG-744
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim brief --write preflight rejects directory-swapped deliverables/FINAL.md and assessment/ASSESSMENT.md atomically`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts -t "directory-swapped deliverables"` -> FAIL `AssertionError: Missing expected exception: a directory-swapped FINAL.md must fail the preflight`
- 后绿: 同一命令 -> 1 passed（FINAL/ASSESSMENT 目录替换均在预检期以相对路径诊断拒绝，两份文档字节不变；三份合法常规文件仍原子提交）
- 变异: `pnpm backlog:prove-red BUG-745-bsim-brief-write-skips-dir-final-and-preflight-misses-dir-assessment`（反向补丁见下：恢复 `isFile` 跳过与 exists/W_OK 预检）

```diff
diff --git a/packages/bizsim-pack/src/lib/brief-render.ts b/packages/bizsim-pack/src/lib/brief-render.ts
index db694255..eb4c9eea 100644
--- a/packages/bizsim-pack/src/lib/brief-render.ts
+++ b/packages/bizsim-pack/src/lib/brief-render.ts
@@ -277,11 +277,9 @@ function targetProblem(runDir: string, file: string): string | null {
   } catch (error) {
     return errorMessageOf(error)
   }
-  // A target must be an existing writable *regular* file: a directory passes
-  // `exists` and `W_OK` but can never be replaced atomically (BUG-745).
-  const regular = caseFiles(runDir).requireFile(file)
-  if (regular !== null) return regular
   const rel = path.relative(runDir, file)
+  // bizsim-lint-allow no-raw-case-fs: existence/writable precheck after assertContainedPath(rejectSymlinks)
+  if (!fs.existsSync(file)) return `${rel} is missing`
   try {
     // bizsim-lint-allow no-raw-case-fs: W_OK precheck after assertContainedPath(rejectSymlinks) and the regular-file check
     fs.accessSync(file, fs.constants.W_OK)
@@ -344,13 +342,7 @@ export function writeBrief(runDir: string, deps: { readonly rename?: RenameSyncF
   }
   const targets = [assessmentPath(runDir)]
   const final = finalFile(runDir)
-  // "present but not a regular file" is a preflight failure, not an absent
-  // document to skip: silently committing the other two would hide it (BUG-745).
   if (final.isFile) targets.push(final.path)
-  else if (final.exists) {
-    const problem = caseFiles(runDir).requireFile(final.path)
-    return { ok: false, errors: [problem ?? 'deliverables/FINAL.md is not a regular file'] }
-  }
   const decisionFile = briefPath(runDir)
   const problems = [...targets, decisionFile]
     .map(file => targetProblem(runDir, file))
diff --git a/packages/bizsim-pack/src/lib/gates/panel.ts b/packages/bizsim-pack/src/lib/gates/panel.ts
index bc591773..22fa30a7 100644
--- a/packages/bizsim-pack/src/lib/gates/panel.ts
+++ b/packages/bizsim-pack/src/lib/gates/panel.ts
@@ -229,8 +229,7 @@ export function checkPanel(runDir: string): GateCheckResult {
   const files = caseFiles(runDir)
   const errors: string[] = []
   for (const rel of ['panel/RUBRIC.md', 'panel/brief.md', 'panel/PANEL.md']) {
-    const problem = files.requireFile(path.join(runDir, rel))
-    if (problem !== null) errors.push(problem)
+    if (!files.exists(path.join(runDir, rel))) errors.push(`missing ${rel}`)
   }
   let runId: string | null = null
   try {
@@ -239,12 +238,11 @@ export function checkPanel(runDir: string): GateCheckResult {
     runId = null
   }
   const briefPath = path.join(runDir, 'panel/brief.md')
-  if (files.kind(briefPath) === 'file') errors.push(...checkBrief(files.read(briefPath), runId))
+  if (files.exists(briefPath)) errors.push(...checkBrief(files.read(briefPath), runId))
   const panelPath = path.join(runDir, 'panel/PANEL.md')
-  const panelReadable = files.kind(panelPath) === 'file'
-  if (panelReadable) errors.push(...checkPanelReport(files.read(panelPath)))
+  if (files.exists(panelPath)) errors.push(...checkPanelReport(files.read(panelPath)))
   const dir = path.join(runDir, 'panel/verdicts')
-  if (files.kind(dir) !== 'dir') {
+  if (!files.exists(dir)) {
     errors.push('missing panel/verdicts/')
   } else {
     const names = files.list(dir).filter(file => file.endsWith('.json'))
@@ -269,7 +267,7 @@ export function checkPanel(runDir: string): GateCheckResult {
     if (new Set(lenses).size < 3) {
       errors.push(`panel needs >=3 distinct lenses; found ${lenses.join(', ') || 'none'}`)
     }
-    if (panelReadable) checkChairConsistency(files.read(panelPath), verdicts, errors)
+    if (files.exists(panelPath)) checkChairConsistency(files.read(panelPath), verdicts, errors)
   }
   return { ok: errors.length === 0, errors }
 }
diff --git a/packages/bizsim-pack/src/lib/read.ts b/packages/bizsim-pack/src/lib/read.ts
index c0f440d1..185d0451 100644
--- a/packages/bizsim-pack/src/lib/read.ts
+++ b/packages/bizsim-pack/src/lib/read.ts
@@ -203,47 +203,11 @@ export function caseFiles(runDir: string): CaseFilesHandle {
         const code = errorCodeOf(error)
         const kind = code === 'EISDIR' ? 'a directory' : code === 'EACCES' || code === 'EPERM' ? 'unreadable' : null
         if (kind !== null) {
-          const shown = path.relative(root, resolved).replaceAll('\\', '/') || target
-          throw Object.assign(new Error(`${shown}: is ${kind}, not a regular file`), { code, syscall: 'read' })
+          throw Object.assign(new Error(`${target}: is ${kind}, not a regular file`), { code, syscall: 'read' })
         }
         throw error
       }
     },
-    /**
-     * The regular-file diagnostic a gate reports for a target: `null` when the
-     * entry is a file, otherwise the sentence to name. One reader, so a gate,
-     * the brief writer, and a projection agree on what a missing directory-swap
-     * looks like (BUG-744/745).
-     */
-    requireFile(target: string): string | null {
-      const resolved = contained(target)
-      const shown = path.relative(root, resolved).replaceAll('\\', '/') || target
-      const kind = this.kind(resolved)
-      if (kind === 'file') return null
-      if (kind === 'missing') return `${shown} is missing`
-      if (kind === 'dir') return `${shown} is a directory, not a regular file`
-      if (kind === 'unreadable') return `${shown} is unreadable, not a regular file`
-      return `${shown} is not a regular file`
-    },
-    /**
-     * The entry kind of a contained path: `file`, `dir`, `other`, or `missing`.
-     * A gate that requires a *regular file* asks this, not `exists`: a directory
-     * exists but is not the artifact.
-     */
-    kind(target: string): 'file' | 'dir' | 'other' | 'missing' | 'unreadable' {
-      const resolved = contained(target)
-      let stat: fs.Stats
-      try {
-        stat = fs.statSync(resolved)
-      } catch (error) {
-        if (isMissingFsError(error)) return 'missing'
-        if (error && typeof error === 'object' && 'syscall' in error && error.syscall) return 'unreadable'
-        throw error
-      }
-      if (stat.isFile()) return 'file'
-      if (stat.isDirectory()) return 'dir'
-      return 'other'
-    },
     stat(target: string): fs.Stats | null {
       const resolved = contained(target)
       try {
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/read.ts`
- 测试: `tests/cli/commands.spec.ts`, `tests/lib/cockpit/brief-readiness.spec.ts`
- 契约: `openspec/specs/artifacts/decision-brief/spec.md`
