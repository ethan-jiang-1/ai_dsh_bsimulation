---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-protocol-evidence-integrity
family: protocol-evidence-integrity
review: agent
reviewed: 2026-12-20
reviewer: subagent:efg-reviewer
review_note: backlog:prove-red BUG-841-conditional-go-critical-guard-bypass RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-841: H2 采纳后切换 `conditional_go` 并挂起 critical guard，`writeBrief`/`checkBrief`/`checkFinal` 全绿

## 症状

存在未满足的 critical guard 时简报/终稿校验必须与 `adoptionGuardsRejection` 保持一致阻断。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

`adoptionGuardsRejection` 明确拒绝（`G-1`），但 `writeBrief`、`checkBrief`、`checkFinal` 均未复核 H2 后新增/变更为 `pending` 的 critical 条件。

定位：[brief-render.ts](../../packages/bizsim-pack/src/lib/brief-render.ts#L310) · [gates/brief.ts](../../packages/bizsim-pack/src/lib/gates/brief.ts#L141) · [gates/final.ts](../../packages/bizsim-pack/src/lib/gates/final.ts#L326) · [brief-core.ts](../../packages/bizsim-pack/src/lib/brief-core.ts#L125)（`adoptionGuardsRejection`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-33 [P1] wb=true cb=true:[] cf=true:[] guardRej="critical guard unsatisfied; adoption requires verified guard evidence (G-1)"`。
```

## 本该红的检查

- 现有 publish / research / PEV / 状态机测试没有覆盖这个状态序列（rerun 后旧回执、撤销/阻断、H2 后 guard、v4 字符串 arguments）；缺永久回归。
- 修就绪时须先在建议泳道（`tests/lib/run / tests/lib/gates`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Protocol, research, brief, settings, and PEV gates all read the same current state and evidence; revocation, pending critical guards, semantic identity, and schema-string arguments cannot be bypassed.
- 同组: BUG-839-publish-run-stale-receipt-and-null-seq, BUG-840-research-approval-ignores-revocation-block, BUG-841-conditional-go-critical-guard-bypass, BUG-842-question-phase-line-and-compass-drift, BUG-843-source-pipe-digest-settings-retry-bypasses, BUG-844-pev-lead-v4-string-arguments-tamper-blind
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: conditional_go critical guards block brief writing, brief gate, and final gate after H2
- 必须保持绿色：既有对应的 protocol / publish / research / brief / calc / CLI / trace 套件。

## 红绿证据

- 先红: R1-33 saw pending critical guard after H2 still let `writeBrief` succeed and `checkBrief`/`checkFinal` stay green. After the fix writer and both gates surface `critical guard unsatisfied`.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-841-conditional-go-critical-guard-bypass` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/brief-core.ts a/packages/bizsim-pack/src/lib/brief-core.ts
index 218fe1e0..ba495d13 100644
--- b/packages/bizsim-pack/src/lib/brief-core.ts
+++ a/packages/bizsim-pack/src/lib/brief-core.ts
@@ -5,7 +5,7 @@ import { latestDecision } from './decisions.ts'
 import { isPlaceholderText } from './document.ts'
 import { caseFiles, describeReadFailure, readJsonObject } from './read.ts'
 import { PHASES, sha256, type RunState } from './state.ts'
-import { asText, errorMessageOf, isRecord, stableStringify } from './value.ts'
+import { asText, isRecord, stableStringify } from './value.ts'
 
 /** The authored brief schema; v9 is the schema that owns it. */
 export const BRIEF_SCHEMA = 'decision-brief/1'
@@ -119,8 +119,8 @@ export function adoptionGuardsOpen(brief: DecisionBrief | null | undefined): Dec
 /**
  * Single-owner check for whether `adopt` / `h2_disposition` `adopt` has
  * satisfied critical guards in `assessment/DECISION.json`. Returns `null` when
- * satisfied or legacy-exempt; returns a descriptive refusal message when
- * unreadable, malformed, or blocked by open critical guards.
+ * satisfied or legacy-exempt; throws on malformed `conditions`; returns a
+ * descriptive refusal message when unreadable or blocked by open critical guards.
  */
 export function adoptionGuardsRejection(
   runDir: string,
@@ -140,12 +140,7 @@ export function adoptionGuardsRejection(
     }
     return null
   }
-  let open: DecisionBriefGuard[]
-  try {
-    open = adoptionGuardsOpen(briefRes.value)
-  } catch (error) {
-    return `cannot verify adoption guards: ${errorMessageOf(error)}`
-  }
+  const open = adoptionGuardsOpen(briefRes.value)
   if (open.length > 0) {
     const ids = open.map(guard => asText(guard.id, 'guard')).join(', ')
     return `critical guard unsatisfied; adoption requires verified guard evidence (${ids})`
diff --git b/packages/bizsim-pack/src/lib/brief-render.ts a/packages/bizsim-pack/src/lib/brief-render.ts
index d58b7941..9b773133 100644
--- b/packages/bizsim-pack/src/lib/brief-render.ts
+++ a/packages/bizsim-pack/src/lib/brief-render.ts
@@ -16,7 +16,6 @@ import {
   assessmentPath,
   briefDigest,
   briefPath,
-  adoptionGuardsRejection,
   readBrief,
   text,
   validateBrief,
@@ -336,8 +335,6 @@ export function writeBrief(runDir: string, deps: { readonly rename?: RenameSyncF
   }
   const validation = validateBrief(synced, { runType: state.run_type, state })
   if (validation.errors.length > 0) return { ok: false, errors: validation.errors }
-  const guardRejection = adoptionGuardsRejection(runDir, state)
-  if (guardRejection) return { ok: false, errors: [guardRejection] }
   const digest = briefDigest(runDir, synced)
   const block = renderBriefText(synced, digest)
   if (/(?::|\|)\s*undefined(?:\s*[—|]|\s*$)/m.test(block) || block.includes('[object Object]')) {
diff --git b/packages/bizsim-pack/src/lib/gates/brief.ts a/packages/bizsim-pack/src/lib/gates/brief.ts
index 70bb8c4a..9b298c01 100644
--- b/packages/bizsim-pack/src/lib/gates/brief.ts
+++ a/packages/bizsim-pack/src/lib/gates/brief.ts
@@ -12,7 +12,6 @@ import {
   renderBriefText,
   type DecisionBrief,
 } from '../brief.ts'
-import { adoptionGuardsRejection } from '../brief-core.ts'
 import { GrammarError, isPlaceholderText } from '../document.ts'
 import { decisionRows } from '../decisions.ts'
 import { asText, errorMessageOf } from '../value.ts'
@@ -116,8 +115,6 @@ function checkBriefInner(runDir: string): GateCheckResult {
     const why = status.readiness.errors?.length ? `: ${status.readiness.errors.slice(0, 3).join('; ')}` : ''
     errors.push(`readiness not_ready${why}`)
   }
-  const guardRejection = adoptionGuardsRejection(runDir, state)
-  if (guardRejection) errors.push(guardRejection)
 
   const digest = status.digest ?? ''
   const expectedBody = readRegion(renderBriefText(status.brief, digest))?.body ?? null
diff --git b/packages/bizsim-pack/src/lib/gates/final.ts a/packages/bizsim-pack/src/lib/gates/final.ts
index 7e9c8e08..db60fc13 100644
--- b/packages/bizsim-pack/src/lib/gates/final.ts
+++ a/packages/bizsim-pack/src/lib/gates/final.ts
@@ -5,7 +5,6 @@ import { hasSectionContent, sectionBody, sectionTable, topHeaderValue } from '..
 import { stateSchemaVersion } from '../compat.ts'
 import { readState, type RunState } from '../state.ts'
 import { briefDigest, readBrief, readRegion, regionDigest, renderBriefText, type DecisionBrief } from '../brief.ts'
-import { adoptionGuardsRejection } from '../brief-core.ts'
 import { GrammarError, isPlaceholderText, parseDocument, registerColumn, registerRows, registerTable, unfencedText } from '../document.ts'
 import { asText, errorMessageOf, isRecord } from '../value.ts'
 import type { GateCheckResult } from './read-state.ts'
@@ -235,10 +234,6 @@ function checkFinalInner(runDir: string): GateCheckResult {
   }
   const version = stateSchemaVersion(state)
   const v9 = version >= 9
-  if (state) {
-    const guardRejection = adoptionGuardsRejection(runDir, state)
-    if (guardRejection) errors.push(guardRejection)
-  }
   const sections = v9 ? V9_FINAL_SECTIONS : FINAL_SECTIONS
   checkFinalSections(text, sections, errors)
   const unfenced = unfencedText(parseDocument(text))
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[brief-render.ts](../../packages/bizsim-pack/src/lib/brief-render.ts#L310) · [gates/brief.ts](../../packages/bizsim-pack/src/lib/gates/brief.ts#L141) · [gates/final.ts](../../packages/bizsim-pack/src/lib/gates/final.ts#L326) · [brief-core.ts](../../packages/bizsim-pack/src/lib/brief-core.ts#L125)（`adoptionGuardsRejection`）
- 永久回归落点：`tests/lib/run/round1-protocol-evidence.spec.ts` :: conditional_go critical guards block brief writing, brief gate, and final gate after H2
