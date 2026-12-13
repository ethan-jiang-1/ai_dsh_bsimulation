---
status: 已修
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-758-structure-compass-fenced-shadow RED then GREEN (own case, own reverse patch)
---

# BUG-758: structure reads CURRENT.md with fence-blind regexes, so a fenced decoy hides a forged visible compass

## 症状

在 `CURRENT.md` 顶部插入一个围栏代码块，内含真实的 `- phase: closed` 行，再把可见的 phase 行改成 `- phase: reviewed`：

~~~text
F4-compass-fenced-shadow -> PASS structure (exit 0)
去掉围栏块的对照           -> FAIL structure - CURRENT.md is not derived from state.json (phase mismatch)
~~~

同一手法对 Question 生效：围栏内的 `## Question` 写真实问题，可见的 `## Question` 写 `FORGED QUESTION?` → PASS。契约：G9/grammar 规定围栏内容对结构不可见；`CURRENT.md` 必须由 `state.json` 派生并由 structure 校验。

## 根因

`packages/bizsim-pack/src/lib/gates/structure.ts` 的 `compassValue` 直接在 `normalizeLines(text)` 上做原始正则，没有走 `parseDocument`；Question 读取同样如此。只有 `- Gate:` 行和重复检测用了 grammar-aware 的 `keyLines`。于是第一个匹配（围栏内）胜出，可见的伪造行被遮蔽。边界：围栏内容之外的真实 phase/question 仍必须被严格比较；G9 的其他消费者不变。

## 复现

~~~sh
bash runtime/explore/gate-explorer/repro-gates.sh
# F4-compass-fenced-shadow exit=0 PASS structure
# 对照（移除围栏 decoy）-> FAIL structure
~~~

## 本该红的检查

gate-space：structure 的「围栏可见性」面；现有 grammar 语料有 G9 的正例，但没有 CURRENT.md 的 fenced-decoy 负例。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-770-intake-rail-confirmed, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-752（shell 的 glob 名称）、BUG-764（migrate 的标签改写）——那是围栏的写判定，不是 markdown 语法
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `a fenced CURRENT.md phase decoy cannot hide a forged visible compass`
- 边界: 正常 CURRENT.md 的 PASS、真实 phase mismatch 的 FAIL 不变。

## 红绿证据

- 先红: 围栏内放真 `- phase:` 行、可见行改成 `bogus_phase`，`--gate structure` 仍 PASS；`pnpm backlog:prove-red BUG-758-structure-compass-fenced-shadow` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/lib/gates/gate-strength.spec.ts :: a fenced CURRENT.md phase decoy cannot hide a forged visible compass`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-758-structure-compass-fenced-shadow` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/lib/gates/structure.ts a/packages/bizsim-pack/src/lib/gates/structure.ts
index 9787263b..1b53a16d 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.ts
+++ a/packages/bizsim-pack/src/lib/gates/structure.ts
@@ -3,3 +3,3 @@ import { caseFiles, finalFile, readJsonObject, type CaseFilesHandle } from '../r
 import { basisDigest } from '../digest.ts'
-import { keyLines, normalizeLines, parseDocument, unfencedText } from '../document.ts'
+import { keyLines, normalizeLines, parseDocument } from '../document.ts'
 import { comparisonSet } from '../decisions.ts'
@@ -59,16 +59,4 @@ const LONG_RUNS = ['stress_test', 'decision_review']
 /** The value of one `- <field>: <value>` compass line, or null. */
-/** The fence-aware view of a document, or the raw text when it cannot be parsed. */
-function visibleText(text: string): string {
-  try {
-    return unfencedText(parseDocument(text))
-  } catch {
-    // A malformed compass is reported by the grammar layer; keep the values here.
-    return text
-  }
-}
-
 function compassValue(text: string, field: string): string | null {
-  // A fenced block is invisible to the grammar (G9): reading the raw lines let a
-  // decoy inside a fence win the first match and shadow the visible line (BUG-758).
-  for (const line of normalizeLines(visibleText(text))) {
+  for (const line of normalizeLines(text)) {
     const match = new RegExp(`^- ${field}: (.*)$`).exec(line.trim())
@@ -117,3 +105,3 @@ function compassHeaderErrors(compass: string, runDir: string, versionedRun: bool
   }
-  const normalizedCompass = normalizeLines(visibleText(compass)).join('\n')
+  const normalizedCompass = normalizeLines(compass).join('\n')
   if (versionedRun && runDir) {
```

## 修复关联

`packages/bizsim-pack/src/lib/gates/structure.ts`（`compassValue` 与 Question 读取）、`packages/bizsim-pack/src/lib/document.ts`、`tests/lib/gates/grammar-corpus.spec.ts`。
