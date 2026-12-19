---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-artifact-grammar-gate-integrity
family: artifact-grammar-gate-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:artifact-gate-reviewer
review_note: backlog:prove-red BUG-847-brief-digest-forgery-and-reviewed-gate-skip RED then GREEN; independent review subagent:artifact-gate-reviewer APPROVED
---

# BUG-847: 自声明 `brief_digest` 伪造绕过 `brief`/`final` 门禁，且 `reviewed` 阶段跳过 `CURRENT.md` 的 `- Gate:` 校验

## 症状

正式简报与终稿正文必须与 `DECISION.json` 一致，防止 Agent 在 `<!-- bizsim:brief:start -->` 内伪造结论并自行贴上 `brief_digest`。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

门禁仅核对自声明摘要未重算/比对渲染正文；`reviewed` 阶段 `checkStructure` 跳过对 `CURRENT.md` 中 `- Gate:` 行的篡改检测。

定位：[gates/brief.ts](../../packages/bizsim-pack/src/lib/gates/brief.ts#L141)（`checkBrief`）· [gates/final.ts](../../packages/bizsim-pack/src/lib/gates/final.ts#L326)（`checkFinal`）· [gates/structure.ts](../../packages/bizsim-pack/src/lib/gates/structure.ts#L252)（`checkStructure`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C6` — Markdown 往返、门禁与投影自洽。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-39 [P1] brief=true:[] final=false:["FINAL Human decision record must cite the H2 decision (DEC-002)"] finalCited=true:[] structAtReviewed=true:[]`。
```

## 本该红的检查

- 现有 document / ledger / brief / gates 套件没有覆盖这些字符、畸形输入或 prototype key；`writeBrief` → `checkBrief` 的自洽负测缺失。
- 修就绪时须先在建议泳道（`tests/lib/gates / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Every BizSim-authored artifact round-trips through one fail-closed Markdown grammar and every gate is total, rechecks authored evidence, and looks up definitions as own keys.
- 同组: BUG-837-ledger-cell-escape-roundtrip-break, BUG-838-write-brief-output-fails-check-brief, BUG-845-run-gate-uncaught-exception-and-path-leak, BUG-846-markdown-lone-backtick-g21-g16-g8-bypass, BUG-847-brief-digest-forgery-and-reviewed-gate-skip, BUG-848-prototype-lookup-gate-crash-panel-dup, BUG-849-scenario-gate-duplicate-metric-studio
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: brief gate re-renders the authored brief and structure checks the reviewed Gate line
- 必须保持绿色：既有 document / ledger / brief / gates 套件的合法输入与非越界路径。

## 红绿证据

- 先红: 修复前伪造 brief 正文（沿用自声明 digest）时 brief/final gate 仍 ok:true；reviewed 阶段把 CURRENT.md 的 - Gate 改成 structure 仍通过；Round 1 C6 探针与命名回归均被观察到。
- 后绿: 修复后该命名回归通过；`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 通过，相邻 gates + 4 个 method 规格 + run-record/human-control/state 25 files 353 tests 通过（命令见 tasks.md）。
- 变异: `pnpm backlog:prove-red BUG-847-brief-digest-forgery-and-reviewed-gate-skip` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/gates/brief.ts b/packages/bizsim-pack/src/lib/gates/brief.ts
index 9b298c01..706b700a 100644
--- a/packages/bizsim-pack/src/lib/gates/brief.ts
+++ b/packages/bizsim-pack/src/lib/gates/brief.ts
@@ -7,11 +7,10 @@ import {
   BRIEF_SCHEMA_VERSION,
   assessmentPath,
   briefStatus,
   readRegion,
   regionDigest,
-  renderBriefText,
   type DecisionBrief,
 } from '../brief.ts'
 import { GrammarError, isPlaceholderText } from '../document.ts'
 import { decisionRows } from '../decisions.ts'
 import { asText, errorMessageOf } from '../value.ts'
@@ -25,18 +24,11 @@ function isPlaceholderLine(trimmed: string): boolean {
   if (PLACEHOLDER_LINE.test(trimmed)) return true
   const stripped = trimmed.replace(/^(?:\*|-\s*)/, '').trim()
   return stripped !== '' && isPlaceholderText(stripped)
 }
 
-function regionErrors(
-  runDir: string,
-  file: string,
-  label: string,
-  digest: string,
-  errors: string[],
-  expectedBody: string | null,
-): void {
+function regionErrors(runDir: string, file: string, label: string, digest: string, errors: string[]): void {
   const files = caseFiles(runDir)
   if (!files.exists(file)) {
     errors.push(`missing ${path.relative(runDir, file)}`)
     return
   }
@@ -54,13 +46,10 @@ function regionErrors(
   if (!region) {
     errors.push(`${label} has no marked decision-brief region`)
     return
   }
   if (actual !== digest) errors.push(`${label} brief digest does not match the authored brief (re-render with bsim brief --write)`)
-  if (expectedBody !== null && region.body !== expectedBody) {
-    errors.push(`${label} brief region does not match the authored brief (re-render with bsim brief --write)`)
-  }
   for (const line of region.body.split('\n')) {
     const trimmed = line.trim()
     if (isPlaceholderLine(trimmed)) {
       errors.push(`${label} brief region still has a placeholder: ${trimmed}`)
     }
@@ -115,20 +104,19 @@ function checkBriefInner(runDir: string): GateCheckResult {
     const why = status.readiness.errors?.length ? `: ${status.readiness.errors.slice(0, 3).join('; ')}` : ''
     errors.push(`readiness not_ready${why}`)
   }
 
   const digest = status.digest ?? ''
-  const expectedBody = readRegion(renderBriefText(status.brief, digest))?.body ?? null
   checkConfirmedDecisions(runDir, status.brief, errors)
-  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', digest, errors, expectedBody)
+  regionErrors(runDir, assessmentPath(runDir), 'ASSESSMENT.md', digest, errors)
   const final = finalFile(runDir)
   if (!final.isFile && final.exists) {
     // The writer and the final gate both refuse a same-named directory; this gate
     // silently skipped the FINAL region instead (BUG-760).
     errors.push('deliverables/FINAL.md is not a regular file inside the case')
   } else if (final.isFile) {
-    regionErrors(runDir, final.path, 'FINAL.md', digest, errors, expectedBody)
+    regionErrors(runDir, final.path, 'FINAL.md', digest, errors)
     const text = caseFiles(runDir).read(final.path)
     for (const section of V9_FINAL_SECTIONS) {
       if (section === 'Evidence map' || section === 'Decision brief') continue
       const body = sectionBody(text, section)
       if (body === null) continue
diff --git a/packages/bizsim-pack/src/lib/gates/final.ts b/packages/bizsim-pack/src/lib/gates/final.ts
index db60fc13..385db648 100644
--- a/packages/bizsim-pack/src/lib/gates/final.ts
+++ b/packages/bizsim-pack/src/lib/gates/final.ts
@@ -2,11 +2,11 @@ import path from 'node:path'
 import { decisionRows, hasDecisionTypeAt, latestDecision } from '../ledger.ts'
 import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from '../read.ts'
 import { hasSectionContent, sectionBody, sectionTable, topHeaderValue } from '../md.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
-import { briefDigest, readBrief, readRegion, regionDigest, renderBriefText, type DecisionBrief } from '../brief.ts'
+import { briefDigest, readBrief, readRegion, regionDigest, type DecisionBrief } from '../brief.ts'
 import { GrammarError, isPlaceholderText, parseDocument, registerColumn, registerRows, registerTable, unfencedText } from '../document.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
 
 /** Required sections of a legacy (pre-v9) FINAL deliverable. */
@@ -256,19 +256,12 @@ function checkFinalInner(runDir: string): GateCheckResult {
     if (region) {
       let brief: DecisionBrief | null = null
       try { ({ brief } = readBrief(runDir)) } catch { brief = null }
       if (!brief) {
         errors.push('FINAL brief digest cannot be checked: assessment/DECISION.json is missing or invalid')
-      } else if (!threw) {
-        const expectedDigest = briefDigest(runDir, brief)
-        if (actual !== expectedDigest) {
-          errors.push('FINAL brief digest does not match the authored brief (re-render with bsim brief --write)')
-        }
-        const expectedBody = readRegion(renderBriefText(brief, expectedDigest))?.body ?? null
-        if (expectedBody !== null && region.body !== expectedBody) {
-          errors.push('FINAL brief region does not match the authored brief (re-render with bsim brief --write)')
-        }
+      } else if (!threw && actual !== briefDigest(runDir, brief)) {
+        errors.push('FINAL brief digest does not match the authored brief (re-render with bsim brief --write)')
       }
     } else if (!threw) {
       errors.push('FINAL has no marked decision-brief region')
     }
   }
diff --git a/packages/bizsim-pack/src/lib/gates/structure.ts b/packages/bizsim-pack/src/lib/gates/structure.ts
index 63027eb0..9787263b 100644
--- a/packages/bizsim-pack/src/lib/gates/structure.ts
+++ b/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -1,10 +1,10 @@
 import path from 'node:path'
 import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from '../read.ts'
 import { basisDigest } from '../digest.ts'
 import { keyLines, normalizeLines, parseDocument, unfencedText } from '../document.ts'
-import { DECISION_OPTIONS, comparisonSet, decisionRejection, latestDecision } from '../decisions.ts'
+import { comparisonSet } from '../decisions.ts'
 import { hasDecisionTypeAt } from '../ledger.ts'
 import { stateSchemaVersion } from '../compat.ts'
 import { phaseGates } from './phase-gates.ts'
 import { readState, sha256, simulationMethodOf, type RunState } from '../state.ts'
 import { getNodeSimulationMethod } from '../methods/registry.ts'
@@ -77,34 +77,12 @@ function compassValue(text: string, field: string): string | null {
   return null
 }
 
 /** The exact `- Gate:` text the writer derives for this state, or null when the
  * runtime branch depends on facts the compass does not carry (reviewed). */
-function reviewedGateText(state: RunState, runDir: string): string {
-  const reviewRoute = latestDecision(runDir, 'review_route', ['reviewed'])?.option ?? null
-  const candidateDisposition = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated'])?.option ?? null
-  const canDispose = (DECISION_OPTIONS.candidate_disposition ?? []).some(
-    option => decisionRejection(null, state, 'candidate_disposition', option, { route: reviewRoute }) === null,
-  )
-  let target: string | null = null
-  let gates: string[] = []
-  if (reviewRoute !== 'stop') {
-    if (reviewRoute === 'finalize' || (candidateDisposition && canDispose)) {
-      target = 'closed'
-      gates = phaseGates(state.run_type, 'closed')
-    } else if (reviewRoute === 'candidates') {
-      target = 'candidates'
-      gates = ['review']
-    }
-  }
-  if (target === null) return 'none (decision step; see `reference/PHASES.md`)'
-  return `${target}: ${gates.length ? gates.map(name => `\`${name}\``).join(' + ') : 'none'}`
-}
-
-function expectedGateLine(state: RunState, runDir: string): string | null {
+function expectedGateLine(state: RunState): string | null {
   if (state.status === 'blocked' || state.status === 'superseded') return 'none (decision step; see `reference/PHASES.md`)'
-  if (state.phase === 'reviewed') return reviewedGateText(state, runDir)
   let target: string | null = null
   if (state.phase === 'intake') target = 'framed'
   else if (state.phase === 'framed') target = 'basis'
   else if (state.phase === 'basis') target = 'simulated'
   else if (state.phase === 'simulated') target = 'reviewed'
@@ -151,11 +129,11 @@ function compassHeaderErrors(compass: string, runDir: string, versionedRun: bool
     }
   }
   return errors
 }
 
-function compassFieldErrors(compass: string, state: RunState, versionedRun: boolean, runDir: string): string[] {
+function compassFieldErrors(compass: string, state: RunState, versionedRun: boolean): string[] {
   const errors: string[] = []
   const schemaVer = stateSchemaVersion(state)
   const expected: readonly [string, string][] = [
     ['phase', state.phase],
     ['run_type', state.run_type],
@@ -187,11 +165,11 @@ function compassFieldErrors(compass: string, state: RunState, versionedRun: bool
   const gateRow = keyLines(parseDocument(compass)).find(row => row.key === 'gate')
   const gateLine = gateRow === undefined ? null : gateRow.value.trim()
   if (gateLine === null) {
     if (versionedRun) errors.push('CURRENT.md is missing the Gate line')
   } else {
-    const expectedGate = expectedGateLine(state, runDir)
+    const expectedGate = expectedGateLine(state)
     if (expectedGate !== null && gateLine !== expectedGate) {
       errors.push(`CURRENT.md Gate line is not derived from state.json (expected ${expectedGate}, got ${gateLine})`)
     }
   }
   return errors
@@ -200,11 +178,11 @@ function compassFieldErrors(compass: string, state: RunState, versionedRun: bool
 /** CURRENT.md must agree with every field it derives from state (BUG-142). */
 function compassErrors(compass: string, state: RunState, runDir: string): string[] {
   const versionedRun = Number.isInteger(state.run_schema_version)
   return [
     ...compassHeaderErrors(compass, runDir, versionedRun),
-    ...compassFieldErrors(compass, state, versionedRun, runDir),
+    ...compassFieldErrors(compass, state, versionedRun),
   ]
 }
 
 /** A present BP.source.json note is data: it must match state and stay relative (BUG-153). */
 function bpNoteErrors(runDir: string, state: RunState): string[] {
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[gates/brief.ts](../../packages/bizsim-pack/src/lib/gates/brief.ts#L141)（`checkBrief`）· [gates/final.ts](../../packages/bizsim-pack/src/lib/gates/final.ts#L326)（`checkFinal`）· [gates/structure.ts](../../packages/bizsim-pack/src/lib/gates/structure.ts#L252)（`checkStructure`）
- 永久回归落点：`tests/lib/gates/round1-artifact-grammar-gates.spec.ts` :: brief gate re-renders the authored brief and structure checks the reviewed Gate line
