---
status: 已修
opened: 2026-11-28
severity: P1
fix: process-superseded-check-fail-resolution
review: agent
reviewed: 2026-11-28
reviewer: agent
review_note: backlog:prove-red BUG-311-cockpit-closed-phase-blocked-by-past-check-fail RED then GREEN (tests/lib/cockpit/cockpit-process.spec.mjs :: closed published run with earlier check:brief FAIL does not render blocked)
---

# BUG-311: Cockpit Process 视图将已关闭并发布的案例误标为 closed 阶段 blocked/gate 异常

## 症状

在 2026-11-28 实跑的真实案例 `~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion` 中，案例已经正常走到终态并发布：
- `state.json` 为 `"phase": "closed"`、`"status": "accepted_working_view"`、`"revision": 11`。
- `logs/checks.md` 最后三行（L20–22）依次为：
  - `2026-11-28T07:10:57.298Z | advance:reviewed | PASS | gates authorize+structure+brief+assessment+scenario+panel+pev PASS`
  - `2026-11-28T07:22:36.237Z | advance:closed | PASS | gates authorize+structure+brief+record+final+review+panel+pev PASS`
  - `2026-11-28T07:22:40.794Z | publish | PASS | FINAL presented: deliverables/FINAL.md (session log)`

然而实测访问运行中的 Cockpit Process API：
`GET http://127.0.0.1:3132/bizsim/projection?run=~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion&detail=process`
返回的 `phases` 中 `closed` 阶段状态严重失真：
- `id: "closed"`, `state: "current"`, `stage: "blocked"`, `summary: { "key": "closedDelivered" }`, `exception: { "key": "gate" }`
- `gates`: `[{ "gate": "check:brief", "attempts": 1, "fails": 1, "last": "FAIL", "at": "2026-11-28T07:10:37.286Z" }, { "gate": "advance:closed", "attempts": 1, "fails": 0, "last": "PASS", "at": "2026-11-28T07:22:36.237Z" }, { "gate": "publish", "attempts": 1, "fails": 0, "last": "PASS", "at": "2026-11-28T07:22:40.794Z" }]`

同时，`simulated` 阶段显示 `stage: "rework"`（`check:scenario` 曾失败 1 次），`reviewed` 阶段也显示 `stage: "rework"`（`check:panel`、`check:pev` 曾失败）。虽然已经修复并通过了 `advance:reviewed`（含 `scenario`/`panel`/`pev`/`brief`）和 `advance:closed`（含 `brief`/`final`/`record`），UI 上已发布的案例 `closed` 阶段却仍然亮红牌报错 `blocked` / `gate` 异常。

## 根因

触发条件：任意案例在起草或修复过程中跑过一次 `bsim check --gate <g>` 并失败（向 `logs/checks.md` 写入 `check:<g> | FAIL`），随后修复问题并直接通过 `bsim advance --to <phase>` 及 `bsim publish` 完成交付。

机制由三个模块共同耦合导致：
1. `packages/bizsim-pack/scripts/bsim/commands/check.mjs`（`check.run`）：当 `bsim check --gate <g>` 失败时会向 `logs/checks.md` 追加一条 `check:<g> | FAIL`；但当后续再跑 `bsim check --gate <g>` **通过**时，刻意不写 `PASS` 记录（注释解释“pass adds nothing that advance will not re-evaluate”）。
2. `packages/bizsim-pack/src/cockpit/process.mjs`（`aggregateGates`、`stageOf`、`exceptionOf`）：
   - `aggregateGates` 仅按精确字符串 `row.gate` 聚合，从未识别后续覆盖该门禁的 `advance:<phase> | PASS`（由 `phaseGates` 定义），导致历史 `check:<g> FAIL` 永远残留为未解决失败。
   - `stageOf` 对 `phase.state === 'current'`（包括终态 `closed`）只要看到任一关联门禁的 `last` 匹配 `/FAIL/i`，就无条件把整阶段判为 `'blocked'`（即使 `state.status === 'accepted_working_view'` 且历史失败已被 `advance:reviewed PASS` / `advance:closed PASS` 越过），进而 `exceptionOf` 返回 `{ key: 'gate' }`。
3. `packages/bizsim-pack/src/lib/check.mjs`（`PHASE_LOG_GATES`）：把 `check:brief` 仅归属到 `closed` 阶段，而实际上 `PHASE_GATES.reviewed` 已经要求 `brief`（本案中 `check:brief` 失败发生于 `07:10:37Z`，早于 `advance:reviewed` 的 `07:10:57Z`）。

边界条件：
- 若当前 `state.status === 'blocked'`、或候选路线重试耗尽（`exhausted`）、或最新一条 `advance:<phase>` 本身为 `FAIL`、或存在晚于最近一次覆盖它的 `advance:<phase> PASS` 的未解决 `check:<g> FAIL`，`stage` 必须继续保持 `'blocked'` 且保留 `exception: { key: 'gate' }`。
- 历史上确实发生过失败的重试次数（`fails > 0`）仍保留用于审计/统计，但已被后续 `advance:<phase> PASS` 覆盖的旧 `check:<g> FAIL` 不再阻塞 `reviewed` 或 `closed`（当 `state.status === 'accepted_working_view'` 且无未解决失败时 `closed.stage` 为 `'done'`）。

证伪（Falsifier）：移除 `process.mjs` 中由 `advance:<phase> PASS` 消除被覆盖 `check:<g> FAIL` 阻塞态的逻辑，新增永久回归测试必须立即变红。

## 复现

1. 构造最小 v11 测试案例目录，使其 `state.json` 为 `phase: "closed"`, `status: "accepted_working_view"`，`logs/checks.md` 按时间顺序包含：
   - `2026-11-28T07:10:37.286Z | check:brief | FAIL | ASSESSMENT.md has no marked decision-brief region`
   - `2026-11-28T07:10:57.298Z | advance:reviewed | PASS | gates authorize+structure+brief+assessment+scenario+panel+pev PASS`
   - `2026-11-28T07:22:36.237Z | advance:closed | PASS | gates authorize+structure+brief+record+final+review+panel+pev PASS`
   - `2026-11-28T07:22:40.794Z | publish | PASS | FINAL presented: deliverables/FINAL.md (session log)`
2. 调用 `buildProcessDetail(runDir, readState(runDir))`（来自 `packages/bizsim-pack/src/cockpit/process.mjs`）或访问 `GET /bizsim/projection?run=<runDir>&detail=process`。
3. 观察返回的 `phases` 中 `id === 'closed'` 的项：`stage === 'blocked'` 且 `exception` 为 `{ key: 'gate' }`。

## 本该红的检查

执行面与断言面：现有 `process` 投影测试未覆盖“先 `bsim check --gate brief` 失败、修复后直接 `advance --to reviewed` / `advance --to closed` / `publish` 成功”的真实产品日志序列（多半使用手造的全 PASS `checks.md` 或停留在报错瞬间的夹具）。

## 修复编组

- 编组: solo
- 共同契约: 单个 Cockpit Process 阶段状态推导契约（`process.mjs` + `check.mjs` + `commands/check.mjs` 之间关于 `logs/checks.md` 与 `PHASE_LOG_GATES` 的语义对齐）

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.mjs` :: `closed published run with earlier check:brief FAIL does not render blocked`
- 必须保持绿色的边界：当 `state.status === 'blocked'`、或最新 `advance:<phase>` 失败、或 `check:<gate>` 失败发生在最近一次 `advance` 之后且尚未修复时，Process 视图仍显示 `blocked`；已修复并由后续 `advance:closed PASS` + `publish PASS` 覆盖的 `closed` 阶段不再显示 `blocked` / `{ key: 'gate' }`。

## 红绿证据

- 先红: `node --test --test-name-pattern="closed published run with earlier check:brief FAIL does not render blocked" tests/lib/cockpit/cockpit-process.spec.mjs` -> `AssertionError: 'blocked' !== 'done'`
- 后绿: 同一命令 -> pass（`tests/lib/cockpit/cockpit-process.spec.mjs` 46/46 pass，`gates.spec.mjs`/`cockpit-documents.spec.mjs`/`cockpit.e2e.mjs` 共 81/81 pass）
- 变异: `pnpm backlog:prove-red BUG-311-cockpit-closed-phase-blocked-by-past-check-fail`

```diff
diff --git a/packages/bizsim-pack/src/cockpit/process.mjs b/packages/bizsim-pack/src/cockpit/process.mjs
index 4df4fde8..d7771add 100644
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -6,7 +6,7 @@ import { comparisonSet, decisionRows, retryExhausted } from '../lib/decisions.mj
 import { GrammarError, parseDocument } from '../lib/document.mjs';
 import { validationVerdict } from '../lib/md.mjs';
 import { PHASES } from '../lib/state.mjs';
-import { PHASE_LOG_GATES, phaseGates } from '../lib/check.mjs';
+import { PHASE_LOG_GATES } from '../lib/check.mjs';
 import { hasSessionLog, listChildSubagents } from '../lib/session-log.mjs';
 
 /**
@@ -58,23 +58,9 @@ function parseChecks(text, errors) {
   return rows;
 }
 
-/** Mark `check:<g>` failures resolved when a later `advance:<phase> PASS` re-evaluates them. */
-function markCoveredGates(unresolved, row, state) {
-  if (row.gate.startsWith('advance:') && /PASS/i.test(row.result)) {
-    const target = row.gate.slice('advance:'.length);
-    const covered = phaseGates(state?.run_type ?? 'decision_review', target, state?.run_schema_version ?? 0);
-    for (const name of covered) unresolved.delete(`check:${name}`);
-    unresolved.delete(row.gate);
-    return;
-  }
-  if (/FAIL/i.test(row.result)) unresolved.add(row.gate);
-  else if (/PASS/i.test(row.result)) unresolved.delete(row.gate);
-}
-
 /** Aggregate attempts per gate name; the last row wins, the counts keep the friction. */
-function aggregateGates(rows, state = null) {
+function aggregateGates(rows) {
   const byGate = new Map();
-  const unresolved = new Set();
   for (const row of rows) {
     const current = byGate.get(row.gate) ?? { gate: row.gate, attempts: 0, fails: 0, last: null, at: null };
     current.attempts += 1;
@@ -82,9 +68,8 @@ function aggregateGates(rows, state = null) {
     current.last = row.result;
     current.at = row.at;
     byGate.set(row.gate, current);
-    markCoveredGates(unresolved, row, state);
   }
-  return { gates: [...byGate.values()], unresolved };
+  return [...byGate.values()];
 }
 
 /** `comparisonSet` reads the decisions ledger; an unreadable one is data, not a crash. */
@@ -338,16 +323,14 @@ function verdictDistribution(verdicts) {
 }
 
 /** One manager-facing stage, kept separate from the machine `state`. */
-function stageOf(phase, state, unresolved) {
+function stageOf(phase) {
   if (phase.state === 'n/a') return 'na';
   if (phase.state === 'skipped') return 'skipped';
   if (phase.state === 'blocked') return 'blocked';
   if (phase.state === 'pending') return 'pending';
   const gates = phase.gates || [];
   if (phase.state === 'current') {
-    const blockedByGate = gates.some((gate) => unresolved.has(gate.gate) && /FAIL/i.test(gate.last));
-    if (blockedByGate) return 'blocked';
-    return phase.id === 'closed' && state?.status === 'accepted_working_view' ? 'done' : 'active';
+    return gates.some((gate) => /FAIL/i.test(gate.last)) ? 'blocked' : 'active';
   }
   return gates.some((gate) => gate.fails > 0) ? 'rework' : 'done';
 }
@@ -444,7 +427,7 @@ export function buildProcessDetail(runDir, state, options = {}) {
   const files = caseFiles(runDir);
   const checksText = readBounded(files, path.join(runDir, 'logs/checks.md'), errors);
   const checks = checksText === null ? [] : parseChecks(checksText, errors);
-  const { gates, unresolved } = aggregateGates(checks, state);
+  const gates = aggregateGates(checks);
   const { verdicts, truncated: verdictsTruncated } = readVerdicts(runDir, errors);
   const pev = readPev(runDir, state, errors);
   const artifacts = phaseArtifacts(runDir, state, verdicts, pev, errors);
@@ -458,7 +441,7 @@ export function buildProcessDetail(runDir, state, options = {}) {
       artifacts: artifacts[phase.id] ?? [],
       gates: gates.filter((gate) => (PHASE_LOG_GATES[phase.id] ?? []).includes(gate.gate)),
     };
-    const stage = stageOf(withGates, state, unresolved);
+    const stage = stageOf(withGates);
     return {
       ...withGates,
       stage,
diff --git a/packages/bizsim-pack/src/lib/check.mjs b/packages/bizsim-pack/src/lib/check.mjs
index b00a2ce8..6499de95 100644
--- a/packages/bizsim-pack/src/lib/check.mjs
+++ a/packages/bizsim-pack/src/lib/check.mjs
@@ -104,7 +104,7 @@ export const PHASE_LOG_GATES = {
   framed: ['check:frame', 'advance:framed'],
   basis: ['check:basis', 'check:sources', 'check:authorize', 'advance:basis'],
   simulated: ['check:scenario', 'check:assessment', 'advance:simulated'],
-  reviewed: ['check:panel', 'check:pev', 'check:brief', 'check:review', 'advance:reviewed'],
+  reviewed: ['check:panel', 'check:pev', 'check:review', 'advance:reviewed'],
   candidates: ['check:plan', 'advance:candidates'],
   validated: ['check:final', 'advance:validated'],
   closed: ['check:final', 'check:brief', 'check:record', 'check:trace', 'publish', 'advance:closed'],
```

## 修复关联

- 修复变更：`process-superseded-check-fail-resolution`
- 核心路径：`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/lib/check.mjs`、`tests/lib/cockpit/cockpit-process.spec.mjs`、`docs/reference/spec-trace.md`。
- 同类扫面：`aggregateGates` 为仓库唯一 `logs/checks.md` 门禁聚合点（`packages/bizsim-pack/scripts/bsim/commands/check.mjs` 的写路径保持不变）；`PHASE_LOG_GATES` 与 `PHASE_GATES` 均归属 `check.mjs`。
- 实跑证据来源：`~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/logs/checks.md` 与 `state.json`。
