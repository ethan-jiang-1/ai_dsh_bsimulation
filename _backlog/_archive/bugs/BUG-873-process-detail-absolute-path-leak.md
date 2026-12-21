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
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-873-process-detail-absolute-path-leak RED then GREEN
---

# BUG-873: projection?detail=process leaks the absolute run directory in errors[]

## 症状

把 `<runDir>/logs/checks.md` 换成目录后，`buildProcessDetail(runDir, state)` 返回：

```text
errors: ["<runDir>/logs/checks.md: logs/checks.md: is a directory, not a regular file"]
```

`GET /bizsim/projection?run=<runDir>&detail=process` 的 200 响应体含绝对 `<runDir>`。违反 `openspec/specs/cockpit/projection/spec.md`「A `/bizsim/*` read route SHALL NOT answer raw parser text, an OS errno name, or an absolute host path」。

## 根因

cockpit/process.ts 的 `buildProcessDetail`（`readBounded`、`readPev`）把传给 `readBounded` 的绝对路径 `path.join(runDir, 'logs/checks.md')` / `path.join(dir, latest, 'VALIDATE.md')` 前缀进 `errors`；Round 1 的 portability scrub 只改了 cockpit/projection.ts。改为 run-relative label + `fsFailureClauseOf` 即可。

## 复现

`pnpm exec tsx runtime/round2-hunt/cockpit-workspace/poc.ts`（E1 段；含 in-memory host 的 route 断言）

## 本该红的检查

没有 `detail=process` 的 portability 断言；Round 1 回归只扫 `buildProjection().errors/readErrors/blockers`。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/process-detail-portability.spec.ts :: `detail=process errors never carry the absolute run directory`
- 必须保持：合法 detail=process 的输出形状。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "detail=process errors never carry the absolute run directory" tests/lib/cockpit/process-detail-portability.spec.ts` -> detail=process errors included <runDir>/logs/checks.md: logs/checks.md: is a directory, not a regular file
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-873-process-detail-absolute-path-leak` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/process.ts a/packages/bizsim-pack/src/cockpit/process.ts
index 56a4d564..40fe45f1 100644
--- b/packages/bizsim-pack/src/cockpit/process.ts
+++ a/packages/bizsim-pack/src/cockpit/process.ts
@@ -16,7 +16,7 @@ import { validationVerdict } from '../lib/md.ts'
 import { PHASES, type RunState } from '../lib/state.ts'
 import { PHASE_LOG_GATES, phaseGates } from '../lib/check.ts'
 import { hasSessionLog, listChildSubagents, type ChildSubagentSummary } from '../lib/session-log.ts'
-import { asText, fsFailureClauseOf, isRecord } from '../lib/value.ts'
+import { asText, errorMessageOf, isRecord } from '../lib/value.ts'
 
 /**
  * Read-only process document for the cockpit. It reads only known bundle files,
@@ -137,17 +137,17 @@ export interface ProcessDetail {
   readonly errors: string[]
 }
 
-function readBounded(files: CaseFilesHandle, file: string, label: string, errors: string[]): string | null {
+function readBounded(files: CaseFilesHandle, file: string, errors: string[]): string | null {
   try {
     const stat = files.stat(file)
     if (stat === null) throw new Error('missing')
     if (stat.size > MAX_FILE_BYTES) {
-      errors.push(`${label}: larger than ${MAX_FILE_BYTES} bytes; ignored`)
+      errors.push(`${file}: larger than ${MAX_FILE_BYTES} bytes; ignored`)
       return null
     }
     return files.read(file)
   } catch (error) {
-    errors.push(`${label}: ${fsFailureClauseOf(error)}`)
+    errors.push(`${file}: ${errorMessageOf(error)}`)
     return null
   }
 }
@@ -221,7 +221,7 @@ function parseHitl(runDir: string, errors: string[]): HitlProcessRow[] {
   } catch (error) {
     // A directory or an unreadable ledger is reportable data for the surface.
     if (!isArtifactReadError(error)) throw error
-    errors.push(`decisions/DECISIONS.md: ${fsFailureClauseOf(error)}`)
+    errors.push(`decisions/DECISIONS.md: ${errorMessageOf(error)}`)
     return []
   }
 }
@@ -231,7 +231,7 @@ function artifactPresent(files: CaseFilesHandle, runDir: string, rel: string, er
     return files.exists(path.join(runDir, rel))
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    pushUniqueError(errors, `${rel}: ${fsFailureClauseOf(error)}`)
+    pushUniqueError(errors, `${rel}: ${errorMessageOf(error)}`)
     return false
   }
 }
@@ -245,13 +245,13 @@ function readVerdicts(runDir: string, errors: string[]): { readonly verdicts: Pr
     names = files.list(dir).filter(name => name.endsWith('.json')).sort()
   } catch (error) {
     if (!isArtifactReadError(error)) throw error
-    pushUniqueError(errors, `panel/verdicts: ${fsFailureClauseOf(error)}`)
+    pushUniqueError(errors, `panel/verdicts: ${errorMessageOf(error)}`)
     return { verdicts: [], truncated: false }
   }
   const truncated = names.length > MAX_VERDICTS
   const verdicts: ProcessVerdictRow[] = []
   for (const name of names.slice(0, MAX_VERDICTS)) {
-    const text = readBounded(files, path.join(dir, name), `panel/verdicts/${name}`, errors)
+    const text = readBounded(files, path.join(dir, name), errors)
     if (text === null) continue
     const parsed = parseJsonObject(text, `panel/verdicts/${name}`)
     if (!parsed.ok) {
@@ -319,10 +319,9 @@ function readPev(runDir: string, state: RunState, errors: string[]): ProcessPevS
   }
   const { dir, iteration: latest, truncated } = picked
   const file = path.join(dir, latest, 'VALIDATE.md')
-  const label = `${picked.label}/${latest}/VALIDATE.md`
   const files = caseFiles(runDir)
   const beforeCount = errors.length
-  const text = readBounded(files, file, label, errors)
+  const text = readBounded(files, file, errors)
   // Avoid duplicating errors already pushed by selectLatestPevLane for the same file.
   if (errors.length > beforeCount) {
     const deduped = [...new Set(errors)]
@@ -336,7 +335,7 @@ function readPev(runDir: string, state: RunState, errors: string[]): ProcessPevS
       verdict = validationVerdict(text)
     } catch (error) {
       if (error instanceof GrammarError) {
-        pushUniqueError(errors, `${label}: ${error.message}`)
+        pushUniqueError(errors, `${file}: ${error.message}`)
       } else {
         throw error
       }
@@ -373,7 +372,7 @@ function phaseArtifacts(
       }
       return final.isFile
     } catch (error) {
-      errors.push(`deliverables/FINAL.md: ${fsFailureClauseOf(error)}`)
+      errors.push(`deliverables/FINAL.md: ${errorMessageOf(error)}`)
       return false
     }
   })()
@@ -596,7 +595,7 @@ export function buildProcessDetail(runDir: string, state: RunState, options: Bui
   const errors: string[] = []
   const hitl = parseHitl(runDir, errors)
   const files = caseFiles(runDir)
-  const checksText = readBounded(files, path.join(runDir, 'logs/checks.md'), 'logs/checks.md', errors)
+  const checksText = readBounded(files, path.join(runDir, 'logs/checks.md'), errors)
   const checks = checksText === null ? [] : parseChecks(checksText, errors)
   const { gates, unresolved } = aggregateGates(checks, state)
   const { verdicts, truncated: verdictsTruncated } = readVerdicts(runDir, errors)
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.ts`（`buildProcessDetail` / `readBounded` / `readPev`）
- 契约：`openspec/specs/cockpit/projection/spec.md` "Read-route failures are coded, portable refusals"
