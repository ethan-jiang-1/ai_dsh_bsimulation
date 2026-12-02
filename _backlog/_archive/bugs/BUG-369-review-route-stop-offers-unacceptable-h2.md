---
status: 已修
opened: 2026-12-03
severity: P2
fix: projection-reader-single-owner
review: agent
reviewed: 2026-12-03
reviewer: subagent:863d0902-ff6d-4984-af8b-b0f05174ab30
review_note: independent review PASS; backlog:prove-red BUG-369 RED then GREEN
---

# BUG-369: review_route=stop still projects pending H2 (candidate_disposition) contradicting refusals and CLI rejection

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C1（`runtime/explore/c1-r2-2026-12-02/`）。

## 症状

在 `run_type=decision_review, phase=reviewed, status=human_review_needed, active_candidate=null` 且账本已落 `DEC-003 | review_route | reviewed | stop | none | user | confirmed`（`CURRENT.md` 显示 `Stopped at H1; no further action.`）的案件上：
- `/bizsim/projection?run=...` 同一响应内自相矛盾：
  - `ask.hitl = {"type":"candidate_disposition","phase":"reviewed","options":"adopt|revise|alternative|reject"}`
  - `process.refusals = ["review_route: stop"]`
- `/bizsim/cases` 返回 `pending = "candidate_disposition"`。
- 真实 Chrome DOM：Cases 页归入「待你决定」组；`CaseDetailPane` 渲染 `采纳决定 待你审查反方分歧并拍板` 与 `下一步: 待你决定：采纳决定`。
- 唯一写者 CLI `bsim decide --type candidate_disposition --option <adopt|revise|alternative|reject>` **全部 4 个选项被拒（rc=2）**：`bsim: candidate_disposition requires an active candidate unless H1 finalize is recorded`。
- 同源变体：`quick_review` + `review_route=stop` 同样同时返回 `ask.hitl.type=candidate_disposition` 与 `process.refusals=["review_route: stop"]`（且 writer 对 `quick_review` 在 `stop` 后未阻止记录 H2）。

预期行为出处：`openspec/specs/cockpit/projection/spec.md`（"The projection SHALL offer a pending decision (`ask.hitl`) only when the state writer would accept at least one option of that type at the run's current phase and status"）；`openspec/specs/run/protocol/spec.md`（"`stop` SHALL leave the run at `reviewed`; missing routes SHALL block `candidates` and `closed`, and closing SHALL require a non-`stop` route."）。

## 根因

- **trigger**：`phase=reviewed` 上账本已记录 `review_route=stop`（`decision_review` 或 `quick_review`）后调用 `bsim decide --type candidate_disposition` 或读取 `/bizsim/projection`、`/bizsim/cases`。
- **mechanism**：`packages/bizsim-pack/src/lib/decisions.mjs::dispositionPhaseRejection` 仅在 `run_type === 'decision_review' && route === 'candidates' && phase !== 'validated'` 时拒绝 `candidate_disposition`，漏判 `route === 'stop'`，导致写者对 `quick_review` 放行 H2，且 `projection.mjs::pendingHitl` 通过 `decisionRejection` 仍认为 `candidate_disposition` 可接受而同时返回 `ask.hitl.type = 'candidate_disposition'` 与 `process.refusals = ['review_route: stop']`。
- **owner**：`packages/bizsim-pack/src/lib/decisions.mjs::dispositionPhaseRejection`（`route === 'stop'` 对所有 `run_type` 一律拒绝 `candidate_disposition`）。
- **boundary**：`review_route=finalize` 在 `reviewed` 与 `review_route=candidates` 在 `validated` 仍正常接受并投影 `candidate_disposition`。
- **falsifier**：反向补丁撤回 `dispositionPhaseRejection` 的 `route === 'stop'` 拒绝分支，回归中 `decisionRejection` 与 `pendingHitl` 立刻对 `review_route=stop` 放行并投影 `candidate_disposition` 变红。

## 复现

```sh
node --test --test-name-pattern="review_route=stop refuses candidate_disposition in both writer and projection" tests/lib/cockpit/cockpit-blocked.spec.mjs
```

## 本该红的检查

- **space**：`projection-decision-authority`（BUG-353）仅覆盖 `review_route=candidates`，未覆盖 `review_route=stop`；`probes/e2e/consistency.mjs` 与 `projection.mjs` 共用同一份不完整的 `decisionRejection()` 导致同步失明。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit readers (`projection.mjs`, `process.mjs`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/cases.mjs`) and the consistency oracle (`probes/e2e/consistency.mjs`) derive pending HITL, terminal states, PEV/panel reliability, and grouping from single-owner writer/gate truth (`cockpit/projection::The pending decision a projection reports is one the writer accepts`)
- 同组: BUG-369-review-route-stop-offers-unacceptable-h2, BUG-370-retry-exhausted-at-candidates-omits-blocked-hitl, BUG-371-pev-projection-reports-pass-while-pev-gate-fails, BUG-373-process-projection-marks-superseded-as-active, BUG-374-non-advancing-or-stale-decision-hides-pending-hitl, BUG-375-consistency-probe-still-misses-stop-exhausted-and-pev, BUG-377-projection-panel-reliability-ok-on-corrupt-verdict-json
- 不并组: BUG-357 (navigation compass reader archived separately in `navigation-decision-authority`)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-blocked.spec.mjs :: review_route=stop refuses candidate_disposition in both writer and projection
- 边界保持绿：`review_route=finalize` 在 `reviewed` 与 `candidates` 在 `validated` 仍正常提供 H2。

## 红绿证据

- 先红: `node --test --test-name-pattern="review_route=stop refuses candidate_disposition in both writer and projection" tests/lib/cockpit/cockpit-blocked.spec.mjs` -> FAIL (`AssertionError: decision_review: writer must refuse candidate_disposition adopt on review_route=stop`)
- 后绿: 同一命令 -> pass (1/1); cockpit/client/consistency 套件 162/162 pass
- 变异: `pnpm backlog:prove-red BUG-369-review-route-stop-offers-unacceptable-h2`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/decisions.mjs
+++ b/packages/bizsim-pack/src/lib/decisions.mjs
@@ -166,14 +166,11 @@ export const DECISION_PHASES = {
  * as decided.
  */
 function dispositionPhaseRejection(runDir, state, type, explicitRoute) {
-  if (type !== 'candidate_disposition') return null;
+  if (type !== 'candidate_disposition' || state.run_type !== 'decision_review') return null;
   const route = explicitRoute !== undefined
     ? explicitRoute
     : (runDir ? latestDecision(runDir, 'review_route', ['reviewed', 'validated', 'closed'])?.option ?? null : null);
-  if (route === 'stop') {
-    return 'review_route is stop; no candidate_disposition can be recorded';
-  }
-  if (state.run_type === 'decision_review' && route === 'candidates' && state.phase !== 'validated') {
+  if (route === 'candidates' && state.phase !== 'validated') {
     return `candidate_disposition on the candidates route is recorded at validated (current: ${state.phase})`;
   }
   return null;
```

## 修复关联

- 修复 change：`projection-reader-single-owner`
- 落地系统路径：`packages/bizsim-pack/src/lib/decisions.mjs`
- 回归测试：`tests/lib/cockpit/cockpit-blocked.spec.mjs`
- 删掉了哪份事实副本或调用者义务：在唯一决策接受谓词 `decisions.mjs::dispositionPhaseRejection` 中统一拒绝 `review_route=stop` 下的 `candidate_disposition`，使写者与投影同步收口。
