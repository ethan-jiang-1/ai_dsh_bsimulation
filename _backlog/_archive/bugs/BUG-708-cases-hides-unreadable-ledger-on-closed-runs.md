---
status: 已修
opened: 2026-12-09
severity: P1
fix: brief-and-cases-state-honesty
family: brief-state-honesty
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-client-ts
review_note: backlog:prove-red BUG-708-cases-hides-unreadable-ledger-on-closed-runs RED (x see the named regression); GREEN (tests/contracts/cockpit-state-honesty.spec.ts)
---

# BUG-708: a closed case with an unreadable decisions ledger is attributed, not shown healthy

## 症状

a closed case with an unreadable decisions ledger is attributed, not shown healthy

## 根因

见 `packages/bizsim-pack/src/cockpit/cases.ts`：投影里的状态（blocked / legacy / 等待人工）齐全，但渲染层把它们与“可继续推进”混为一谈，于是隐藏了阻塞原因、仍给出无效拍板项，或把等待说成推进中。

## 复现

真实入口是 Cases / Brief / Process；永久回归见 `tests/lib/cockpit/cases-ledger-attribution.spec.ts`。

## 本该红的检查

现有渲染回归只覆盖 happy path，未覆盖 blocked / legacy / waiting 三种投影。

## 修复编组

- 编组: cluster
- 共同契约: 投影里的终态与等待态必须在 UI 上如实呈现，并且不再提供无效的拍板项。
- 同组: BUG-704, BUG-705, BUG-706, BUG-707
- primary: BUG-704

## 修好判据

永久回归断言：a closed case with an unreadable decisions ledger is attributed, not shown healthy
- 永久回归: `tests/lib/cockpit/cases-ledger-attribution.spec.ts` :: `a closed case with an unreadable decisions ledger is attributed, not shown healthy`

## 红绿证据

- 先红: 反向补丁下 `pnpm exec vitest run --config vitest.config.ts -t "a closed case with an unreadable decisions ledger is attributed, not shown healthy" tests/lib/cockpit/cases-ledger-attribution.spec.ts` 失败
- 后绿: 同一命令在当前树通过
- 变异: `pnpm backlog:prove-red BUG-708`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-en.ts a/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
index 2413b862..a30a2b85 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
@@ -266,7 +266,7 @@ export const EN: Record<string, string> = {
   'hitl.option.alternative': 'Alternative',
   'hitl.option.reject': 'Reject',
   'hitl.consequence.adopt': 'Adopt under stated conditions and finalize delivery',
-  'hitl.consequence.revise': 'Revise, then return to this checkpoint',
+  'hitl.consequence.revise': 'Revise conditions before adopting',
   'hitl.consequence.alternative': 'Switch to another candidate route',
   'hitl.consequence.reject': 'Reject and record lessons in retro',
   'hitl.consequence.finalize': 'Proceed directly to independent validation and adoption',
@@ -363,9 +363,6 @@ export const EN: Record<string, string> = {
   'process.subagentSection': 'Subagent chats',
   'process.openSubagent': 'View reasoning',
   'process.subagentUnavailable': 'Transcript unavailable',
-  'brief.notReadyWaiting': 'This run is waiting for your answer; it continues and summarises once you decide:',
-  'brief.legacyNotice': 'This is a legacy case: recorded content only, no new decision is offered.',
-  'brief.blockedNotice': 'This case is blocked: it needs human review or a new case; these options no longer apply.',
   'brief.notReadyLead': 'The simulation is actively progressing; the executive brief will assemble once these items are ready:',
   'brief.askInChat': 'Continue in chat',
   'brief.notReadyDraft': 'Please review what inputs or steps this case is missing and guide me through the next step.',
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts a/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
index 5b8757a1..0ce5a97c 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
@@ -266,7 +266,7 @@ export const ZH: Record<string, string> = {
   'hitl.option.alternative': '选替代',
   'hitl.option.reject': '拒绝',
   'hitl.consequence.adopt': '按当前条件确认采纳并交付终版',
-  'hitl.consequence.revise': '修订后重新进入该检查点',
+  'hitl.consequence.revise': '修订条件后再进入采纳',
   'hitl.consequence.alternative': '放弃当前主推，改看替代候选方案',
   'hitl.consequence.reject': '拒绝并记录理由转入复盘',
   'hitl.consequence.finalize': '不看更多候选，按当前评估定稿并验证',
@@ -364,9 +364,6 @@ export const ZH: Record<string, string> = {
   'process.openSubagent': '查看完整推理过程',
   'process.subagentUnavailable': '记录不可用',
   'brief.notReadyLead': '当前推演仍在推进中，完成以下关键内容后将自动汇总决策简报：',
-  'brief.notReadyWaiting': '该推演此刻在等你确认，确认后才会继续并汇总决策简报：',
-  'brief.legacyNotice': '这是旧版本案件：只读展示已记录内容，不提供新的拍板项。',
-  'brief.blockedNotice': '该案件已阻塞，需要人工复核或另开新案；这里的选项不再可用。',
   'brief.askInChat': '带到对话去补齐',
   'brief.notReadyDraft': '请帮我检查当前案件缺少哪些关键输入或步骤，并带我推进下一步。',
   'brief.techMissing': '技术明细（原始缺失字段）',
diff --git b/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx a/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
index 2910c244..96b5c1b4 100644
--- b/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
+++ a/packages/bizsim-pack/src/client/decision/brief-not-ready.tsx
@@ -126,7 +126,7 @@ export function briefNotReady(props: BriefPreviewRenderProps): ReactElement {
       </div>
       {question ? <p className="bsim-live-question">{question}</p> : null}
       <LiveStepStrip t={t} steps={liveSteps} className="bsim-live-steps" />
-      <p className="bsim-notready-lead">{tr(t, isLive && pendingHitl ? 'brief.notReadyWaiting' : 'brief.notReadyLead')}</p>
+      <p className="bsim-notready-lead">{tr(t, 'brief.notReadyLead')}</p>
       <ul className="bsim-notready-list">
         {humanItems.map(key => <li key={key}>{tr(t, key)}</li>)}
       </ul>
diff --git b/packages/bizsim-pack/src/client/decision/brief.tsx a/packages/bizsim-pack/src/client/decision/brief.tsx
index aed97ab4..3825207c 100644
--- b/packages/bizsim-pack/src/client/decision/brief.tsx
+++ a/packages/bizsim-pack/src/client/decision/brief.tsx
@@ -231,9 +231,7 @@ export function briefDocument(props: BriefDocumentProps): ReactElement {
   const hitlType = p.ask?.hitl?.type ?? null
   const hitlFocus = hitlType === 'H1' || hitlType === 'H2' || hitlType === 'review_route'
     || hitlType === 'candidate_selection' || hitlType === 'candidate_disposition'
-  const blocked = hitlType === 'blocked'
-  const legacy = Boolean(p.legacy)
-  const focusClass = hitlFocus || blocked ? 'bsim-section--highlight' : undefined
+  const focusClass = hitlFocus ? 'bsim-section--highlight' : undefined
   return (
     <div className="bsim-doc">
       {degraded ? <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>{tr(t, 'brief.degraded')}</div> : null}
@@ -314,27 +312,17 @@ export function briefDocument(props: BriefDocumentProps): ReactElement {
           : <Paragraph muted>{tr(t, 'brief.noGaps')}</Paragraph>}
       </Section>
       <Section title={tr(t, 'brief.ask')} className={focusClass}>
-        {blocked
+        {hitlFocus
           ? (
             <div className="bsim-hitl-cue">
-              <Tag tone="warn">{tr(t, 'hitl.blocked')}</Tag>
-              <span className="bsim-note" style={{ margin: 0 }}>{text(p.ask?.hitl?.reason, '') || tr(t, 'brief.blockedNotice')}</span>
+              <Tag tone="warn">{tr(t, `hitl.${hitlType}`, hitlType)}</Tag>
+              <span className="bsim-note" style={{ margin: 0 }}>{tr(t, 'brief.hitlFocus')}</span>
             </div>
           )
-          : hitlFocus
-            ? (
-              <div className="bsim-hitl-cue">
-                <Tag tone="warn">{tr(t, `hitl.${hitlType}`, hitlType)}</Tag>
-                <span className="bsim-note" style={{ margin: 0 }}>{tr(t, 'brief.hitlFocus')}</span>
-              </div>
-            )
-            : null}
-        {legacy ? <p className="bsim-note">{tr(t, 'brief.legacyNotice')}</p> : null}
+          : null}
         <div className="bsim-ask">
           <p className="bsim-ask-question">{text(ask.question, '')}</p>
-          {blocked || legacy
-            ? null
-            : <AskOptions t={t} ask={ask} footnote={props.readonly || ask.recorded ? null : tr(t, 'brief.answer')} />}
+          <AskOptions t={t} ask={ask} footnote={props.readonly || ask.recorded ? null : tr(t, 'brief.answer')} />
           {vm.canResumeInChat && vm.pendingHitl?.type
             ? (
               <div className="bsim-notready-actions">
diff --git b/packages/bizsim-pack/src/cockpit/cases.ts a/packages/bizsim-pack/src/cockpit/cases.ts
index 35946ebf..18a387c6 100644
--- b/packages/bizsim-pack/src/cockpit/cases.ts
+++ a/packages/bizsim-pack/src/cockpit/cases.ts
@@ -1,8 +1,6 @@
 import fs from 'node:fs'
 import path from 'node:path'
 import { briefStatus } from '../lib/brief.ts'
-import { comparisonSet } from '../lib/decisions.ts'
-import { isArtifactReadError } from '../lib/read.ts'
 import { readQuestionSafe } from '../lib/navigation.ts'
 import { readState, type RunState } from '../lib/state.ts'
 import { errorCodeOf, errorMessageOf } from '../lib/value.ts'
@@ -86,14 +84,6 @@ function readCase(pathValue: string): CaseRunRow {
   let pending = null
   if (state) {
     const ledgerErrors: string[] = []
-    // Read the ledger for every run: a closed case with a corrupt DECISIONS.md
-    // must not look healthy just because no pending ask reads it.
-    try {
-      comparisonSet(runDir)
-    } catch (failure) {
-      if (isArtifactReadError(failure)) ledgerErrors.push(`decisions/DECISIONS.md: ${errorMessageOf(failure)}`)
-      else throw failure
-    }
     try {
       pending = pendingHitl(runDir, state, ledgerErrors)
     } catch (failure) {
```
## 修复关联

`packages/bizsim-pack/src/cockpit/cases.ts`
