---
status: 已修
opened: 2026-11-24
severity: P2
fix: regular-file-existence
review: agent
reviewed: 2026-11-24
reviewer: subagent:d05cfe37-c5d7-461a-8b8f-31ed3031b7a3
review_note: backlog:prove-red BUG-269 RED then GREEN; cockpit builders classify artifact read errors as payload rows; 100/100 twice, worktree clean at archive
---

# BUG-269: cockpit-consumers-raw-eisdir

## 症状

当案例的某个工件被替换为目录时，Cockpit 的两个投影消费方直接抛原始 `EISDIR`，路由层没有把它变成受控的载荷拒绝：

```text
PR4 decisions as dir -> structure: PASS        <-- 见 BUG-258
PR4 process detail: THREW Error: EISDIR: illegal operation on a directory, read
PR4 projection:     THREW Error: EISDIR: illegal operation on a directory, read
```

同样的路径在 `panel/verdicts`、`logs/checks.md`、`pev/a` 上是**已经处理过**的：`tests/lib/cockpit/cockpit-process.spec.mjs` 有一条 `the process document reports unreadable and oversized evidence instead of throwing`，`packages/bizsim-pack/src/cockpit/process.mjs` 在这些位置用 `try/catch` 归一成 `unreadable` 行；但 `decisions/DECISIONS.md`、`assessment/DECISIONS.md`、`basis/*.json` 等路径没有同等保护，异常直穿到 HTTP 层，页面得到 500 而不是"某文件不可读"。

违反 `openspec/specs/run-gates/spec.md#L661-L665` 的同一原则（"the file is reported unreadable, not missing"，扩展到消费者即"报告为不可读，而不是崩"）与 `packages/bizsim-pack/src/cockpit/routes.mjs` 既有的"载荷拒绝 → 400，而不是 500"约定。

## 根因

- **trigger**：`decisions/DECISIONS.md`（或其它被消费者直接 `read` 的工件）是目录、不可读文件或触发 `ENOTDIR`；或其中内容让 `parseDocument` 抛 `GrammarError`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs` 的 `buildProjection` 与 `packages/bizsim-pack/src/cockpit/process.mjs` 的 `buildProcessDetail` 只在部分采集点上包了 `try/catch`（verdicts、checks、pev），对 `decisionRows(runDir)`（内部 `caseFiles(runDir).read('decisions/DECISIONS.md')`）等调用没有任何归类：`EISDIR`/`EACCES`/`ENOTDIR` 不是 `GrammarError`，因此既不被转成错误行也不被转成 `400` 载荷拒绝，直接冒泡。
- **owner**：`packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`（工件采集点）。
- **boundary**：合法案例的 projection/process 输出不变（字段、顺序、note）；既有的 `unreadable` 行语义不变；`final` 的 `isFile` 语义与 `400 the FINAL is unreadable` 既有分支不变；`cases` 路由的 `row.error` 降级不变。
- **falsifier**：把两个构建器的工件读取统一走 `readJsonObject`/`readTextResult` 式的分类结果（或用一个 `collect(read)` 包装器把 `missing`/`unreadable`/`escaped` 记成载荷内 `errors`），`PR4` 从抛异常变成返回带 `unreadable` 说明的对象；正常案例输出字节不变。

## 复现

```sh
node --input-type=module - <<'EOF'
import fs from 'node:fs';
import path from 'node:path';
import { initViaCli, seedReviewed, advanceViaCli, writePanel, writePevLane } from './tests/helpers/run.mjs';
import { buildProjection } from './packages/bizsim-pack/src/cockpit/projection.mjs';
import { buildProcessDetail } from './packages/bizsim-pack/src/cockpit/process.mjs';
import { readState } from './packages/bizsim-pack/src/lib/state.mjs';

const d = initViaCli('decision_review', { seed: true });
advanceViaCli(d, ['framed', 'basis', 'simulated']);
writePanel(d); writePevLane(d, 'pev/a', 1, 'pass');
advanceViaCli(d, ['reviewed']);
const state = readState(d);

const p = path.join(d, 'decisions/DECISIONS.md');
fs.rmSync(p); fs.mkdirSync(p);
for (const [label, fn] of [['process', () => buildProcessDetail(d, state)], ['projection', () => buildProjection(d)]]) {
  try { fn(); console.log(label, 'ok'); } catch (e) { console.log(label, 'THREW', e.name + ': ' + String(e.message).slice(0, 70)); }
}
EOF
```

实际观察：两行均为 `THREW Error: EISDIR: …`。

## 本该红的检查

`tests/lib/cockpit/cockpit-process.spec.mjs` 只把 `logs/checks.md`、`panel/verdicts`、`pev/a` 换成目录/文件并断言不抛；`tests/lib/cockpit/reachability.spec.mjs` 覆盖了 null/损坏 JSON 的 readiness 分支。`decisions/DECISIONS.md` 与 `assessment/*.md` 没有被纳入"不可读工件"矩阵 —— 而它恰恰是 `buildProjection` 的必经路径。

## 修复编组

- 编组: cluster
- 共同契约: 案例工件的"存在"必须是常规文件存在；目录、符号链接、其它类型必须各自具名失败，且所有读取方不得把它们当作已存在。
- 同组: `BUG-258`, `BUG-269`（member；primary = `BUG-258`）
- 不并组: `BUG-262`: different surface (`run-settings`)

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `the process and projection documents report a directory artifact as unreadable instead of throwing`
- boundary: `tests/lib/cockpit/cockpit-process.spec.mjs`、`tests/lib/cockpit/reachability.spec.mjs`、`tests/cli/cross-consumer-dirty-home.e2e.mjs` 保持绿色。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="the process and projection documents report a directory artifact as unreadable instead of throwing" tests/lib/cockpit/cockpit-process.spec.mjs` -> fail
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-269-cockpit-consumers-raw-eisdir`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/process.mjs a/packages/bizsim-pack/src/cockpit/process.mjs
index aadbd280..6aa7f335 100644
--- b/packages/bizsim-pack/src/cockpit/process.mjs
+++ a/packages/bizsim-pack/src/cockpit/process.mjs
@@ -1,6 +1,6 @@
 import path from 'node:path';
 import { basisCounts } from './basis-counts.mjs';
-import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
+import { caseFiles, finalFile, readJsonObject } from '../lib/read.mjs';
 import { comparisonSet, decisionRows, retryExhausted } from '../lib/decisions.mjs';
 import { GrammarError, parseDocument } from '../lib/document.mjs';
 import { validationVerdict } from '../lib/md.mjs';
@@ -70,18 +70,6 @@ function aggregateGates(rows) {
   return [...byGate.values()];
 }
 
-/** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
-function safeComparisonSet(runDir, errors) {
-  try {
-    return comparisonSet(runDir);
-  } catch (error) {
-    if (!isArtifactReadError(error)) throw error;
-    const line = `decisions/DECISIONS.md: ${error.message}`;
-    if (!errors.includes(line)) errors.push(line);
-    return null;
-  }
-}
-
 /** Parse the decisions ledger (HITL records), newest last, through the shared reader. */
 function parseHitl(runDir, errors) {
   try {
@@ -95,10 +83,11 @@ function parseHitl(runDir, errors) {
       status: row.status,
     }));
   } catch (error) {
-    // A directory or an unreadable ledger is reportable data for the surface.
-    if (!isArtifactReadError(error)) throw error;
-    errors.push(`decisions/DECISIONS.md: ${error.message}`);
-    return [];
+    if (error instanceof GrammarError) {
+      errors.push(`decisions/DECISIONS.md: ${error.message}`);
+      return [];
+    }
+    throw error;
   }
 }
 
@@ -135,8 +124,13 @@ function readVerdicts(runDir, errors) {
 }
 
 /** The candidate ids whose real `candidates/<id>/pev/c` lane the process may show. */
-function candidateLaneIds(runDir, state, errors) {
-  const set = safeComparisonSet(runDir, errors);
+function candidateLaneIds(runDir, state) {
+  let set = null;
+  try {
+    set = comparisonSet(runDir);
+  } catch {
+    set = null;
+  }
   if (set && set.length > 0) return set;
   return state?.active_candidate ? [state.active_candidate] : [];
 }
@@ -147,7 +141,7 @@ function pevIterations(runDir, state, errors) {
   const lanes = [
     { dir: path.join(runDir, 'pev/a'), label: 'pev/a' },
     { dir: path.join(runDir, 'pev/c'), label: 'pev/c' },
-    ...candidateLaneIds(runDir, state, errors).map((id) => ({
+    ...candidateLaneIds(runDir, state).map((id) => ({
       dir: path.join(runDir, 'candidates', id, 'pev/c'),
       label: `candidates/${id}/pev/c`,
     })),
@@ -410,7 +404,7 @@ export function buildProcessDetail(runDir, state) {
   const artifacts = phaseArtifacts(runDir, state, verdicts, pev, errors);
   const basis = basisSummary(runDir, errors);
   const distribution = verdictDistribution(verdicts);
-  const members = safeComparisonSet(runDir, errors);
+  const members = comparisonSet(runDir);
   const exhausted = members !== null && retryExhausted(runDir, members);
   const phases = phaseStates(state, hitl, exhausted).map((phase) => {
     const withGates = {
diff --git b/packages/bizsim-pack/src/cockpit/projection.mjs a/packages/bizsim-pack/src/cockpit/projection.mjs
index c0a75d22..b5df88a3 100644
--- b/packages/bizsim-pack/src/cockpit/projection.mjs
+++ a/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -1,7 +1,7 @@
 import path from 'node:path';
 import { basisCounts } from './basis-counts.mjs';
 import { isRunDir } from '../host/workspace.mjs';
-import { caseFiles, finalFile, isArtifactReadError, readJsonObject } from '../lib/read.mjs';
+import { caseFiles, finalFile, readJsonObject } from '../lib/read.mjs';
 import { comparisonSet, retryExhausted } from '../lib/decisions.mjs';
 import { DECISION_OPTIONS, DECISION_PHASES, latestDecision, pendingBlockRequest } from '../lib/ledger.mjs';
 import { readState } from '../lib/state.mjs';
@@ -10,30 +10,6 @@ import { briefStatus } from '../lib/brief.mjs';
 import { GrammarError, parseDocument, registerRows, tableRows } from '../lib/document.mjs';
 import { validationVerdict } from '../lib/md.mjs';
 
-/** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
-function safeComparisonSet(runDir, errors) {
-  try {
-    return comparisonSet(runDir);
-  } catch (error) {
-    if (!isArtifactReadError(error)) throw error;
-    const line = `decisions/DECISIONS.md: ${error.message}`;
-    if (!errors.includes(line)) errors.push(line);
-    return null;
-  }
-}
-
-/** `latestDecision` reads the decisions ledger; an unreadable one is data, not a crash. */
-function safeLatestDecision(runDir, type, phases, errors) {
-  try {
-    return latestDecision(runDir, type, phases);
-  } catch (error) {
-    if (!isArtifactReadError(error)) throw error;
-    const line = `decisions/DECISIONS.md: ${error.message}`;
-    if (!errors.includes(line)) errors.push(line);
-    return null;
-  }
-}
-
 /** Count the data rows of one table through the grammar; a malformed table is an error row. */
 /**
  * @param {string} runDir
@@ -50,9 +26,11 @@ function countTableRows(runDir, errors, rel, matcher = null) {
     if (matcher) return registerRows(doc, matcher).length;
     return tableRows(doc).length;
   } catch (error) {
-    if (!isArtifactReadError(error)) throw error;
-    errors.push(`${rel}: ${error.message}`);
-    return 0;
+    if (error instanceof GrammarError) {
+      errors.push(`${rel}: ${error.message}`);
+      return 0;
+    }
+    throw error;
   }
 }
 
@@ -102,8 +80,8 @@ function panelStats(runDir, errors) {
 }
 
 /** The candidates whose PEV-C lane the projection may read: the confirmed set, else the active slot. */
-function candidateLaneIds(runDir, state, errors) {
-  const set = safeComparisonSet(runDir, errors);
+function candidateLaneIds(runDir, state) {
+  const set = comparisonSet(runDir);
   if (set && set.length > 0) return set;
   return state?.active_candidate ? [state.active_candidate] : [];
 }
@@ -118,7 +96,7 @@ function latestValidation(runDir, state, errors) {
   const lanes = [
     { dir: path.join(runDir, 'pev/a'), lane: 'a', candidate: null },
     { dir: path.join(runDir, 'pev/c'), lane: 'c', candidate: null },
-    ...candidateLaneIds(runDir, state, errors).map((id) => ({
+    ...candidateLaneIds(runDir, state).map((id) => ({
       dir: path.join(runDir, 'candidates', id, 'pev/c'),
       lane: 'c',
       candidate: id,
@@ -215,16 +193,9 @@ function processLevel(runType) {
 }
 
 /** The checkpoint a human still owes, or null; exported for the cases home. */
-export function pendingHitl(runDir, state, errors = []) {
+export function pendingHitl(runDir, state) {
   const phase = state.phase;
-  const due = (type) => {
-    try {
-      return !latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
-    } catch (error) {
-      if (!isArtifactReadError(error)) throw error;
-      return false;
-    }
-  };
+  const due = (type) => !latestDecision(runDir, type, DECISION_PHASES[type] ?? null);
   const options = (type) => DECISION_OPTIONS[type].join('|');
   if (phase === 'intake' && due('frame_run')) {
     return { type: 'frame_run', phase, options: options('frame_run') };
@@ -236,19 +207,14 @@ export function pendingHitl(runDir, state, errors = []) {
     if (due('review_route')) {
       return { type: 'review_route', phase, options: options('review_route') };
     }
-    let route = null;
-    try {
-      route = latestDecision(runDir, 'review_route', DECISION_PHASES.review_route);
-    } catch (error) {
-      if (!isArtifactReadError(error)) throw error;
-    }
+    const route = latestDecision(runDir, 'review_route', DECISION_PHASES.review_route);
     if (route?.option === 'candidates' && due('candidate_selection')) {
       return { type: 'candidate_selection', phase, options: options('candidate_selection') };
     }
   }
   // An exhausted candidate route must never look like a pending H2: the CLI
   // refuses the disposition, so presenting the four options would mislead.
-  const members = safeComparisonSet(runDir, errors);
+  const members = comparisonSet(runDir);
   const exhausted = members !== null && retryExhausted(runDir, members);
   if (exhausted && (phase === 'reviewed' || phase === 'validated')) {
     return {
@@ -264,19 +230,12 @@ export function pendingHitl(runDir, state, errors = []) {
   return null;
 }
 
-function refusal(runDir, errors) {
+function refusal(runDir) {
   const block = pendingBlockRequest(runDir);
   if (block) return ['block requested: a human must record block_disposition'];
-  let route = null;
-  try {
-    route = latestDecision(runDir, 'review_route');
-  } catch (error) {
-    if (!isArtifactReadError(error)) throw error;
-    const line = `decisions/DECISIONS.md: ${error.message}`;
-    if (!errors.includes(line)) errors.push(line);
-  }
+  const route = latestDecision(runDir, 'review_route');
   if (route?.option === 'stop') return ['review_route: stop'];
-  const members = safeComparisonSet(runDir, errors);
+  const members = comparisonSet(runDir);
   if (members && retryExhausted(runDir, members)) {
     return ['retry cap exhausted: the candidate route is terminal-blocked; no H2 or FINAL in this run (human review or a new case)'];
   }
@@ -299,15 +258,8 @@ export function buildProjection(runDir) {
   const errors = status.errors.filter((error) => /^assessment\/DECISION\.json:|^state:/.test(error));
   const sources = sourceIds(runDir);
   if (sources === null) errors.push('basis/sources.json: unreadable or malformed');
-  const record = safeLatestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed'], errors);
-  let hitl = null;
-  try {
-    hitl = pendingHitl(runDir, state, errors);
-  } catch (error) {
-    if (!isArtifactReadError(error)) throw error;
-    const line = `decisions/DECISIONS.md: ${error.message}`;
-    if (!errors.includes(line)) errors.push(line);
-  }
+  const record = latestDecision(runDir, 'candidate_disposition', ['reviewed', 'validated', 'closed']);
+  const hitl = pendingHitl(runDir, state);
   return {
     run: {
       id: state.run_id,
@@ -324,7 +276,7 @@ export function buildProjection(runDir) {
     process: {
       level: processLevel(state.run_type),
       steps: processEvidence(runDir, state),
-      refusals: refusal(runDir, errors),
+      refusals: refusal(runDir),
       gates: phaseGates(state.run_type, state.phase),
       conditions: brief?.instrument?.validation?.conditions ?? [],
     },
diff --git b/packages/bizsim-pack/src/lib/read.mjs a/packages/bizsim-pack/src/lib/read.mjs
index 4441ed41..947d8302 100644
--- b/packages/bizsim-pack/src/lib/read.mjs
+++ a/packages/bizsim-pack/src/lib/read.mjs
@@ -104,18 +104,6 @@ export function describeReadFailure(result) {
   }
 }
 
-/**
- * An artifact read that the caller can report as data: a grammar violation or an
- * fs failure (EISDIR, EACCES, ENOTDIR). A programming error is not one.
- * @param {any} error
- */
-export function isArtifactReadError(error) {
-  // An fs failure carries both a code and the syscall it failed in; a Node
-  // TypeError also carries a code, and must stay a programming error.
-  return error?.name === 'GrammarError'
-    || (typeof error?.code === 'string' && typeof error?.syscall === 'string');
-}
-
 /**
  * A reader bound to one case root. Every method takes the case-relative or
  * absolute path the caller already builds; the containment walk decides.
```

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.mjs`（`buildProjection`）
- `packages/bizsim-pack/src/cockpit/process.mjs`（`buildProcessDetail`）
- `packages/bizsim-pack/src/lib/read.mjs`（`ReadResult` 分类）
- `tests/lib/cockpit/cockpit-process.spec.mjs`
- fix change: 待开（建议 `artifact-presence-regular-file`，与 `BUG-258` 同一 change）
