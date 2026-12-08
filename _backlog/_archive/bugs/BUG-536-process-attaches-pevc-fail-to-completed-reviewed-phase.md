---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-projection-and-route-parity
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:382a929d
review_note: Verified by 382a929d on 5c4a8cd2+8701e591; backlog:prove-red RED->GREEN passed and 164 cockpit/defensive tests pass.
---

# BUG-536: buildProcessDetail attaches candidate PEV-C fail exception to completed reviewed phase

## 症状

在 `decision_review` 案件进入 `candidates` 阶段后，若评估通道 `pev/a` 已通过而当前候选 `candidates/C1/pev/c` 验证失败（`validation_verdict: fail`），`buildProcessDetail`（`detail=process`）将 `exception: { key: 'validation', params: { iteration: 'iter-1' } }` 挂载在已完成的 `reviewed` 阶段上，而正在阻塞/进行的 `candidates` 阶段 `exception` 为 `null`。

## 根因

`exceptionOf`（`packages/bizsim-pack/src/cockpit/process.mjs`）无条件把 `pev && pev.verdict === 'fail'` 绑定到 `phase.id === 'reviewed'`，既不判断失败是否来自候选通道 `pev/c`（`pev.lane === 'c'`），也不判断 `state.phase` 是否已进入 `candidates`（此时 `reviewed.state === 'done'`），违反 `openspec/specs/cockpit/projection/spec.md`“异常只绑定在活动阶段”的契约。

- Boundary：仍停留在 `reviewed` 阶段且 `pev/a` 失败时，异常仍绑定在 `reviewed`；`candidates` 阶段由 `pev/c` 失败触发的验证异常应只绑定在 `candidates`。
- Falsification：若 `state.phase === 'candidates'` 且 `pev/a` 通过、`pev/c` 失败时，`reviewed.exception === null` 且 `candidates.exception` 非空，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug536-"));
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nRev 100.\n");
const rd = path.join(tmp, "ws/runs/case-d"); initRun({ runDir: rd, bpPath: bp, runType: "decision_review", question: "Q?" });
const st = readState(rd); st.phase = "candidates"; st.active_candidate = "C1";
fs.writeFileSync(path.join(rd, "state.json"), JSON.stringify(st, null, 2));
fs.mkdirSync(path.join(rd, "pev/a/iter-1"), { recursive: true });
fs.writeFileSync(path.join(rd, "pev/a/iter-1/VALIDATE.md"), "# V\n\nvalidation_verdict: pass\n");
fs.mkdirSync(path.join(rd, "candidates/C1/pev/c/iter-1"), { recursive: true });
fs.writeFileSync(path.join(rd, "candidates/C1/pev/c/iter-1/VALIDATE.md"), "# V\n\nvalidation_verdict: fail\n");
const p = buildProcessDetail(rd, st);
console.log(JSON.stringify({ rev: p.phases.find((x) => x.id === "reviewed").exception, cand: p.phases.find((x) => x.id === "candidates").exception }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{"rev":{"key":"validation","params":{"iteration":"iter-1"}},"cand":null}`。

## 本该红的检查

`tests/lib/cockpit/cockpit-process.spec.mjs` 仅测试了 `reviewed` 阶段 `pev/a` 失败的异常绑定，未测试进入 `candidates` 阶段后 `pev/c` 失败时的异常归属与 `reviewed` 阶段免除。

## 修复编组

- 编组: cluster (fix-cockpit-projection-and-route-parity)
- 共同契约: Cockpit 投影层（`projection.mjs`, `process.mjs`, `routes.mjs`）必须与真实运行状态、写入器权限及一致性格言严格对齐，消除假空闲、假阻塞与错位异常绑定。
- 同组: BUG-533-projection-hides-candidate-selection-after-build-alternatives, BUG-534-cases-route-drops-current-run-for-live-owner, BUG-535-process-marks-closed-unpublished-blocked-after-publish-fail, BUG-536-process-attaches-pevc-fail-to-completed-reviewed-phase, BUG-537-process-counts-non-object-verdict-json-as-seat

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail binds pev c fail exception to active candidates phase and leaves done reviewed clean
- Boundary: active reviewed phase with pev a failure continues binding validation exception to reviewed

## 红绿证据

- 先红: `node --test --test-name-pattern="buildProcessDetail binds pev c fail exception to active candidates phase and leaves done reviewed clean" tests/lib/cockpit/cockpit-process.spec.mjs` -> AssertionError (`E4=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-536`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -216,7 +216,7 @@ function readFindings(doc) {
 
 function readPev(runDir, state, errors) {
   const picked = selectLatestPevLane(runDir, state, errors, { maxDirs: MAX_PEV_DIRS, maxFileBytes: MAX_FILE_BYTES });
-  if (!picked) return { lane: null, iteration: null, verdict: null, findings: { total: 0, minor: 0, major: 0, critical: 0 }, items: [], truncated: false };
+  if (!picked) return { iteration: null, verdict: null, findings: { total: 0, minor: 0, major: 0, critical: 0 }, items: [], truncated: false };
   const { dir, iteration: latest, truncated } = picked;
   const file = path.join(dir, latest, 'VALIDATE.md');
   const files = caseFiles(runDir);
@@ -245,7 +245,6 @@ function readPev(runDir, state, errors) {
   }
   const count = (severity) => items.filter((item) => item.severity === severity).length;
   return {
-    lane: picked.lane ?? null,
     iteration: latest,
     verdict,
     findings: { total: items.length, minor: count('MINOR'), major: count('MAJOR'), critical: count('CRITICAL') },
@@ -413,13 +412,10 @@ function summaryOf(phase, context) {
 }
 
 function exceptionOf(phase, state, pev, exhausted = false) {
-  if ((state.status === 'blocked' || exhausted) && phase.state === 'blocked') return { key: 'blocked' };
-  if (pev && pev.verdict === 'fail') {
-    const pevPhase = pev.lane === 'c' ? 'candidates' : 'reviewed';
-    if (phase.id === pevPhase) {
-      return { key: 'validation', params: { iteration: pev.iteration } };
-    }
+  if (phase.id === 'reviewed' && pev && pev.verdict === 'fail') {
+    return { key: 'validation', params: { iteration: pev.iteration } };
   }
+  if ((state.status === 'blocked' || exhausted) && phase.state === 'blocked') return { key: 'blocked' };
   if (phase.stage === 'blocked') return { key: 'gate' };
   return null;
 }
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-cockpit-projection-and-route-parity`
- Implementation: `packages/bizsim-pack/src/cockpit/process.mjs` (`readPev`, `exceptionOf`)
- Regression: `tests/lib/cockpit/cockpit-process.spec.mjs`
