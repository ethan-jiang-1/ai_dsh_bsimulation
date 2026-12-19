---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-cockpit-route-input-boundary
family: cockpit-route-input-boundary
review: agent
reviewed: 2026-12-20
reviewer: subagent:cockpit-truth-reviewer
review_note: backlog:prove-red BUG-836-create-case-side-effect-and-cases-batch-abort RED then GREEN; independent review subagent:cockpit-truth-reviewer APPROVED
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
index 084a4025..6c2436e3 100644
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
diff --git a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
index cc6dc87b..618a50d9 100644
--- a/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
+++ b/packages/bizsim-pack/src/cockpit/projection-enrichment.ts
@@ -15,7 +15,7 @@ import { validationVerdict } from '../lib/md.ts'
 import { compareAgentPack } from '../lib/pack-id.ts'
 import { caseFiles, isArtifactReadError, readJsonObject } from '../lib/read.ts'
 import type { RunState } from '../lib/state.ts'
-import { fsFailureClauseOf, isRecord } from '../lib/value.ts'
+import { errorMessageOf, isRecord } from '../lib/value.ts'
 import type {
   ProjectionBlocker,
   ProjectionCandidateSummary,
@@ -45,7 +45,7 @@ export interface ProjectionEnrichment {
 
 function recordReadFailure(errors: string[], label: string, error: unknown): void {
   if (!isArtifactReadError(error)) throw error
-  const line = `${label}: ${fsFailureClauseOf(error)}`
+  const line = `${label}: ${errorMessageOf(error)}`
   if (!errors.includes(line)) errors.push(line)
 }
 
@@ -162,7 +162,7 @@ function collectResearchState(runDir: string, errors: string[]): ProjectionResea
   const res = readJsonObject(runDir, 'research/plan.json')
   if (!res.ok) {
     if (res.status !== 'absent') {
-      const line = `research/plan.json: ${fsFailureClauseOf(res.error)}`
+      const line = `research/plan.json: ${res.error.message}`
       if (!errors.includes(line)) errors.push(line)
     }
     return { status: 'absent', urlCount: 0, approved: false }
diff --git a/packages/bizsim-pack/src/cockpit/projection.ts b/packages/bizsim-pack/src/cockpit/projection.ts
--- a/packages/bizsim-pack/src/cockpit/projection.ts
+++ b/packages/bizsim-pack/src/cockpit/projection.ts
@@ -20,8 +20,7 @@
 import type { DecisionBrief } from '../lib/brief-core.ts'
 import { parseDocument, registerRows, tableRows } from '../lib/document.ts'
 import { validationVerdict } from '../lib/md.ts'
-import { canonicalPath } from '../lib/paths.ts'
-import { fsFailureClauseOf, isRecord } from '../lib/value.ts'
+import { errorMessageOf, isRecord } from '../lib/value.ts'
 import { collectProjectionEnrichment } from './projection-enrichment.ts'
 import type {
   ProjectionBlocker,
@@ -202,29 +201,13 @@
   if (!errors.includes(line)) errors.push(line)
 }
 
-/** Keep projection diagnostics portable: artifact paths are run-relative, never host paths. */
-function portableProjectionText(runDir: string, text: string): string {
-  const roots = new Set([path.resolve(runDir)])
-  try {
-    roots.add(canonicalPath(runDir))
-  } catch {
-    // The lexical root is enough when the run has already left the filesystem.
-  }
-  let shown = text
-  for (const root of [...roots].sort((left, right) => right.length - left.length)) {
-    if (root === path.parse(root).root) continue
-    shown = shown.split(`${root}${path.sep}`).join('').split(root).join('.')
-  }
-  return shown
-}
-
 /** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
 export function safeComparisonSet(runDir: string, errors: string[]): string[] | null {
   try {
     return comparisonSet(runDir)
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `decisions/DECISIONS.md: ${errorMessageOf(error)}`)
     return null
   }
 }
@@ -236,7 +219,7 @@
     return retryExhausted(runDir, members)
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `candidates: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `candidates: ${errorMessageOf(error)}`)
     return false
   }
 }
@@ -247,7 +230,7 @@
     return latestDecision(runDir, type, phases)
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `decisions/DECISIONS.md: ${errorMessageOf(error)}`)
     return null
   }
 }
@@ -263,7 +246,7 @@
     return tableRows(doc).length
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `${rel}: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `${rel}: ${errorMessageOf(error)}`)
     return 0
   }
 }
@@ -287,7 +270,7 @@
   const res = readJsonObject(runDir, 'basis/basis.json')
   if (res.status === 'absent') return null
   if (!res.ok) {
-    noteArtifact(errors, res.error, `basis/basis.json: ${fsFailureClauseOf(res.error)}`)
+    noteArtifact(errors, res.error, `basis/basis.json: ${res.error.message}`)
     return null
   }
   return basisCounts(res.value.items)
@@ -303,7 +286,7 @@
     names = files.list(dir).filter(name => name.endsWith('.json'))
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `panel/verdicts: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `panel/verdicts: ${errorMessageOf(error)}`)
     return { seats: 0, invalid: 0, unreadable: true, distribution }
   }
   let seats = 0
@@ -311,7 +294,7 @@
   for (const name of names) {
     const res = readJsonObject(runDir, path.join('panel/verdicts', name))
     if (!res.ok) {
-      noteArtifact(errors, res.error, `panel/verdicts/${name}: ${fsFailureClauseOf(res.error)}`)
+      noteArtifact(errors, res.error, `panel/verdicts/${name}: ${res.error.message}`)
       invalid += 1
       continue
     }
@@ -364,7 +347,7 @@
       exists = files.exists(dir)
     } catch (error) {
       if (!isArtifactReadError(error)) throw error
-      noteArtifact(errors, error, `${label}: ${fsFailureClauseOf(error)}`)
+      noteArtifact(errors, error, `${label}: ${errorMessageOf(error)}`)
       continue
     }
     if (!exists) continue
@@ -376,7 +359,7 @@
         .sort((left, right) => left.num - right.num)
     } catch (error) {
       if (!isArtifactReadError(error)) throw error
-      noteArtifact(errors, error, `${label}: ${fsFailureClauseOf(error)}`)
+      noteArtifact(errors, error, `${label}: ${errorMessageOf(error)}`)
       continue
     }
     const newest = names[names.length - 1]
@@ -397,7 +380,7 @@
       }
     } catch (error) {
       if (!isArtifactReadError(error)) throw error
-      noteArtifact(errors, error, `${shown}: ${fsFailureClauseOf(error)}`)
+      noteArtifact(errors, error, `${shown}: ${errorMessageOf(error)}`)
     }
     inspected.push({
       dir,
@@ -466,7 +449,7 @@
     return files.list(dir).some(name => /^iter-\d+$/.test(name))
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `${rel}: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `${rel}: ${errorMessageOf(error)}`)
     return false
   }
 }
@@ -478,7 +461,7 @@
     kind = files.kind(path.join(runDir, rel))
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `${rel}: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `${rel}: ${errorMessageOf(error)}`)
     return 'unreadable'
   }
   if (kind === 'missing') return 'missing'
@@ -529,7 +512,7 @@
     }
     return { path: 'deliverables/FINAL.md', exists: final.isFile }
   } catch (error) {
-    noteArtifact(errors, error, `deliverables/FINAL.md: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `deliverables/FINAL.md: ${errorMessageOf(error)}`)
     return { path: 'deliverables/FINAL.md', exists: false }
   }
 }
@@ -564,7 +547,7 @@
   }
   const noteArtifactError = (error: unknown): void => {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `decisions/DECISIONS.md: ${errorMessageOf(error)}`)
   }
   const due = (type: string): boolean => {
     let latest
@@ -595,7 +578,7 @@
       } catch (error) {
         // basisDigest wraps unreadable/corrupt basis or sources.json into plain Error;
         // degrade into errors[] rather than crashing the read-only projection.
-        const msg = isRecord(error) && typeof error.message === 'string' ? error.message : fsFailureClauseOf(error)
+        const msg = isRecord(error) && typeof error.message === 'string' ? error.message : errorMessageOf(error)
         pushUniqueError(errors, `basis/BASIS.md: ${msg}`)
         return false
       }
@@ -665,7 +648,7 @@
     block = pendingBlockRequest(runDir)
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `human/FEEDBACK.md: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `human/FEEDBACK.md: ${errorMessageOf(error)}`)
   }
   if (block) return ['block requested: a human must record block_disposition']
   let route = null
@@ -673,7 +656,7 @@
     route = latestDecision(runDir, 'review_route')
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    noteArtifact(errors, error, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
+    noteArtifact(errors, error, `decisions/DECISIONS.md: ${errorMessageOf(error)}`)
   }
   if (route?.option === 'stop') return ['review_route: stop']
   if (exhausted) {
@@ -711,7 +694,7 @@
     hitl = pendingHitl(runDir, state, readErrors)
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    pushUniqueError(readErrors, `decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
+    pushUniqueError(readErrors, `decisions/DECISIONS.md: ${errorMessageOf(error)}`)
   }
   const panel = panelStats(runDir, readErrors)
   // Gate lines can also arrive while the payload below reads documents (a parse
@@ -791,17 +774,8 @@
   }
   for (const line of gateErrors) pushUniqueError(errors, line)
   for (const line of readFailures) pushUniqueError(errors, line)
-  const portableErrors = errors.map(line => portableProjectionText(runDir, line))
-  const portableReadFailures = readFailures.map(line => portableProjectionText(runDir, line))
-  const portableBlockers = enriched.blockers
-    .map(blocker => blocker.kind === 'unreadable'
-      ? { ...blocker, message: portableProjectionText(runDir, blocker.message) }
-      : blocker)
-    .filter(blocker => blocker.kind !== 'unreadable' || portableReadFailures.includes(blocker.message))
   return {
     ...payload,
-    blockers: portableBlockers,
-    errors: portableErrors,
-    readErrors: portableReadFailures,
+    blockers: enriched.blockers.filter(blocker => blocker.kind !== 'unreadable' || readFailures.includes(blocker.message)),
   }
 }
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[new-case.ts](../../packages/bizsim-pack/src/cockpit/new-case.ts#L51)（`createCase`）· [default-workspace.ts](../../packages/bizsim-pack/src/host/default-workspace.ts#L115)（`isDshDefaultWorkspace`）· [cockpit/routes.ts](../../packages/bizsim-pack/src/cockpit/routes.ts#L829) · [projection.ts](../../packages/bizsim-pack/src/cockpit/projection.ts#L674)
- 永久回归落点：`tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: route input refusals leave no partial writes, batch degradation is per workspace, and projection errors are relative
