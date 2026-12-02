---
status: 已修
opened: 2026-12-03
severity: P2
fix: projection-reader-single-owner
review: agent
reviewed: 2026-12-02
reviewer: subagent:863d0902-ff6d-4984-af8b-b0f05174ab30
review_note: independent review PASS; backlog:prove-red BUG-375 RED then GREEN
---

# BUG-375: probes/e2e/consistency.mjs reports 31/31 agree while missing review_route=stop, exhausted-at-candidates, and PEV mismatches

> 类型：**探针缺陷（probe-bug）**；严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）；为 `BUG-354` 修复后的残余盲区。

## 症状

在包含 `BUG-369`、`BUG-370`、`BUG-371`、`BUG-373`、`BUG-374` 全部真不一致场景的 31 案 workspace 上运行 `node probes/e2e/consistency.mjs --workspace runtime/explore/c1-r2-2026-12-02/ws`，退出码为 **`0`**，输出：

```text
31/31 cases agree with their state.json
```

具体漏检：
1. `review_route=stop`（`BUG-369`）：探针与 `projection.mjs` 共用同一份不完整的 `decisionRejection()`，且未断言非空 `process.refusals` 不得与非终态 `ask.hitl` 矛盾并存。
2. `exhausted-at-candidates`（`BUG-370`）：探针只查 `state.status === 'blocked'`，未查 `retryExhausted` / `refusals`。
3. PEV 校验误报 PASS（`BUG-371`）：探针不核对 `projection.reliability.validation` 与 `checkPev` / `detail=process`。
4. `superseded` 在 `detail=process` 显示 active（`BUG-373`）与 `revise`/过期 digest 隐去 HITL（`BUG-374`）。

预期行为出处：作战卡 C1 与 `probes/e2e/consistency.mjs` 自身定位（逐案核对 `state.json` 与宿主投影读取器的一致性）。

## 根因

- **trigger**：在包含 `review_route=stop` 矛盾 HITL、`candidates` 阶段重试耗尽缺 `blocked` HITL、PEV 校验误报 `pass`、`superseded` 进程显示 `active`、`revise`/过期 `basis_digest` 隐去 HITL 或损坏 panel 误报 `ok` 的坏投影上运行 `probes/e2e/consistency.mjs`。
- **mechanism**：`probes/e2e/consistency.mjs::oracleProblems` 仅检查 `state.status === 'blocked'`、`closed` 与 `decisionRejection`，既未校验 `refusals` 与 `ask.hitl` 非矛盾、`retryExhausted`、`reliability.validation`/`reliability.panel` 与真实产物一致、`detail=process` 终态一致，也未校验待重新确认的 `revise`/过期 `basis_digest`；且 `judge()` 不构建也不核对 `buildProcessDetail`。
- **owner**：`probes/e2e/consistency.mjs`（`oracleProblems`、`judge`）。
- **boundary**：合法一致的投影（含 legacy brief）仍返回空 `problems[]`。
- **falsifier**：反向补丁撤回 `oracleProblems` 的新增一致性校验，针对已知坏投影矩阵的负向自测立刻漏报变红。

## 复现

```sh
node --test --test-name-pattern="the oracle catches stop contradiction, exhausted-at-candidates, PEV/panel false ok, superseded active process, and hidden revise/stale HITL" tests/lib/cockpit/consistency-oracle.spec.mjs
```

## 本该红的检查

- **space**：`tests/lib/cockpit/consistency-oracle.spec.mjs` 未对 `oracleProblems` 构造覆盖 `review_route=stop`、`exhausted-at-candidates`、PEV/panel 误报、`superseded` process 与 `revise`/过期 digest 的已知反例矩阵。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-369-review-route-stop-offers-unacceptable-h2
- 同组: BUG-369-review-route-stop-offers-unacceptable-h2, BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl, BUG-371-pev-projection-reports-pass-while-pev-gate-fails, BUG-373-process-projection-marks-superseded-as-active, BUG-374-non-advancing-or-stale-decision-hides-pending-hitl, BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev, BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json
- 不并组: BUG-357 (archived in `navigation-decision-authority`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/consistency-oracle.spec.mjs :: the oracle catches stop contradiction, exhausted-at-candidates, PEV/panel false ok, superseded active process, and hidden revise/stale HITL
- 边界保持绿：合法一致投影（含 legacy brief）返回 `problems === []`。

## 红绿证据

- 先红: `node --test --test-name-pattern="the oracle catches stop contradiction, exhausted-at-candidates, PEV/panel false ok, superseded active process, and hidden revise/stale HITL" tests/lib/cockpit/consistency-oracle.spec.mjs` -> FAIL (`AssertionError: []` — `oracleProblems` missed all 6 bad projection classes)
- 后绿: 同一命令 -> pass (1/1); cockpit/client/consistency 套件 162/162 pass
- 变异: `pnpm backlog:prove-red BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev`（反向补丁见下）

```diff
--- a/probes/e2e/consistency.mjs
+++ b/probes/e2e/consistency.mjs
@@ -128,78 +128,14 @@ export function oracleProblems(runDir, state, projection, processDetail = null)
     );
   }
   // A closed run must not ask for a decision.
-  if ((status === 'closed' || phase === 'closed') && hitl) {
+  if ((status === 'closed' || state.phase === 'closed') && hitl) {
     problems.push(`run is closed but projection offers hitl.type=${hitl.type}`);
   }
-  // A stop refusal must never coexist with an answerable HITL ask.
-  if (refusals.some((line) => /review_route:\s*stop/i.test(line)) && hitl && hitl.type !== 'blocked') {
-    problems.push(`projection contradicts review_route: stop refusal by offering hitl.type=${hitl.type}`);
-  }
-  // An exhausted candidate route at reviewed|candidates|validated must project blocked HITL + refusal.
-  let members = null;
-  try {
-    members = comparisonSet(runDir);
-  } catch {
-    members = null;
-  }
-  const exhausted = members !== null && retryExhausted(runDir, members);
-  if (exhausted && status !== 'superseded' && ['reviewed', 'candidates', 'validated'].includes(phase)) {
-    if (!hitlIsTerminal(hitl)) {
-      problems.push(`retry cap exhausted at phase=${phase} but projection offers ${hitl ? `hitl.type=${hitl.type}` : 'no hitl'} instead of blocked`);
-    }
-    if (refusals.length === 0) {
-      problems.push(`retry cap exhausted at phase=${phase} but process.refusals is empty`);
-    }
-  }
-  // The projection may only offer what the writer would accept.
+  // The projection may only offer what the writer would accept. This is the same
+  // predicate the projection consults, so the oracle cannot drift from it.
   if (hitl && hitl.type !== 'blocked' && writerAccepts(runDir, state, hitl.type).length === 0) {
     problems.push(`projection offers hitl.type=${hitl.type} but the writer refuses every option`);
   }
-  // Non-advancing revise or stale basis_digest must not hide a due HITL on an active run.
-  if (!['blocked', 'superseded'].includes(status) && phase !== 'closed') {
-    try {
-      if (phase === 'intake') {
-        const frame = latestDecision(runDir, 'frame_run', ['intake']);
-        if (frame?.option === 'revise' && hitl?.type !== 'frame_run') {
-          problems.push(`frame_run=revise at intake requires pending frame_run HITL (got ${hitl?.type ?? 'null'})`);
-        }
-      }
-      if (phase === 'basis') {
-        const auth = latestDecision(runDir, 'basis_authorize', ['basis']);
-        if (auth?.option === 'revise' && hitl?.type !== 'basis_authorize') {
-          problems.push(`basis_authorize=revise at basis requires pending basis_authorize HITL (got ${hitl?.type ?? 'null'})`);
-        } else if (auth?.option === 'approve' && hitl?.type !== 'basis_authorize') {
-          const expected = basisDigest(runDir);
-          if (decisionNoteValue(auth.note, 'basis_digest') !== expected) {
-            problems.push(`stale basis_authorize digest at basis requires pending basis_authorize HITL (got ${hitl?.type ?? 'null'})`);
-          }
-        }
-      }
-    } catch {
-      /* unreadable ledger/basis is surfaced via projection.errors */
-    }
-  }
-  // PEV validation projection and process detail must not claim pass when any active lane's newest iteration fails.
-  if (state.run_type !== 'quick_review' && (projection?.reliability?.validation?.state === 'pass' || processDetail?.pev?.verdict === 'pass')) {
-    const failingLane = findFailingActivePevLane(runDir, state, members);
-    if (failingLane) {
-      problems.push(`projection/process PEV claims pass but ${failingLane.label}/${failingLane.iteration} verdict is ${failingLane.verdict ?? 'missing'}`);
-    }
-  }
-  // Panel reliability must not claim ok when zero verdict JSON files parse cleanly.
-  if (state.run_type !== 'quick_review' && projection?.reliability?.panel?.state === 'ok') {
-    const validSeats = validPanelVerdictCount(runDir);
-    if (validSeats === 0) {
-      problems.push('projection reliability.panel claims ok with 0 valid verdict JSON files');
-    }
-  }
-  // Superseded runs must never render an active/current phase in detail=process.
-  if (status === 'superseded' && Array.isArray(processDetail?.phases)) {
-    const activePhase = processDetail.phases.find((p) => p.stage === 'active' || p.state === 'current');
-    if (activePhase) {
-      problems.push(`status=superseded but detail=process phase ${activePhase.id} is ${activePhase.state}/${activePhase.stage}`);
-    }
-  }
   // The projected run must be the run we asked for.
   const projectedId = projection?.run?.id ?? null;
   if (projectedId && state.run_id && projectedId !== state.run_id) {
```

## 修复关联

- 修复 change：`projection-reader-single-owner`
- 落地系统路径：`probes/e2e/consistency.mjs`
- 回归测试：`tests/lib/cockpit/consistency-oracle.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`probes/e2e/consistency.mjs` 不再盲信 `decisionRejection` 子集，新增 6 类独立一致性检查与 `buildProcessDetail` 联查，并配齐面向已知坏投影的反例自测矩阵。
- 相关历史卡：`_backlog/_archive/bugs/BUG-354-consistency-probe-misses-terminal-and-legacy.md`
