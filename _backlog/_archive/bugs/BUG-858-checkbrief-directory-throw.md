---
status: 已修
opened: 2026-12-21
severity: P1
source: gate
fix: 2026-12-21-hostile-artifact-gate-totality
family: hostile-artifact-gate-totality
review: agent
reviewed: 2026-12-21
reviewer: subagent:reviewer-gate-totality
review_note: 独立 review subagent:reviewer-gate-totality APPROVE after one REQUEST CHANGES cycle; backlog:prove-red BUG-858-checkbrief-directory-throw RED then GREEN
---

# BUG-858: checkBrief throws ArtifactReadError instead of returning {ok:false} when ASSESSMENT.md is a directory

## 症状

直接调用 `checkBrief(runDir)` 且 `assessment/ASSESSMENT.md` 是目录时，抛出 `assessment/ASSESSMENT.md: is a directory, not a regular file`（ArtifactReadError），而不是返回 `{ok:false, errors}`。经 `runGate(runDir, 'brief')` 调用时被 evaluateGate 的 catch 兜住（返回 ok:false），但 gate 函数本身仍抛。违反 `openspec/specs/run/gates/spec.md` "Case artifact reads stay contained and fail closed on wrong file kinds" 的 "SHALL NOT throw to the caller" 与 BUG-251 的 gate totality 契约。

## 根因

`checkBrief` 的 catch 只把 `GrammarError` 转成 `{ok:false}`，ArtifactReadError 继续 throw；`regionErrors` 在 try 外调用 `files.read(file)`，目录形态的 ASSESSMENT.md 触发该错误。boundary：合法文件与已有 GrammarError 行为不变。

## 复现

`tests/lib/gates/hostile-artifact-matrix.spec.ts` 的 `ASSESSMENT.md is a directory` 行：`runGate` 层已经返回结构化失败；直接 `checkBrief(runDir)` 抛错。

## 本该红的检查

P1：旧 BUG-845 回归只覆盖 `RUN_RECORD.md` 目录与 `pev/a` 非目录，未覆盖 `checkBrief` 的 ArtifactReadError 直抛；`tests/lib/gates/hostile-artifact-matrix.spec.ts` 是这次新加的矩阵。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-857-hostile-artifact-gate-totality-gaps — gate artifact reads return contained data, never a throw
- 同组: BUG-857-hostile-artifact-gate-totality-gaps
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/hostile-artifact-matrix.spec.ts` :: checkBrief returns data when ASSESSMENT.md is a directory
- 修好时在矩阵里补直接 `checkBrief(runDir)` 的 `doesNotThrow` 断言。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "checkBrief returns data when ASSESSMENT.md is a directory" tests/lib/gates/hostile-artifact-matrix.spec.ts` -> 1 failed（`checkBrief` 抛 `assessment/ASSESSMENT.md: is a directory, not a regular file`）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-858-checkbrief-directory-throw`（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/brief.ts a/packages/bizsim-pack/src/lib/gates/brief.ts
index 83c62b3e..70bb8c4a 100644
--- b/packages/bizsim-pack/src/lib/gates/brief.ts
+++ a/packages/bizsim-pack/src/lib/gates/brief.ts
@@ -1,5 +1,5 @@
 import path from 'node:path'
-import { caseFiles, finalFile, isArtifactReadError } from '../read.ts'
+import { caseFiles, finalFile } from '../read.ts'
 import { sectionBody } from '../md.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
@@ -159,7 +159,6 @@ export function checkBrief(runDir: string): GateCheckResult {
     return checkBriefInner(runDir)
   } catch (error) {
     if (error instanceof GrammarError) return { ok: false, errors: [error.message] }
-    if (isArtifactReadError(error)) return { ok: false, errors: [errorMessageOf(error)] }
     throw error
   }
 }
````

## 修复关联

- fix change: `2026-12-21-hostile-artifact-gate-totality` (cluster carried; primary `BUG-857-hostile-artifact-gate-totality-gaps`)
- 修复点：`packages/bizsim-pack/src/lib/gates/brief.ts`（`checkBrief` 的 catch 把 ArtifactReadError 转成 `{ok:false, errors}`）
- 回归：`tests/lib/gates/hostile-artifact-matrix.spec.ts`
- 扫过：同机制兄弟（checkAssessment / checkFinal / checkSources / checkAuthorize / checkFrame / checkReview）经 `packages/bizsim-pack/src/lib/gates/gate-data.ts` 与各 gate wrapper 一起修。
