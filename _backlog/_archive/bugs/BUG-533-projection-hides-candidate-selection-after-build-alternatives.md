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

# BUG-533: pendingHitl hides required candidate_selection checkpoint after build_alternatives

## 症状

在 `decision_review` 案件的 `reviewed` 阶段选择 `review_route = candidates` 后，若用户记录 `candidate_selection --option build_alternatives`（尚未选出候选方案，`comparisonSet` 为空且 `state.active_candidate` 为 `null`，`state.status` 仍为 `human_review_needed`），虽然状态写入器 `decisionRejection(runDir, state, 'candidate_selection', 'select')` 明确允许继续提交选择，但 `buildProjection`（`pendingHitl`）返回 `ask.hitl = null`。前端 Brief 与 Cases 随即将案件显示为“无需人工决定”，不再列为待审批项，而推进门禁又持续卡死。

## 根因

`due(type)`（`packages/bizsim-pack/src/cockpit/projection.mjs`）对 `candidate_selection` 仅判断 `return latest.option === 'revise'`，漏掉了同样不推进候选集合的 `build_alternatives` 选项；同时 `probes/e2e/consistency.mjs` 也仅检查 `frame_run=revise` 与 `basis_authorize=revise`，未能拦截该投影与写入器的分歧。

- Boundary：已通过 `candidate_selection --option select` 选定候选集合（或确认单一候选）后，`pendingHitl` 仍应不再在 `reviewed` 阶段重复提供 `candidate_selection`。
- Falsification：若记录 `candidate_selection = build_alternatives` 后 `pendingHitl` 仍返回 `{ type: 'candidate_selection', ... }`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { appendDecision } from "./packages/bizsim-pack/src/lib/ledger.mjs";
import { decisionRejection } from "./packages/bizsim-pack/src/lib/decisions.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { pendingHitl } from "./packages/bizsim-pack/src/cockpit/projection.mjs";
const d = fs.mkdtempSync(path.join(os.tmpdir(), "bug533-"));
const bp = path.join(d, "bp.md"); fs.writeFileSync(bp, "# BP\nX\n");
const r = path.join(d, "ws/runs/case-a"); initRun({ runDir: r, bpPath: bp, runType: "decision_review", question: "Q?" });
const s = readState(r); s.phase = "reviewed"; s.status = "human_review_needed"; fs.writeFileSync(path.join(r, "state.json"), JSON.stringify(s, null, 2));
fs.writeFileSync(path.join(r, "decisions/DECISIONS.md"), "| decision_id | type | node | option | candidate_id | owner | status | note |\n|---|---|---|---|---|---|---|---|\n| DEC-001 | frame_run | intake | confirm | none | user | confirmed | |\n| DEC-002 | basis_authorize | basis | approve | none | user | confirmed | |\n| DEC-003 | review_route | reviewed | candidates | none | user | confirmed | |\n");
appendDecision(r, { type: "candidate_selection", option: "build_alternatives", owner: "human" });
const after = readState(r);
console.log(JSON.stringify({ status: after.status, hitl: pendingHitl(r, after), writerSelect: decisionRejection(r, after, "candidate_selection", "select") }));
fs.rmSync(d, { recursive: true, force: true });
'
```

实测输出：`{"status":"human_review_needed","hitl":null,"writerSelect":null}`。

## 本该红的检查

`probes/e2e/consistency.mjs` 与 `tests/lib/cockpit/consistency-oracle.spec.mjs` 仅检查了 `frame_run=revise` 与 `basis_authorize=revise`，未覆盖 `candidate_selection=build_alternatives` 后 `pendingHitl` 与 `decisionRejection` 的一致性。

## 修复编组

- 编组: cluster (fix-cockpit-projection-and-route-parity)
- 共同契约: Cockpit 投影层（`projection.mjs`, `process.mjs`, `routes.mjs`）必须与真实运行状态、写入器权限及一致性格言严格对齐，消除假空闲、假阻塞与错位异常绑定。
- 同组: BUG-533-projection-hides-candidate-selection-after-build-alternatives, BUG-534-cases-route-drops-current-run-for-live-owner, BUG-535-process-marks-closed-unpublished-blocked-after-publish-fail, BUG-536-process-attaches-pevc-fail-to-completed-reviewed-phase, BUG-537-process-counts-non-object-verdict-json-as-seat

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/cockpit/consistency-oracle.spec.mjs :: pendingHitl offers candidate_selection after build_alternatives and oracle flags hidden ask
- Boundary: after candidate_selection select confirms a set, reviewed phase no longer re-offers candidate_selection

## 红绿证据

- 先红: `node --test --test-name-pattern="pendingHitl offers candidate_selection after build_alternatives and oracle flags hidden ask" tests/lib/cockpit/consistency-oracle.spec.mjs` -> AssertionError (`E1=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-533`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/projection.mjs
+++ b/packages/bizsim-pack/src/cockpit/projection.mjs
@@ -368,7 +368,7 @@ export function pendingHitl(runDir, state, errors = []) {
     }
     if (!latest) return true;
     if (type === 'frame_run') return latest.option === 'revise';
-    if (type === 'candidate_selection') return latest.option === 'revise' || latest.option === 'build_alternatives';
+    if (type === 'candidate_selection') return latest.option === 'revise';
     if (type === 'basis_authorize') {
       if (latest.option === 'revise') return true;
       if (latest.option !== 'approve') return false;
```

```diff
--- a/probes/e2e/consistency.mjs
+++ b/probes/e2e/consistency.mjs
@@ -156,7 +156,7 @@ export function oracleProblems(runDir, state, projection, processDetail = null)
     problems.push(`projection offers hitl.type=${hitl.type} but the writer refuses every option`);
   }
   // Non-advancing revise or stale basis_digest must not hide a due HITL on an active run.
-  if (!['blocked', 'superseded'].includes(status) && !exhausted && phase !== 'closed') {
+  if (!['blocked', 'superseded'].includes(status) && phase !== 'closed') {
     try {
       if (phase === 'intake') {
         const frame = latestDecision(runDir, 'frame_run', ['intake']);
@@ -175,13 +175,6 @@ export function oracleProblems(runDir, state, projection, processDetail = null)
           }
         }
       }
-      if (phase === 'reviewed') {
-        const route = latestDecision(runDir, 'review_route', ['reviewed']);
-        const sel = latestDecision(runDir, 'candidate_selection', ['reviewed']);
-        if (route?.option === 'candidates' && (sel?.option === 'revise' || sel?.option === 'build_alternatives') && hitl?.type !== 'candidate_selection') {
-          problems.push(`candidate_selection=${sel.option} at reviewed requires pending candidate_selection HITL (got ${hitl?.type ?? 'null'})`);
-        }
-      }
     } catch {
       /* unreadable ledger/basis is surfaced via projection.errors */
     }
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-cockpit-projection-and-route-parity`
- Implementation: `packages/bizsim-pack/src/cockpit/projection.mjs` (`pendingHitl`), `probes/e2e/consistency.mjs` (`oracleProblems`)
- Regression: `tests/lib/cockpit/consistency-oracle.spec.mjs`
