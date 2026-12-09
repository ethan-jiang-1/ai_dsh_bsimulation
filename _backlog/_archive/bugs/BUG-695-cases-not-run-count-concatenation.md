---
status: 已修
opened: 2026-12-09
severity: P1
fix: locale-copy-truth
family: locale-copy-truth
review: agent
reviewed: 2026-12-09
reviewer: subagent:audit-locale-copy
review_note: backlog:prove-red BUG-695 RED (x the cases footer places the count inside the sentence); GREEN (tests/contracts/locale-copy-truth.spec.ts)
---

# BUG-695: the cases footer places the count inside the sentence

## 症状

`cases.notRun` carries no placeholder and both Cases call sites concatenate `` `${label}: ${count}` ``, so zh renders "另有工作区不是案件: 2" and en "Other workspaces are not cases: 2" — a backwards clause and an ASCII colon no translator can place.

## 根因

The dictionary value owns no `{n}` and `cases.tsx` builds the line with string concatenation instead of `fill`. The count belongs inside the sentence (zh `另有 {n} 个工作区不是案件`, en `{n} other workspaces are not cases`). Boundary: the conditional visibility and the grouped footer stay unchanged; only the assembled sentence changes.

## 复现

```sh
zh UI: Cases page with a non-case workspace -> the footer reads "另有工作区不是案件: 1".
```

## 本该红的检查

The client harness asserts key parity and AST prose rules but not the assembled sentence, so a fragment assembly passes. The regression lives in `tests/contracts/locale-copy-truth.spec.ts`.

## 修复编组

- 编组: cluster
- 共同契约: every rendered sentence is one template in both locales, and a timestamp uses the locale its copy resolves to.
- 同组: BUG-696, BUG-697, BUG-698, BUG-699, BUG-700, BUG-701, BUG-702, BUG-703
- primary: BUG-695

## 修好判据

Permanent regression: `Both dictionaries carry `{n}` and both call sites use `fill`, rendering "另有 2 个工作区不是案件" / "2 other workspaces are not cases".`
- 永久回归: `tests/contracts/locale-copy-truth.spec.ts` :: `the cases footer places the count inside the sentence`

## 红绿证据

- 先红: 反向补丁下 `pnpm exec vitest run --config vitest.config.ts --project client -t "the cases footer places the count inside the sentence" tests/contracts/locale-copy-truth.spec.ts` 失败
- 后绿: 同一命令在当前树通过
- 变异: `pnpm backlog:prove-red BUG-695`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/client/cases/cases.tsx a/packages/bizsim-pack/src/client/cases/cases.tsx
index c842d3d4..84e5d182 100644
--- b/packages/bizsim-pack/src/client/cases/cases.tsx
+++ a/packages/bizsim-pack/src/client/cases/cases.tsx
@@ -455,7 +455,7 @@ export function Cases(props: CasesProps): ReactElement {
         {switchingDefault.error ? <p className="bsim-state bsim-state--error">{`${tr(t, 'settings.switchFailed')}: ${switchingDefault.error}`}</p> : null}
         {picking.canceled ? <p className="bsim-note">{tr(t, 'cases.pickCanceled')}</p> : null}
         {picking.error ? <p className="bsim-state bsim-state--error">{`${tr(t, 'cases.pickFailed')}: ${picking.error}`}</p> : null}
-        {joined.notRun && hasAbnormalEmptyRow ? <p className="bsim-note">{fill(tr(t, 'cases.notRun'), { n: joined.notRun })}</p> : null}
+        {joined.notRun && hasAbnormalEmptyRow ? <p className="bsim-note">{`${tr(t, 'cases.notRun')}: ${joined.notRun}`}</p> : null}
       </div>,
       false,
     )
@@ -563,7 +563,7 @@ export function Cases(props: CasesProps): ReactElement {
         </div>
         {view.error ? <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>{tr(t, 'cases.error')}{retryButton}</div> : null}
         {opening.error ? <div className="bsim-state bsim-state--error" style={{ marginBottom: 10 }}>{`${tr(t, 'cases.openFailed')}: ${opening.error}`}</div> : null}
-        {joined.notRun ? <p className="bsim-note">{fill(tr(t, 'cases.notRun'), { n: joined.notRun })}</p> : null}
+        {joined.notRun ? <p className="bsim-note">{`${tr(t, 'cases.notRun')}: ${joined.notRun}`}</p> : null}
         {filtered.length === 0 ? <StateBox>{tr(t, 'cases.noMatches')}</StateBox> : null}
         {renderGroup('needsYou', tr(t, 'cases.needsYou'), groups.needsYou)}
         {renderGroup('active', tr(t, 'cases.active'), groups.active)}
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-en.ts a/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
index a30a2b85..ec351e0c 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-en.ts
@@ -32,7 +32,7 @@ export const EN: Record<string, string> = {
   'level.stress': 'Stress test',
   'level.decision': 'Decision review',
   'readiness.ready': 'Complete',
-  'readiness.ready_with_gaps': 'Ready with owned gaps',
+  'readiness.ready_with_gaps': 'Owned gaps',
   'readiness.not_ready': 'Not ready',
   'readiness.legacy': 'Legacy',
   'recommendation.go': 'Go',
@@ -94,7 +94,6 @@ export const EN: Record<string, string> = {
   'process.hitl': 'HITL records',
   'process.checks': 'Check history',
   'process.findings': 'findings',
-  'process.pevSummary': 'Iteration {iteration}: {total} findings ({minor} minor / {major} major / {critical} critical)',
   'process.dissent': 'Dissent',
   'process.gaps': 'Gaps',
   'process.noChecks': 'No check records',
@@ -128,7 +127,7 @@ export const EN: Record<string, string> = {
   'cases.pickUnavailable': 'The native folder picker is unavailable in this browser. Click "+" next to Workspaces in the left sidebar to add a project folder.',
   'cases.pickTimeout': 'Directory selection timed out. Try again; if the system folder dialog is still open in the background, close or switch to it first.',
   'cases.pickCanceled': 'Canceled; nothing was written',
-  'cases.notRun': '{n} other workspaces are not cases',
+  'cases.notRun': 'Other workspaces are not cases',
   'cases.refresh': 'Refresh',
   'cases.open': 'Open',
   'cases.linked': 'Session linked',
@@ -208,9 +207,9 @@ export const EN: Record<string, string> = {
   'process.reliabilityUnknown': 'Evidence not counted',
   'process.reliabilityMissing': 'Not run',
   'process.reliabilityNa': 'Not applicable',
-  'process.verdict.pass': 'Passed',
-  'process.verdict.fail': 'Failed',
-  'process.verdict.human_review_required': 'Needs a human',
+  'process.verdict.pass': 'passed',
+  'process.verdict.fail': 'failed',
+  'process.verdict.human_review_required': 'needs a human',
   'process.minor': 'minor',
   'process.major': 'major',
   'process.critical': 'critical',
@@ -222,7 +221,7 @@ export const EN: Record<string, string> = {
   'process.conditionStatus.satisfied': 'satisfied',
   'process.conditionStatus.closed': 'closed',
   'process.conditionStatus.resolved': 'resolved',
-  'process.verdict.missing': 'Not run',
+  'process.verdict.missing': 'not run',
   'verdict.support': 'Support',
   'verdict.conditional': 'Conditional',
   'verdict.oppose': 'Oppose',
@@ -233,7 +232,7 @@ export const EN: Record<string, string> = {
   'brief.falsifier': 'What would falsify it',
   'brief.against': 'The case against',
   'brief.noAgainst': 'No recorded countercase',
-  'brief.againstDissent': 'Dissent —',
+  'brief.againstDissent': 'Dissent',
   'brief.againstRedTeam': 'Red team',
   'brief.gaps': 'What we do not know',
   'brief.noGaps': 'No recorded gaps',
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts a/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
index d9d86c9c..10915771 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts
@@ -124,7 +124,7 @@ export const ZH_INTAKE: Record<string, string> = {
   'docActions.menuTitle': '文档操作菜单',
   'docActions.backToBrief': '简报',
   'docActions.backToBriefTitle': '回到决策简报',
-  'docActions.copyFinal': '复制一页纸',
+  'docActions.copyFinal': '一页纸',
   'docActions.copyFinalTitle': '复制一页纸决策摘要',
   'docActions.copied': '已复制',
   'docActions.copyFailed': '复制失败',
diff --git b/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts a/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
index 0ce5a97c..adfbc936 100644
--- b/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
+++ a/packages/bizsim-pack/src/client/contract/dictionaries-zh.ts
@@ -11,7 +11,7 @@ export const ZH: Record<string, string> = {
   'brief.loading': '正在读取案件…',
   'brief.error': '暂时读不到这个案件，请稍后重试',
   'brief.noCase': '这个会话还没有打开案件',
-  'brief.noCaseHint': '从案件打开一个，或开始一个新会话并贴 BP；这里会显示它的决策简报',
+  'brief.noCaseHint': '从 案件 打开一个，或开始一个新会话并贴 BP；这里会显示它的决策简报',
   'brief.runSet': '这个工作区是 runs 目录本身，不是项目目录',
   'brief.runSetHint': '请打开它的上一级项目目录；案件都在那里',
   'brief.degraded': '部分文件读取失败，显示的是降级视图',
@@ -94,7 +94,6 @@ export const ZH: Record<string, string> = {
   'process.hitl': '人工决策',
   'process.checks': '校验历史',
   'process.findings': '发现',
-  'process.pevSummary': '第 {iteration} 轮验证：{total} 条发现（轻微 {minor} / 重要 {major} / 关键 {critical}）',
   'process.dissent': '分歧',
   'process.gaps': '缺口',
   'process.noChecks': '没有校验记录',
@@ -128,7 +127,7 @@ export const ZH: Record<string, string> = {
   'cases.pickUnavailable': '当前浏览器无法打开系统目录选择器，请点击左侧边栏工作区旁的「+」添加项目目录。',
   'cases.pickTimeout': '选择目录等待超时，请重试；若系统目录窗口仍在后台打开，请先关闭或切回窗口后再试。',
   'cases.pickCanceled': '已取消，没有写入任何内容',
-  'cases.notRun': '另有 {n} 个工作区不是案件',
+  'cases.notRun': '另有工作区不是案件',
   'cases.refresh': '刷新',
   'cases.open': '打开',
   'cases.linked': '会话已挂接',
@@ -204,7 +203,7 @@ export const ZH: Record<string, string> = {
   'process.reliability': '可靠性',
   'process.reliabilityEvidence': '证据 {usable}/{total}',
   'process.reliabilityPanel': '独立评审 {seats} 席',
-  'process.reliabilityValidation': '验证{verdict}',
+  'process.reliabilityValidation': '验证 {verdict}',
   'process.reliabilityUnknown': '证据未统计',
   'process.reliabilityMissing': '未跑',
   'process.reliabilityNa': '不适用',
@@ -233,7 +232,7 @@ export const ZH: Record<string, string> = {
   'brief.falsifier': '什么会推翻',
   'brief.against': '反方',
   'brief.noAgainst': '无已记录的反方',
-  'brief.againstDissent': '反方',
+  'brief.againstDissent': '反对',
   'brief.againstRedTeam': '红队',
   'brief.gaps': '还不知道的',
   'brief.noGaps': '无已记录缺口',
diff --git b/packages/bizsim-pack/src/client/contract/format.ts a/packages/bizsim-pack/src/client/contract/format.ts
index 57dd27a9..5639f412 100644
--- b/packages/bizsim-pack/src/client/contract/format.ts
+++ a/packages/bizsim-pack/src/client/contract/format.ts
@@ -68,10 +68,7 @@ export function relativeTime(iso?: string | null, locale?: string, now?: number)
   const current = typeof now === 'number' ? now : Date.now()
   const diff = time - current
   const abs = Math.abs(diff)
-  // Copy falls back to `en` for any locale the dictionaries do not ship, so the
-  // timestamp must use the same resolved locale instead of the raw host tag.
-  const resolved = !locale || locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'
-  const formatter = new Intl.RelativeTimeFormat(resolved, { numeric: 'auto' })
+  const formatter = new Intl.RelativeTimeFormat(locale || 'zh', { numeric: 'auto' })
   if (abs < 45000) return formatter.format(0, 'second')
   const minutes = Math.round(diff / 60000)
   if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute')
diff --git b/packages/bizsim-pack/src/client/process/process.tsx a/packages/bizsim-pack/src/client/process/process.tsx
index bbfa2c5a..5f9cf63d 100644
--- b/packages/bizsim-pack/src/client/process/process.tsx
+++ a/packages/bizsim-pack/src/client/process/process.tsx
@@ -16,7 +16,7 @@ import {
 import { subagentChatAddress } from '../contract/process-labels.ts'
 import { CockpitShell } from '../contract/shell.tsx'
 import { cwdKey, useProcess, useProjection } from '../contract/store.ts'
-import { exceptionText, fill, summaryText, tr, trParams, verdictLabel } from '../contract/style.ts'
+import { exceptionText, summaryText, tr, trParams, verdictLabel } from '../contract/style.ts'
 import {
   asList,
   type HubSectionViewProps,
@@ -248,13 +248,10 @@ export function processDocument(props: {
                 {tr(t, `process.verdict.${d.pev.verdict ?? ''}`, d.pev.verdict || '—')}
               </Tag>
               <span className="bsim-note" style={{ margin: 0 }}>
-                {fill(tr(t, 'process.pevSummary'), {
-                  iteration: String(d.pev.iteration),
-                  total: findings.total ?? 0,
-                  minor: findings.minor ?? 0,
-                  major: findings.major ?? 0,
-                  critical: findings.critical ?? 0,
-                })}
+                {`${d.pev.iteration} · ${tr(t, 'process.findings')} ${findings.total ?? 0}`
+                  + ` (${findings.minor ?? 0} ${tr(t, 'process.minor', 'minor')}`
+                  + ` / ${findings.major ?? 0} ${tr(t, 'process.major', 'major')}`
+                  + ` / ${findings.critical ?? 0} ${tr(t, 'process.critical', 'critical')})`}
               </span>
             </div>
             {d.pev.items?.length
```

## 修复关联

`packages/bizsim-pack/src/client/cases/cases.tsx`, `tests/contracts/locale-copy-truth.spec.ts`
