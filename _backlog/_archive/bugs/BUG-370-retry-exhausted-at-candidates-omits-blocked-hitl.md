---
status: 已修
opened: 2026-12-03
severity: P2
fix: projection-reader-single-owner
review: agent
reviewed: 2026-12-02
reviewer: subagent:863d0902-ff6d-4984-af8b-b0f05174ab30
review_note: independent review PASS; backlog:prove-red BUG-370 RED then GREEN
---

# BUG-370: Retry exhaustion at phase=candidates returns ask.hitl=null and shows In Progress / No action needed

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）。

## 症状

在 `run_type=decision_review, phase=candidates, status=draft_by_agent, comparison_round=1` 且 `candidates/C1/pev/c/iter-{1,2,3}/VALIDATE.md` 全部为 `validation_verdict: fail` 的案件上：
- 权威 CLI 确认真实运行必然停在 `phase=candidates`：`bsim advance --to validated` 返回 **rc=2**（`gates failed [pev]: candidates/C1/pev/c/iter-3 validation_verdict is fail, not pass`）；`CURRENT.md` 与 `bsim status` 显示 `The candidate route is terminal-blocked (retry cap exhausted): record no H2 or FINAL; hand off to human review or start a new case.`。
- 投影内部自相矛盾：
  - `projection.process.refusals` 包含 `retry cap exhausted: the candidate route is terminal-blocked...`
  - `detail=process` 的 `candidates` 阶段：`state: "blocked", stage: "blocked"`（同时 `summary` 仍为 `candidatesDone`，`exception` 为 `gate` 而非 `blocked`）
  - **但 `projection.ask.hitl = null`、`/bizsim/cases` 的 `pending = null`！**
- 真实 Chrome DOM：Cases 页将其归入「**进行中**」（无阻塞标签），Brief 预览显示 **`下一步: 无需你操作`**（对照 `validated` 阶段同条件案件正确显示「已阻塞，待人工复核」）。

预期行为出处：`openspec/specs/cockpit/projection/spec.md`（投影对终态阻塞案件的一致性要求）。

## 根因

- **trigger**：`decision_review` 案件在 `phase=candidates`（PEV-C 门禁拦截无法进入 `validated` 的真实停留阶段）上比较集某成员达到 3 次 `validation_verdict: fail` 触发重试耗尽。
- **mechanism**：`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl` 仅在 `phase === 'reviewed' || phase === 'validated'` 返回 `type: 'blocked'`，漏了 `phase === 'candidates'`，使 `ask.hitl` 退回 `null`；同时 `packages/bizsim-pack/src/cockpit/process.mjs::summaryOf` 把 `candidates` 的 `blocked` 态落入默认 `candidatesDone`，且 `exceptionOf` 仅判 `state.status === 'blocked'` 而未判 `exhausted`，使异常降为 `gate`。
- **owner**：`packages/bizsim-pack/src/cockpit/projection.mjs::pendingHitl`、`packages/bizsim-pack/src/cockpit/process.mjs`（`summaryOf`、`exceptionOf`）及双语词典 `dictionaries-{zh,en}.mjs`。
- **boundary**：未耗尽重试上限的 `phase=candidates` 案件仍返回 `ask.hitl: null` 且 `summary: candidatesDone`/`stage: active`。
- **falsifier**：反向补丁撤回 `pendingHitl` 对 `phase === 'candidates'` 的 `exhausted` 判断与 `process.mjs` 的 `blocked` summary/exception，回归立刻变红。

## 复现

```sh
node --test --test-name-pattern="retry exhaustion at phase=candidates projects blocked hitl and blocked process summary/exception" tests/lib/cockpit/cockpit-blocked.spec.mjs
```

## 本该红的检查

- **space**：既有重试耗尽投影测试只构造了 `phase=validated` 夹具，未覆盖由真实 PEV-C 门禁停留在 `phase=candidates` 的耗尽态。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-369-review-route-stop-offers-unacceptable-h2
- 同组: BUG-369-review-route-stop-offers-unacceptable-h2, BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl, BUG-371-pev-projection-reports-pass-while-pev-gate-fails, BUG-373-process-projection-marks-superseded-as-active, BUG-374-non-advancing-or-stale-decision-hides-pending-hitl, BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev, BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json
- 不并组: BUG-357 (archived in `navigation-decision-authority`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-blocked.spec.mjs :: retry exhaustion at phase=candidates projects blocked hitl and blocked process summary/exception
- 边界保持绿：正常未耗尽的 `phase=candidates` 案件与 `phase=validated` 耗尽回归保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="retry exhaustion at phase=candidates projects blocked hitl and blocked process summary/exception" tests/lib/cockpit/cockpit-blocked.spec.mjs` -> FAIL (`AssertionError: exhausted candidates run must project blocked hitl (actual: undefined, expected: 'blocked')`)
- 后绿: 同一命令 -> pass (1/1); cockpit/client/consistency 套件 162/162 pass
- 变异: `pnpm backlog:prove-red BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -311,8 +311,8 @@ export function pendingHitl(runDir, state, errors = []) {
       reason: exhausted ? retryCap : 'run is blocked: record block_disposition resume to continue',
     };
   }
-  // An exhausted candidate route must never look like a pending H2 or silent in-progress work.
-  if (exhausted && (phase === 'reviewed' || phase === 'candidates' || phase === 'validated')) {
+  // An exhausted candidate route must never look like a pending H2.
+  if (exhausted && (phase === 'reviewed' || phase === 'validated')) {
     return { type: 'blocked', phase, options: '', reason: retryCap };
   }
   const noteArtifactError = (error) => {
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -351,11 +351,9 @@ function summaryOf(phase, context) {
         ? null
         : phase.state === 'skipped'
           ? { key: 'candidatesSkipped' }
-          : phase.state === 'blocked'
-            ? { key: 'candidatesBlocked' }
-            : phase.state === 'pending'
-              ? { key: 'candidatesPending' }
-              : { key: 'candidatesDone' };
+          : phase.state === 'pending'
+            ? { key: 'candidatesPending' }
+            : { key: 'candidatesDone' };
     case 'validated':
       return phase.state === 'n/a'
         ? null
@@ -371,11 +369,11 @@ function summaryOf(phase, context) {
   }
 }
 
-function exceptionOf(phase, state, pev, exhausted = false) {
+function exceptionOf(phase, state, pev) {
   if (phase.id === 'reviewed' && pev && pev.verdict === 'fail') {
     return { key: 'validation', params: { iteration: pev.iteration } };
   }
-  if ((state.status === 'blocked' || exhausted) && phase.state === 'blocked') return { key: 'blocked' };
+  if (state.status === 'blocked' && phase.state === 'blocked') return { key: 'blocked' };
   if (phase.stage === 'blocked') return { key: 'gate' };
   return null;
 }
```

## 修复关联

- 修复 change：`projection-reader-single-owner`
- 落地系统路径：`packages/bizsim-pack/src/cockpit/projection.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/client/dictionaries-zh.mjs`、`packages/bizsim-pack/src/client/dictionaries-en.mjs`、`packages/bizsim-pack/client/client.js`
- 回归测试：`tests/lib/cockpit/cockpit-blocked.spec.mjs`
- 删掉了哪份事实副本或调用者义务：把 `candidates` 阶段重试耗尽纳入 `pendingHitl` 与 `process.mjs` 的 `blocked` 摘要/异常派生，消除 `ask.hitl=null` 与 `candidatesDone/gate` 误报。
