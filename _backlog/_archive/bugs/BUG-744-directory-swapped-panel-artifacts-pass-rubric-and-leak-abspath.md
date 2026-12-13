---
status: 已修
opened: 2026-12-13
severity: P1
fix: artifact-file-kind-preflight
family: artifact-file-kind-preflight
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer6
review_note: reviewer6 VERDICT approve at 8c13f483; pnpm backlog:prove-red BUG-744 RED then GREEN on the regenerated patch
---

# BUG-744: 目录替换门禁违规：panel/RUBRIC.md 为目录时 --gate panel 误判 PASS，panel/PANEL.md 为目录时报错泄露宿主绝对路径

## 症状

在 `reviewed` 阶段 `decision_review` 案件中将专家会审关键文件替换为同名目录后运行 `bsim check <run> --gate panel`：
1. 把 `panel/RUBRIC.md` 替换为目录后，门禁**返回退出码 0（`PASS panel`）**；
2. 把 `panel/PANEL.md` 替换为目录后，门禁失败并输出宿主完整绝对路径：
   `FAIL panel`
   `  - /var/folders/.../project/runs/case-run/panel/PANEL.md: is a directory, not a regular file`

违反 `openspec/specs/run/gates/spec.md`（"WHEN a required artifact path is a directory instead of a regular file THEN the gate fails with `<artifact> is a directory, not a regular file` and the error carries no errno, no absolute path, and no `crashed` prefix"）。

## 根因

1. `packages/bizsim-pack/src/lib/gates/panel.ts` 对 `panel/RUBRIC.md` 仅调用 `files.exists(rubric)`，既未校验文件类型也未读取内容，导致目录被当作有效文件通过；
2. 各门禁向 `packages/bizsim-pack/src/lib/read.ts` 的 `caseFiles(runDir).read(target)` 传入拼接后的绝对路径 `path.join(runDir, rel)`，而 `read.ts` 在遇到目录（或非常规文件）时直接将未剥离 `runDir` 前缀的 `${target}` 拼入报错信息 `is a directory, not a regular file`，造成宿主绝对路径泄露。

- 边界（boundary）：正常缺失文件（`ENOENT`）的报错名称，以及合法普通文件通过 `--gate panel` 的行为均须保持兼容不变；目录占位检查只报告 run-relative 路径。
- 证伪观察：`panel/RUBRIC.md` 为目录时 `--gate panel` 失败并报 `panel/RUBRIC.md: is a directory, not a regular file`；`panel/PANEL.md` 为目录时失败报错仅含 `panel/PANEL.md` 且不含宿主路径前缀。
- 已查 `openspec/rejected/run.md`（`R-025`）：保持通过 `caseFiles` 受控通道返回语义化错误。

## 复现

在有效 `reviewed` 阶段 `decision_review` 案件执行：
1. `rm <run>/panel/RUBRIC.md && mkdir <run>/panel/RUBRIC.md && bsim check <run> --gate panel` -> **exit 0（`PASS panel`）**；
2. `rm <run>/panel/PANEL.md && mkdir <run>/panel/PANEL.md && bsim check <run> --gate panel` -> exit 1，输出含真实宿主绝对路径 `.../runs/case-run/panel/PANEL.md: is a directory, not a regular file`（`leaksAbsPath: true`）。

## 本该红的检查

`tests/lib/gates/artifact-gates.spec.ts` / `tests/lib/gates/gates.spec.ts` 测试目录替换门禁时仅断言部分文件（如 `BASIS.md` / `STATE`）且未断言全门禁报错文本中不含宿主绝对路径或覆盖 `panel/RUBRIC.md`。

## 修复编组

- 编组: cluster
- 共同契约: Regular-file artifact preflight and read diagnostics across `caseFiles`, gates, and `brief --write` (`openspec/specs/run/gates/spec.md`, `openspec/specs/artifacts/decision-brief/spec.md`) must reject directory-swapped artifacts fail-closed using relative artifact paths without leaking host absolute paths.
- 同组: BUG-744, BUG-745
- 不并组: BUG-742 (pack degrade and scalar folding): a rendering rule, not a regular-file preflight.
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/artifact-gates.spec.ts` :: `directory-swapped panel/RUBRIC.md fails panel gate and caseFiles.read reports relative artifact path without leaking host absolute path`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/lib/gates/artifact-gates.spec.ts -t "directory-swapped panel/RUBRIC"` -> FAIL `AssertionError: a directory-swapped panel/RUBRIC.md must fail the panel gate`
- 后绿: 同一命令 -> 1 passed（RUBRIC/PANEL 目录替换均以 `panel/<rel> is a directory, not a regular file` 拒绝且不含宿主路径；`basis`/`sources` 直接读 JSON 的门也改为具名诊断而非 EISDIR；普通文件仍通过）
- 变异: `pnpm backlog:prove-red BUG-744-directory-swapped-panel-artifacts-pass-rubric-and-leak-abspath`（反向补丁见下：恢复 exists 判定与绝对路径诊断）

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

- 代码: `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`
- 测试: `tests/lib/gates/artifact-gates.spec.ts`, `tests/lib/method/read.spec.ts`
- 契约: `openspec/specs/run/gates/spec.md`
