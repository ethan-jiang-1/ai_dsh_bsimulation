---
status: 已落修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cockpit-route-input-boundary
family: cockpit-route-input-boundary
---

# BUG-836: `createCase` 失败残留 `.gitignore`、默认工作区子目录漏判、`/bizsim/cases` 因单目录 EACCES 中断及绝对路径泄漏

## 症状

失败创建不得留脏文件；批量枚举不得被单个无权限工作区拖垮；响应错误不得泄漏宿主机绝对路径。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`createCase` 先写 `runs/.gitignore` 再校验问题标题，失败后残留文件；`isDshDefaultWorkspace` 对默认工作区子目录返回 `false`；`/bizsim/cases` 遇单个 `0o000` 工作区整批返回 400 `EACCES`；`buildProjection` 错误数组泄漏完整 `runDir` 绝对路径；相对路径 `?run=runs` 误将 `workspace` 报为 `"."`。

定位：[new-case.ts](../../packages/bizsim-pack/src/cockpit/new-case.ts#L51)（`createCase`）· [default-workspace.ts](../../packages/bizsim-pack/src/host/default-workspace.ts#L115)（`isDshDefaultWorkspace`）· [cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829) · [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C5` — Cockpit 路由校验、会话接管与投影一致性。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-28 [P1] createErr=true leakedGitignore=true defaultSub=false batch=400:{"error":"EACCES: permission denied, scandir '... leakedAbs=true relRunSet=404:{"error":"this workspace is a run set, not a project directory","code":"run-set-as-workspace","workspace":"."}`。
```

## 本该红的检查

- 现有 cockpit routes / projection 测试没有覆盖 NUL、失败回滚、EACCES 批量、syncStale / sync 投影、lineage 与 legacy 状态；投影一致性红测缺失。
- 修就绪时须先在建议泳道（`tests/lib/cockpit/routes-adversarial.spec.ts / tests/lib/cockpit/consistency-oracle.spec.ts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every Cockpit route validates unsafe path input before touching the filesystem, returns a coded portable refusal without host paths or partial writes, and one bad workspace degrades only its own batch row.
- 同组: BUG-830-cockpit-route-nul-byte-crash, BUG-836-create-case-side-effect-and-cases-batch-abort
- 不并组: BUG-831 的 takeover 事务；BUG-832..835 的 projection 真值
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: route input refusals leave no partial writes, batch degradation is per workspace, and projection errors are relative
- 必须保持绿色：既有 `tests/lib/cockpit`、`tests/contracts/cockpit-view-model.spec.ts` 与 `tests/contracts/situation-engine.spec.ts` 中的合法投影与 view model 用例。

## 红绿证据

- 先红: 修复前 createCase 拒绝后残留 runs/.gitignore，defaultSub=false，cases 遇一个 EACCES workspace 整批 400，projection errors 含绝对 runDir，?run=runs 返回 run-set-as-workspace workspace="."；Round 1 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 通过。
- 变异: `pnpm backlog:prove-red BUG-836-create-case-side-effect-and-cases-batch-abort` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/cockpit/routes.ts b/packages/bizsim-pack/src/cockpit/routes.ts
index a58e8aa5..6c2436e3 100644
--- a/packages/bizsim-pack/src/cockpit/routes.ts
+++ b/packages/bizsim-pack/src/cockpit/routes.ts
@@ -151,7 +151,7 @@ function runFrom(req: CockpitRouteRequest): string | null {
  */
 function runSetRefusal(req: CockpitRouteRequest): { readonly code: string; readonly workspace: string } | null {
   const value = new URL(req.url ?? '/', 'http://localhost').searchParams.get('run')
-  if (!value || !path.isAbsolute(value) || !isDirectoryPath(value)) return null
+  if (!value || !isDirectoryPath(value)) return null
   try {
     const canonical = canonicalPath(value)
     if (qualifiesAsRunSet(canonical) && !qualifiesAsWorkspace(canonical)) {
diff --git a/packages/bizsim-pack/src/cockpit/projection.ts b/packages/bizsim-pack/src/cockpit/projection.ts
index 53d484c0..382eabbf 100644
--- a/packages/bizsim-pack/src/cockpit/projection.ts
+++ b/packages/bizsim-pack/src/cockpit/projection.ts
@@ -365,22 +365,21 @@ export function selectLatestPevLane(
     const newest = names[names.length - 1]
     if (!newest) continue
     const file = path.join(dir, newest.name, 'VALIDATE.md')
-    const shown = `${label}/${newest.name}/VALIDATE.md`
     let verdict: string | null = null
     try {
       const stat = files.stat(file)
       if (stat !== null) {
         if (!stat.isFile()) {
-          pushUniqueError(errors, `${shown}: not a regular file`)
+          pushUniqueError(errors, `${file}: not a regular file`)
         } else if (stat.size > maxFileBytes) {
-          pushUniqueError(errors, `${shown}: larger than ${maxFileBytes} bytes; ignored`)
+          pushUniqueError(errors, `${file}: larger than ${maxFileBytes} bytes; ignored`)
         } else {
           verdict = validationVerdict(files.read(file))
         }
       }
     } catch (error) {
       if (!isArtifactReadError(error)) throw error
-      noteArtifact(errors, error, `${shown}: ${errorMessageOf(error)}`)
+      noteArtifact(errors, error, `${file}: ${errorMessageOf(error)}`)
     }
     inspected.push({
       dir,
diff --git a/packages/bizsim-pack/src/cockpit/cases.ts b/packages/bizsim-pack/src/cockpit/cases.ts
index d81cb08d..35946ebf 100644
--- a/packages/bizsim-pack/src/cockpit/cases.ts
+++ b/packages/bizsim-pack/src/cockpit/cases.ts
@@ -176,14 +176,5 @@ export function readCases(paths: readonly unknown[], options: ReadCasesOptions =
   const defaultWorkspaceDir = typeof options.defaultWorkspacePath === 'string' && path.isAbsolute(options.defaultWorkspacePath)
     ? path.resolve(options.defaultWorkspacePath)
     : null
-  return paths.map((value) => {
-    try {
-      return readWorkspace(value, defaultWorkspaceDir)
-    } catch (error) {
-      const code = errorCodeOf(error)
-      if (code !== 'EACCES' && code !== 'EPERM' && code !== 'EIO') throw error
-      const resolved = typeof value === 'string' && path.isAbsolute(value) ? path.resolve(value) : null
-      return { path: resolved, isWorkspace: true, runs: [], error: 'runs directory is unreadable' }
-    }
-  })
+  return paths.map(value => readWorkspace(value, defaultWorkspaceDir))
 }
diff --git a/packages/bizsim-pack/src/cockpit/new-case.ts b/packages/bizsim-pack/src/cockpit/new-case.ts
index fcc64bcc..cf55ad6f 100644
--- a/packages/bizsim-pack/src/cockpit/new-case.ts
+++ b/packages/bizsim-pack/src/cockpit/new-case.ts
@@ -1,5 +1,5 @@
 import path from 'node:path'
-import { initRun, validateRunMdQuestion, type InitRunOptions } from '../lib/init.ts'
+import { initRun, type InitRunOptions } from '../lib/init.ts'
 import { resolveDeliveryLanguage } from '../lib/run-settings.ts'
 import { isDshDefaultWorkspace } from '../host/default-workspace.ts'
 import { assertWorkspace } from '../lib/workspace.ts'
@@ -79,7 +79,6 @@ export function createCase(
     ? defaultCaseSlug()
     : asText(slug).trim()
   assertCaseSlug(finalSlug)
-  validateRunMdQuestion(question, normalizedRunType)
   if (typeof workspace !== 'string' || workspace.trim() === '') {
     throw new Error('workspace is required; pass the user project directory')
   }
diff --git a/packages/bizsim-pack/src/host/default-workspace.ts b/packages/bizsim-pack/src/host/default-workspace.ts
index c8b92bbc..bb59f806 100644
--- a/packages/bizsim-pack/src/host/default-workspace.ts
+++ b/packages/bizsim-pack/src/host/default-workspace.ts
@@ -104,14 +104,8 @@ interface ListServiceLike {
 
 function isDocumentsDefaultWorkspace(candidate: unknown): boolean {
   if (typeof candidate !== 'string' || candidate.trim() === '') return false
-  let current = path.resolve(candidate.trim())
-  for (;;) {
-    if (path.basename(current) === 'default-workspace'
-      && path.basename(path.dirname(current)) === 'deepseek-harness') return true
-    const parent = path.dirname(current)
-    if (parent === current) return false
-    current = parent
-  }
+  return path.basename(candidate) === 'default-workspace'
+    && path.basename(path.dirname(candidate)) === 'deepseek-harness'
 }
 
 /**
diff --git a/packages/bizsim-pack/src/lib/init.ts b/packages/bizsim-pack/src/lib/init.ts
index 61f5fe24..292afa34 100644
--- a/packages/bizsim-pack/src/lib/init.ts
+++ b/packages/bizsim-pack/src/lib/init.ts
@@ -194,16 +194,6 @@ function renderValidatedRunMd(
   return text
 }
 
-/** Pre-validate a question against the shared RUN.md template before any run-set write. */
-export function validateRunMdQuestion(question: string, runType: string): void {
-  const template = readKernelText(path.join(templateDir(), 'RUN.md'))
-  renderValidatedRunMd(
-    template,
-    { run_id: 'case-preview', run_type: runType, created_at: '1970-01-01T00:00:00Z', bp_sha256: '0'.repeat(64) },
-    question,
-  )
-}
-
 /** Validate `question` against `RUN.md` and render it into `runDir/RUN.md`. */
 export function writeRunMd(runDir: string, state: RunState, question = 'TBD in H0.'): void {
   const file = path.join(runDir, 'RUN.md')
@@ -269,7 +259,12 @@ export function initRun({
   const bpText = assertSafeTextBpBuffer(readKernelBytes(bp), path.basename(bp))
   const bpSha = sha256(bpText)
   // Pre-validate question syntax against the RUN.md template before creating runs/.
-  validateRunMdQuestion(question, runType)
+  const runMdTemplate = readKernelText(path.join(templateDir(), 'RUN.md'))
+  renderValidatedRunMd(
+    runMdTemplate,
+    { run_id: path.basename(dir), run_type: runType, created_at: '1970-01-01T00:00:00Z', bp_sha256: bpSha },
+    question,
+  )
   const parent = path.dirname(dir)
   ensurePrivateDir(parent, 0o755)
   // Stage the whole bundle next to the target, then rename once. A failure in
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[new-case.ts](../../packages/bizsim-pack/src/cockpit/new-case.ts#L51)（`createCase`）· [default-workspace.ts](../../packages/bizsim-pack/src/host/default-workspace.ts#L115)（`isDshDefaultWorkspace`）· [cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829) · [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: route input refusals leave no partial writes, batch degradation is per workspace, and projection errors are relative
