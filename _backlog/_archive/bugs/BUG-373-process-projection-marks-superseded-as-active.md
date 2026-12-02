---
status: 已修
opened: 2026-12-03
severity: P2
fix: projection-reader-single-owner
review: agent
reviewed: 2026-12-02
reviewer: subagent:863d0902-ff6d-4984-af8b-b0f05174ab30
review_note: independent review PASS; backlog:prove-red BUG-373 RED then GREEN
---

# BUG-373: detail=process marks terminal status=superseded runs as current/active and Cases groups them In Progress

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）；为已归档 `BUG-337` 修复未覆盖的 `process.mjs` / `cases.mjs` 残余面。

## 症状

`BUG-337`（`projection-decision-authority`）修复了 `projection.mjs::pendingHitl`（`ask.hitl` 已正确返回 `null`），但对终态 `status=superseded` 案件（如 `case-superseded-intake`、`case-reviewed-superseded`，`CURRENT.md` 明确写 `Terminal; no further action.`，`bsim advance`/`decide` 全拒）：
- `/bizsim/projection?run=...&detail=process` 的当前 phase 仍返回 `{"state":"current","stage":"active","exception":null}`。
- 真实 Chrome DOM 的 Cases 页仍将其归入「**进行中**」组（`CaseRow` 不含 `status`，`filterItems` 无法区分 `superseded` 终态与活跃案件）。

预期行为出处：`openspec/specs/cockpit/projection/spec.md`（`detail=process` 准确反映阶段状态）及已归档 `BUG-337` 的终态不变量。

## 根因

- **trigger**：案件处于终态 `status=superseded` 时访问 `/bizsim/projection?detail=process` 或 `/bizsim/cases` 并经客户端 `groupCases` 分组。
- **mechanism**：`packages/bizsim-pack/src/cockpit/process.mjs::phaseStates` 仅对 `status === 'blocked' || exhausted` 改写当前阶段，导致 `superseded` 案件的当前阶段保留 `state: 'current'` 且 `stageOf` 返回 `'active'`；同时 `packages/bizsim-pack/src/cockpit/cases.mjs::readCase` 未输出 `status` 字段，`packages/bizsim-pack/src/client/cases.mjs::groupCases` 仅按 `phase === 'closed'` 归入已结组，把 `superseded` 案件归入「进行中」（`active`）。
- **owner**：`packages/bizsim-pack/src/cockpit/process.mjs`（`phaseStates`/`stageOf`）、`packages/bizsim-pack/src/cockpit/cases.mjs`（输出 `status`）、`packages/bizsim-pack/src/client/cases.mjs`（`groupCases`）及双语词典 `packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs` + 重建 `packages/bizsim-pack/client/client.js`。
- **boundary**：正常进行中与 `closed` 案件的阶段状态和分组逻辑不变。
- **falsifier**：反向补丁撤回 `process.mjs` 的 `superseded` 状态分支及 `packages/bizsim-pack/src/cockpit/cases.mjs` / `packages/bizsim-pack/src/client/cases.mjs` 的 `superseded` 分组，回归立刻变红。

## 复现

```sh
node --test --test-name-pattern="superseded runs project superseded process stage and group under closed instead of active" tests/lib/cockpit/cockpit-process.spec.mjs
```

## 本该红的检查

- **space**：`BUG-337` 回归仅断言了 `projection.ask.hitl === null`，未断言 `detail=process` 的 `phaseStates`/`stage` 与 `cases`/`groupCases` 分组。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-369-review-route-stop-offers-unacceptable-h2
- 同组: BUG-369-review-route-stop-offers-unacceptable-h2, BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl, BUG-371-pev-projection-reports-pass-while-pev-gate-fails, BUG-373-process-projection-marks-superseded-as-active, BUG-374-non-advancing-or-stale-decision-hides-pending-hitl, BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev, BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json
- 不并组: BUG-357 (archived in `navigation-decision-authority`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: superseded runs project superseded process stage and group under closed instead of active
- 边界保持绿：活跃案件仍归 `active`、待决案件仍归 `needsYou`、`closed` 案件仍归 `closed`。

## 红绿证据

- 先红: `node --test --test-name-pattern="superseded runs project superseded process stage and group under closed instead of active" tests/lib/cockpit/cockpit-process.spec.mjs` -> FAIL (`AssertionError: actual 'current', expected 'superseded'`)
- 后绿: 同一命令 -> pass (1/1); cockpit/client/consistency 套件 162/162 pass
- 变异: `pnpm backlog:prove-red BUG-373-process-projection-marks-superseded-as-active`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -260,8 +260,6 @@ function phaseStates(state, hitl, exhausted = false) {
     // An exhausted candidate route is terminal even when the status label was
     // never flipped: show it as blocked rather than as work in progress.
-    // A superseded run is likewise terminal and must never render as active.
-    if (value === 'current' && state.status === 'superseded') value = 'superseded';
-    else if (value === 'current' && (state.status === 'blocked' || exhausted)) value = 'blocked';
+    if (value === 'current' && (state.status === 'blocked' || exhausted)) value = 'blocked';
     return { id, state: value };
   });
 }
@@ -306,7 +304,6 @@ function verdictDistribution(verdicts) {
 function stageOf(phase, state, unresolved) {
   if (phase.state === 'n/a') return 'na';
   if (phase.state === 'skipped') return 'skipped';
-  if (phase.state === 'superseded') return 'superseded';
   if (phase.state === 'blocked') return 'blocked';
   if (phase.state === 'pending') return 'pending';
   const gates = phase.gates || [];
--- a/packages/bizsim-pack/src/client/cases.mjs
+++ b/packages/bizsim-pack/src/client/cases.mjs
@@ -57,7 +57,7 @@ export function caseReadiness(t, ready) {
       for (var index = 0; index < cases.length; index += 1) {
         var item = cases[index];
         if (item.row && item.row.pending) groups.needsYou.push(item);
-        else if (item.row && (item.row.phase === 'closed' || item.row.status === 'superseded')) groups.closed.push(item);
+        else if (item.row && item.row.phase === 'closed') groups.closed.push(item);
         else groups.active.push(item);
       }
       for (var key in groups) {
```

## 修复关联

- 修复 change：`projection-reader-single-owner`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/cockpit/cases.mjs`、`packages/bizsim-pack/src/client/cases.mjs`、`packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/lib/cockpit/cockpit-process.spec.mjs`
- 删掉了哪份事实副本或调用者义务：在 `process.mjs` 显式投影 `superseded` 阶段状态，并在 `packages/bizsim-pack/src/cockpit/cases.mjs` 与 `packages/bizsim-pack/src/client/cases.mjs` 传递 `status` 将终态 `superseded` 归入已结组，不再误标为进行中。
- 相关历史卡：`_backlog/_archive/bugs/BUG-337-superseded-run-projected-as-pending-hitl.md`
