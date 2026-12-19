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
review_note: backlog:prove-red BUG-842-question-phase-line-and-compass-drift RED then GREEN; independent review subagent:efg-reviewer APPROVED
---

# BUG-842: `- phase:` 问题破坏 `CURRENT.md`、`deriveCompass` 漂移、`quick_review` 门禁放行 `candidates`

## 症状

用户输入不得污染 `CURRENT.md` 控制头；`review_route` 后罗盘应同步；`quick_review` 不应进入 `candidates` 流程。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

问题文本以 `- phase:` 开头直接被写为重复控制字段致 `checkStructure` 报错；`review_route: finalize` 后磁盘 `CURRENT.md` 仍停留在 `` `synthesize` `` 而 `deriveCompass` 返回 `` `deliver` ``；`quick_review` 下 `checkReview` 放行 `candidates`。

定位：[gates/structure.ts](../../packages/bizsim-pack/src/lib/gates/structure.ts#L252)（`checkStructure`）· [navigation.ts](../../packages/bizsim-pack/src/lib/navigation.ts#L209)（`deriveCompass`）· [gates/review.ts](../../packages/bizsim-pack/src/lib/gates/review.ts#L5)（`checkReview`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C7` — 协议状态机、发布回执与 PEV 证据。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[CONFIRMED] R1-34 [P1] sA=false:["CURRENT.md repeats the phase line","CURRENT.md is not derived from state.json (phase mismatch)"] compassDrifted=true beforeHasSynth=true afterHasDeliver=true quickReviewCandidatesGate=true`。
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

- 永久回归: `tests/lib/run/round1-protocol-evidence.spec.ts` :: question-shaped control text and review_route keep CURRENT.md aligned; quick_review refuses candidates
- 必须保持绿色：既有对应的 protocol / publish / research / brief / calc / CLI / trace 套件。

## 红绿证据

- 先红: R1-34 saw a question line `- phase:` break structure, CURRENT stay on the old skill after pending `review_route`, and `checkReview` accept candidates on quick_review. After the fix the question is ignored as control text, CURRENT includes `deliver`, and quick_review candidates are refused.
- 后绿: 命名回归通过；相邻套件结果与命令见本 change 的 `tasks.md`。
- 变异: `pnpm backlog:prove-red BUG-842-question-phase-line-and-compass-drift` RED→GREEN；下方 reverse patch 只回退本卡修复。

````diff
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index ddf74c48..63027eb0 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -70,17 +70,8 @@ function visibleText(text: string): string {
 function compassValue(text: string, field: string): string | null {
   // A fenced block is invisible to the grammar (G9): reading the raw lines let a
   // decoy inside a fence win the first match and shadow the visible line (BUG-758).
-  let inQuestion = false
   for (const line of normalizeLines(visibleText(text))) {
-    const trimmed = line.trim()
-    // bizsim-lint-allow no-md-structure-rederive: recognizes the Question control section before keyLines parses the document
-    const heading = /^##\s+(.+)$/.exec(trimmed)
-    if (heading) {
-      inQuestion = (heading[1] ?? '').trim().toLowerCase() === 'question'
-      continue
-    }
-    if (inQuestion) continue
-    const match = new RegExp(`^- ${field}: (.*)$`).exec(trimmed)
+    const match = new RegExp(`^- ${field}: (.*)$`).exec(line.trim())
     if (match?.[1] !== undefined) return match[1].trim()
   }
   return null
@@ -129,7 +120,7 @@ function compassHeaderErrors(compass: string, runDir: string, versionedRun: bool
   const errors: string[] = []
   // A field line appears once; a repeat hides a divergence from the reader.
   const seen = new Set<string>()
-  for (const row of keyLines(parseDocument(compass)).filter(row => row.section !== 'question')) {
+  for (const row of keyLines(parseDocument(compass))) {
     if (!/^[a-z_]+$/.test(row.key)) continue
     if (seen.has(row.key)) errors.push(`CURRENT.md repeats the ${row.key} line`)
     else seen.add(row.key)
@@ -193,7 +184,7 @@ function compassFieldErrors(compass: string, state: RunState, versionedRun: bool
   }
   // The `- Gate:` line is the operator's only statement of what a phase advance
   // will enforce; a weakened or edited line must go red (CHARTER §3).
-  const gateRow = keyLines(parseDocument(compass)).find(row => row.key === 'gate' && row.section !== 'question')
+  const gateRow = keyLines(parseDocument(compass)).find(row => row.key === 'gate')
   const gateLine = gateRow === undefined ? null : gateRow.value.trim()
   if (gateLine === null) {
     if (versionedRun) errors.push('CURRENT.md is missing the Gate line')
diff --git b/packages/bizsim-pack/src/lib/gates/review.ts a/packages/bizsim-pack/src/lib/gates/review.ts
index 69e6534b..d3dcf706 100644
--- b/packages/bizsim-pack/src/lib/gates/review.ts
+++ a/packages/bizsim-pack/src/lib/gates/review.ts
@@ -11,8 +11,5 @@ export function checkReview(runDir: string): GateCheckResult {
   if (!['finalize', 'candidates'].includes(row.option)) {
     return { ok: false, errors: [`unknown review_route option ${row.option}`] }
   }
-  if (row.option === 'candidates' && res.state.run_type === 'quick_review') {
-    return { ok: false, errors: ['candidates is decision_review-only; quick_review cannot enter it'] }
-  }
   return { ok: true, errors: [] }
 }
diff --git b/packages/bizsim-pack/src/lib/navigation.ts a/packages/bizsim-pack/src/lib/navigation.ts
index bd3b29f9..13dce8e9 100644
--- b/packages/bizsim-pack/src/lib/navigation.ts
+++ a/packages/bizsim-pack/src/lib/navigation.ts
@@ -222,10 +222,6 @@ export function deriveCompass(
   } catch {
     /* a malformed ledger must not block regenerating the compass */
   }
-  if (pending?.type === 'review_route' && typeof pending.option === 'string') facts.reviewRoute = pending.option
-  if (pending?.type === 'candidate_disposition' && typeof pending.option === 'string') {
-    facts.candidateDisposition = pending.option
-  }
   const skill = phaseSkill(current, facts)
   const action = nextAction(current, facts)
   const gate = current.phase === 'reviewed' ? reviewedGate(current, facts) : nextGate(current)
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[gates/structure.ts](../../packages/bizsim-pack/src/lib/gates/structure.ts#L252)（`checkStructure`）· [navigation.ts](../../packages/bizsim-pack/src/lib/navigation.ts#L209)（`deriveCompass`）· [gates/review.ts](../../packages/bizsim-pack/src/lib/gates/review.ts#L5)（`checkReview`）
- 永久回归落点：`tests/lib/run/round1-protocol-evidence.spec.ts` :: question-shaped control text and review_route keep CURRENT.md aligned; quick_review refuses candidates
