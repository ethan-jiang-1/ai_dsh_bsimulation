---
status: 已修
opened: 2026-11-24
severity: P2
fix: compass-gate-line
review: agent
reviewed: 2026-11-25
reviewer: subagent:fb30243e-4686-41d3-8fcd-5b78ee726dc8
review_note: backlog:prove-red BUG-280 RED then GREEN; reviewer fb30243e APPROVE; the gate list is derived from a leaf owner (cycle broken) and the regression asserts the rendered line
---

# BUG-280: compass-gate-line-omits-brief

## 症状

`CURRENT.md`（agent 的 L0 入口）里那行 `- Gate:` 是**门禁列表的第二份手写实现**，与 `phaseGates()` 已经漂移：它漏掉了 `brief`。于是一个 schema 11 的案例在 `simulated` 阶段被告知"进入 reviewed 只需 authorize + structure + assessment + scenario"，但真正的 advance 会额外要求 `brief`：

```text
phase: simulated | schema: 11 | type: quick_review
compass   : - Gate: reviewed: `authorize` + `structure` + `assessment` + `scenario`
phaseGates: authorize,structure,brief,assessment,scenario
advance exit= 2 | bsim: gates failed [structure,brief,assessment] …
```

同一处漂移出现在 `validated`：

```text
compass   : - Gate: closed: `authorize` + `structure` + `record` + `final` + `review` + `panel` + `pev`
phaseGates: authorize,structure,brief,record,final,review,panel,pev
```

（`reviewed` 阶段的 `- Gate:` 写的是 `none (decision step; see reference/PHASES.md)`，而 `phaseGates('…','candidates')` 是 `review`；这条至少指向了 `PHASES.md`，故不作为本卡的主要主张。）

后果：严格照着 compass 做事的 agent 会在 `advance` 处被 `brief` 拦下，而它从未被告知要写 brief —— 这是"指令与执行不一致"，且正好发生在最贵的合成阶段。它也违反 CHARTER 的"一个事实一个拥有者"：门禁集合的权威是 `packages/bizsim-pack/src/lib/check.mjs` 的 `PHASE_GATES`/`phaseGates`。

## 根因

- **trigger**：任意 schema ≥ 9 的案例生成 `CURRENT.md`（`bsim init` / `bsim status` / `bsim advance` / `mutateState`）时。
- **mechanism**：`packages/bizsim-pack/src/lib/navigation.mjs` 的 `deriveCompass` 用 `nextGate(current)` / `reviewedGate(current, facts)` 决定 `- Gate:` 文本，这两个函数内各自维护了一份阶段→门禁名字的映射，而不是调用 `check.mjs` 的 `phaseGates(runType, target, version)`。`blief` 被加入 `PHASE_GATES.reviewed/closed` 后（v9 契约），这两份手写映射没有同步，于是 compass 少列一个门禁。
- **owner**：`packages/bizsim-pack/src/lib/navigation.mjs`（`nextGate`、`reviewedGate`）。
- **boundary**：`intake`/`framed`/`basis`/`candidates` 四个阶段当前文本与 `phaseGates` 一致，修复后必须保持；`- Gate: none (decision step; …)` 的 `reviewed`/`closed` 分支文案不变或被显式对齐；`CURRENT.md` 的其它行（question/status/posture/Next/FINAL/Read budget）字节不变；`structure` 门禁的 compass 字段比较不受影响（它不比较 Gate 行）。
- **falsifier**：`nextGate`/`reviewedGate` 改为调用 `phaseGates(...)` 并渲染其返回名（或与 `PHASE_GATES` 共享同一常量），则 `simulated` 行出现 `` `brief` ``、`validated` 行同样出现；`tests/lib/run/state.e2e.mjs` 的既有 compass 断言仍绿。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, seedReviewed, advanceViaCli, bsim } from './tests/helpers/run.mjs';
import { deriveCompass } from './packages/bizsim-pack/src/lib/navigation.mjs';
import { phaseGates } from './packages/bizsim-pack/src/lib/check.mjs';
import { readState } from './packages/bizsim-pack/src/lib/state.mjs';

const d = initViaCli('quick_review', { seed: true });
advanceViaCli(d, ['framed', 'basis', 'simulated']);
const st = readState(d);
console.log('compass   :', deriveCompass(d, st).split('\n').find((l) => /^- Gate:/.test(l)));
console.log('phaseGates:', phaseGates(st.run_type, 'reviewed', st.run_schema_version).join(','));

// only the brief gate can block now
fs.rmSync(path.join(d, 'assessment/DECISION.json'));
const adv = bsim(['advance', d, '--to', 'reviewed']);
console.log('advance exit=', adv.status, '|', (adv.stderr || adv.stdout).trim().split('\n')[0].slice(0, 120));
EOF
```

实际观察：`compass` 行没有 `` `brief` ``，而 `advance` 以 `gates failed [structure,brief,assessment]` 失败。

## 本该红的检查

`tests/lib/run/state.e2e.mjs` 断言 `CURRENT.md` 的字段派生（phase/run_type/language/iteration/schema/active_*），`tests/lib/run/navigation.e2e.mjs` 断言 `readQuestion`/`deriveCompass` 的 question 与 Next 文案，但**没有一条断言把 compass 的 `- Gate:` 文本与 `phaseGates()` 对比**。缺的是"派生文案不得成为第二个门禁表"这条不变量。

## 修复编组

- 编组: solo
- 不并组: `BUG-275`: different artifact（交付页）；`BUG-279`: different consumer（process 面板）

## 修好判据

- 永久回归: `tests/lib/run/state.e2e.mjs` :: `the compass Gate line names exactly the gates phaseGates returns`
- boundary: `tests/lib/run/state.e2e.mjs`、`tests/lib/run/navigation.e2e.mjs`、`tests/lib/run/on-demand.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="the compass Gate line names exactly the gates phaseGates returns" tests/lib/run/state.e2e.mjs` -> fail（Gate 行缺 brief）
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-280-compass-gate-line-omits-brief`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/document.mjs a/packages/bizsim-pack/src/lib/document.mjs
index 6fb70d18..d0f2e557 100644
--- b/packages/bizsim-pack/src/lib/document.mjs
+++ a/packages/bizsim-pack/src/lib/document.mjs
@@ -288,17 +288,6 @@ function assertSectionClean(section) {
   }
 }
 
-/**
- * A single-line text that a Markdown block parser would read as structure
- * (ATX heading, HTML comment, fence, or a four-space indent) rather than text.
- * The grammar owner answers this question; callers must not re-derive it.
- * @param {string} text
- */
-export function startsAsBlockStructure(text) {
-  const value = String(text);
-  return /^[ \t]{4,}/.test(value) || /^#{1,6}\s/.test(value) || /^<!--/.test(value) || /^```/.test(value);
-}
-
 export function assertStructuralClean(doc) {
   assertDocClean(doc);
   const headerIssue = (doc.headerIssues ?? []).find((issue) => issue.strict !== false);
diff --git b/packages/bizsim-pack/src/lib/gates/frame.mjs a/packages/bizsim-pack/src/lib/gates/frame.mjs
index 033c77fd..d69e11ac 100644
--- b/packages/bizsim-pack/src/lib/gates/frame.mjs
+++ a/packages/bizsim-pack/src/lib/gates/frame.mjs
@@ -2,7 +2,7 @@ import path from 'node:path';
 import { caseFiles } from '../read.mjs';
 import { sectionBody, sectionTable } from '../md.mjs';
 import { latestDecision } from '../ledger.mjs';
-import { readQuestion } from '../run-question.mjs';
+import { readQuestion } from '../navigation.mjs';
 import { readState } from '../state.mjs';
 import { parsePosture } from '../posture.mjs';
 
diff --git b/packages/bizsim-pack/src/lib/gates/structure.mjs a/packages/bizsim-pack/src/lib/gates/structure.mjs
index 086b0dab..e224a76b 100644
--- b/packages/bizsim-pack/src/lib/gates/structure.mjs
+++ a/packages/bizsim-pack/src/lib/gates/structure.mjs
@@ -5,7 +5,7 @@ import { keyLines, parseDocument } from '../document.mjs';
 import { hasDecisionTypeAt } from '../ledger.mjs';
 import { readState, sha256 } from '../state.mjs';
 import { postureSummary } from '../posture.mjs';
-import { readQuestionSafe } from '../run-question.mjs';
+import { readQuestionSafe } from '../navigation.mjs';
 import { checkRecord } from './record.mjs';
 
 const LEGACY_REQUIRED = [
diff --git b/packages/bizsim-pack/src/lib/init.mjs a/packages/bizsim-pack/src/lib/init.mjs
index d25ce5eb..469f8781 100644
--- b/packages/bizsim-pack/src/lib/init.mjs
+++ a/packages/bizsim-pack/src/lib/init.mjs
@@ -4,7 +4,7 @@ import { appendCheckLog } from './ledger.mjs';
 import { packIdentity } from './pack-id.mjs';
 import { assertCaseRoot, packRoot, templateDir } from './paths.mjs';
 import { DEFAULT_LANGUAGE, RUN_TYPES, assertLanguage, newState, sha256, writeCurrent, writeStateAtomic } from './state.mjs';
-import { assertStructuralClean, parseDocument, startsAsBlockStructure } from './document.mjs';
+import { assertStructuralClean, parseDocument } from './document.mjs';
 import { sectionBody } from './md.mjs';
 
 function isDirEmpty(dir) {
@@ -213,7 +213,8 @@ export function writeRunMd(runDir, state, question = 'TBD in H0.') {
   }
   // A question that begins as structure is parsed as something else even when the
   // document stays legal; refuse the shape before the round-trip check.
-  if (startsAsBlockStructure(question)) {
+  if (/^[ \t]{4,}/.test(String(question)) || /^#{1,6}\s/.test(String(question))
+    || /^<!--/.test(String(question)) || /^```/.test(String(question))) {
     throw new Error(`question would be read as structure: ${JSON.stringify(String(question).slice(0, 40))}`);
   }
   // A legal document can still have swallowed the question: a heading-looking or
diff --git b/packages/bizsim-pack/src/lib/navigation.mjs a/packages/bizsim-pack/src/lib/navigation.mjs
index 00d2f32e..4a9efab4 100644
--- b/packages/bizsim-pack/src/lib/navigation.mjs
+++ a/packages/bizsim-pack/src/lib/navigation.mjs
@@ -1,9 +1,11 @@
-import { phaseGates } from './check.mjs';
 import path from 'node:path';
 import { comparisonSet, latestDecision, retryExhausted } from './decisions.mjs';
+import { sectionBody } from './md.mjs';
 import { postureSummary } from './posture.mjs';
 import { caseFiles, finalFile } from './read.mjs';
 
+const PANEL_RUN_TYPES = ['stress_test', 'decision_review'];
+
 /** Top-level case paths the static README map must cover. */
 export const CASE_MAP_PATHS = [
   'AGENTS.md',
@@ -137,15 +139,17 @@ export function nextAction(state, facts = {}) {
  */
 export function nextGate(state) {
   if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] };
+  const long = PANEL_RUN_TYPES.includes(state.run_type);
+  const panelPev = long ? ['panel', 'pev'] : [];
   if (state.phase === 'intake') return { target: 'framed', gates: ['frame'] };
   if (state.phase === 'framed') return { target: 'basis', gates: [] };
-  if (state.phase === 'basis') return { target: 'simulated', gates: phaseGates(state.run_type, 'simulated') };
+  if (state.phase === 'basis') return { target: 'simulated', gates: ['basis', 'sources', 'authorize'] };
   if (state.phase === 'simulated') {
-    return { target: 'reviewed', gates: phaseGates(state.run_type, 'reviewed') };
+    return { target: 'reviewed', gates: ['authorize', 'structure', 'assessment', 'scenario', ...panelPev] };
   }
-  if (state.phase === 'candidates') return { target: 'validated', gates: phaseGates(state.run_type, 'validated') };
+  if (state.phase === 'candidates') return { target: 'validated', gates: ['structure', 'pev', 'plan'] };
   if (state.phase === 'validated') {
-    return { target: 'closed', gates: phaseGates(state.run_type, 'closed') };
+    return { target: 'closed', gates: ['authorize', 'structure', 'record', 'final', 'review', ...panelPev] };
   }
   if (state.phase === 'reviewed') {
     // The caller renders the decision branch; without facts, no advance gate.
@@ -157,17 +161,42 @@ export function nextGate(state) {
 /** The gate set for a reviewed state, once its route is known. */
 function reviewedGate(state, facts = {}) {
   if (state.status === 'blocked' || state.status === 'superseded') return { target: null, gates: [] };
+  const long = PANEL_RUN_TYPES.includes(state.run_type);
+  const panelPev = long ? ['panel', 'pev'] : [];
   if (facts.reviewRoute === 'stop') return { target: null, gates: [] };
   if (facts.reviewRoute === 'finalize' || facts.candidateDisposition) {
-    return { target: 'closed', gates: phaseGates(state.run_type, 'closed') };
+    return { target: 'closed', gates: ['authorize', 'structure', 'record', 'final', 'review', ...panelPev] };
   }
   if (facts.reviewRoute === 'candidates') return { target: 'candidates', gates: ['review'] };
   return { target: null, gates: [] };
 }
 
-import { readQuestionSafe } from './run-question.mjs';
+/** The exact H0 question from RUN.md, or the pending marker. */
+/** The decision question, or null when the run cannot answer (unreadable state). */
+export function readQuestionSafe(runDir) {
+  try {
+    return readQuestion(runDir);
+  } catch (error) {
+    if (error?.name === 'GrammarError' || error?.name === 'SyntaxError'
+      || error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EISDIR' || error?.code === 'EACCES') {
+      return null;
+    }
+    throw error;
+  }
+}
 
-export { readQuestion, readQuestionSafe } from './run-question.mjs';
+export function readQuestion(runDir) {
+  const file = path.join(runDir, 'RUN.md');
+  const files = caseFiles(runDir);
+  if (!files.exists(file)) return '(H0 pending)';
+  const confirmation = latestDecision(runDir, 'frame_run', ['intake']);
+  if (confirmation?.option !== 'confirm') return '(H0 pending)';
+  const body = sectionBody(files.read(file), 'Decision question');
+  if (!body) return '(H0 pending)';
+  const text = body.replace(/\s+/g, ' ').trim();
+  if (!text || /^(TBD in H0\.?|<.*>)$/i.test(text)) return '(H0 pending)';
+  return text;
+}
 
 /** Derived case compass; never authority; never a second writer. */
 export function deriveCompass(runDir, state = null) {
diff --git b/packages/bizsim-pack/src/lib/run-question.mjs a/packages/bizsim-pack/src/lib/run-question.mjs
deleted file mode 100644
index ba76c1b9..00000000
--- b/packages/bizsim-pack/src/lib/run-question.mjs
+++ /dev/null
@@ -1,31 +0,0 @@
-import path from 'node:path';
-import { sectionBody } from './md.mjs';
-import { caseFiles } from './read.mjs';
-import { latestDecision } from './ledger.mjs';
-
-/** The exact H0 question from RUN.md, or the pending marker. */
-export function readQuestion(runDir) {
-  const file = path.join(runDir, 'RUN.md');
-  const files = caseFiles(runDir);
-  if (!files.exists(file)) return '(H0 pending)';
-  const confirmation = latestDecision(runDir, 'frame_run', ['intake']);
-  if (confirmation?.option !== 'confirm') return '(H0 pending)';
-  const body = sectionBody(files.read(file), 'Decision question');
-  if (!body) return '(H0 pending)';
-  const text = body.replace(/\s+/g, ' ').trim();
-  if (!text || /^(TBD in H0\.?|<.*>)$/i.test(text)) return '(H0 pending)';
-  return text;
-}
-
-/** The decision question, or null when the run cannot answer (unreadable state). */
-export function readQuestionSafe(runDir) {
-  try {
-    return readQuestion(runDir);
-  } catch (error) {
-    if (error?.name === 'GrammarError' || error?.name === 'SyntaxError'
-      || error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EISDIR' || error?.code === 'EACCES') {
-      return null;
-    }
-    throw error;
-  }
-}
```

## 修复关联

- `packages/bizsim-pack/src/lib/navigation.mjs`（`nextGate`、`reviewedGate`）
- `packages/bizsim-pack/src/lib/check.mjs`（`PHASE_GATES`、`phaseGates` —— 权威）
- `tests/lib/run/state.e2e.mjs`
- fix change: 待开（建议 `compass-gate-single-owner`）
