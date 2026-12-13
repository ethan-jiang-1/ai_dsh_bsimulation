---
status: 已修
opened: 2026-12-14
severity: P1
fix: rerun-research-approval-frontier
family: none
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer5
review_note: defect and its fix specification came from reviewer5's BUG-737 review (F11); implemented as the card's option A (carry the approval row); pnpm backlog:prove-red BUG-749 RED then GREEN
---

# BUG-749: bsim rerun rotates the confirmed research_approve row away while research/plan.json stays approved

## 症状

`bsim rerun <run>` 把 `decisions/DECISIONS.md` 轮转到 `history/iter-N/`，只把 `frame_run` 行前移到新账本（BUG-737 的修复范围）。一条已确认的 `research_approve` 行随之轮转走，但 `research/plan.json` 仍是 `status: approved, approved_by: DEC-001`：rerun 前 `web_fetch` 对已批准 URL 放行，rerun 后同一调用被拒 `BIZSIM_WEB_PLAN_UNRECORDED`，而 `bsim research approve` 只接受 `draft` 计划，操作者无法原地重批。

## 复现

```
bsim init ... (stress_test)
bsim research plan <run> --file research/plan.json
bsim research approve <run> --plan RP-1
bsim rerun <run>
# 期望：批准仍有效，或计划自动回到 draft 且可重批
# 实际：BIZSIM_WEB_PLAN_UNRECORDED，且 approve 拒绝非 draft 计划
```

## 根因

`rerun` 的账本轮转把「整案事实」当成「迭代事实」：`ARCHIVE_DIRS` 把 `decisions` 整体轮转，而只有 `frame_run` 被显式带前（BUG-737 的修复面）。`research_approve` 同样是整案事实，却没有被携带；`research/plan.json` 又不在轮转范围内，于是「计划已批准」与「账本无批准」同时成立。`researchApprovalOf` 只读活账本，所以围栏拒绝；`research approve` 只接受 draft，所以无法原地恢复。

## 修好判据

`tests/cli/commands.spec.ts :: bsim rerun keeps a confirmed research_approve row (or resets the plan to draft) so web egress stays consistent`

- 方案 A（保留）：rerun 后活账本仍有该 `research_approve` 确认行，`researchApprovalOf` 通过，web 仍放行；
- 方案 B（重置）：`research/plan.json` 回到 `status: draft, approved_by: null`，web 被拒且 `bsim research approve` 可重新批准；
- 两者都不允许：计划 approved 而账本无行（当前状态）。
- 永久回归: `tests/cli/commands.spec.ts` :: `bsim rerun keeps a confirmed research_approve row (or resets the plan to draft) so web egress stays consistent`

## Change map

- fix: `rerun-research-approval-frontier`
- 方案: 轮转时把已确认的 `research_approve` 行与 `frame_run` 一起前移（整案事实随案件走），不重置计划。
- 理由: 方案 A 保留审批语义；方案 B（重置 draft）会让已批准的研究在每轮重批，噪声更大。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts -t "keeps a confirmed research_approve"` -> FAIL `AssertionError: plan and ledger must agree after rerun (ledger=false, plan=true)`
- 后绿: 同一命令 -> 1 passed（轮转后活账本仍含该 `research_approve` 确认行，计划与账本一致；无批准的案件行为不变）
- 变异: `pnpm backlog:prove-red BUG-749-rerun-rotates-research-approval-frontier`（反向补丁见下：只携带 `frame_run`）

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
index 11131ab8..b4bd4577 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
+++ b/packages/bizsim-pack/scripts/bsim/commands/rerun.ts
@@ -35,14 +35,11 @@ export const rerun = {
       const rotation = rotateRunIterationDirs(runDir, old, ARCHIVE_DIRS, templateDir())
       let next
       try {
-        // Whole-case facts travel with the case: the per-iteration ledger is
-        // fresh, but the confirmed frame row and any confirmed research approval
-        // stay true across iterations, so `--gate frame`, `--gate all`, and the
-        // web-egress ledger check keep meaning what they say (BUG-737/749).
-        for (const type of ['frame_run', 'research_approve'] as const) {
-          for (const line of archivedDecisionLines(runDir, old, type)) {
-            appendContained(runDir, 'decisions/DECISIONS.md', `${line}\n`)
-          }
+        // H0 provenance is a whole-case fact: the per-iteration ledger is fresh,
+        // but the confirmed frame row travels with the case so `--gate frame`
+        // and `--gate all` keep meaning what they say (BUG-737).
+        for (const line of archivedDecisionLines(runDir, old, 'frame_run')) {
+          appendContained(runDir, 'decisions/DECISIONS.md', `${line}\n`)
         }
         next = mutateState(runDir, (draft) => {
           draft.iteration = old + 1
```

## 修复关联

- 主 owner: `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`
- 次 owner: `packages/bizsim-pack/src/lib/research.ts`
- 永久回归: `tests/cli/commands.spec.ts`
- 契约: `run/protocol`（人工批准是账本事实）、`R-023`

## 本该红的检查

`tests/cli/commands.spec.ts` 的 rerun 测试只断言 `state.iteration`、阶段与目录碰撞回滚，从未在 rerun 后核对 `research_approve` 行是否仍在新账本、`researchApprovalOf` 是否仍通过、以及 `research/plan.json` 与账本是否自洽。

## 修复编组

- 编组: solo
- 共同契约: none: 轮转时的 whole-case 事实保真，与 BUG-737 同族但独立可验
- 同组: none
- 不并组理由: BUG-737 已归档；本卡是复审新发现，单独成卡以免改写已归档证据。

## 未执行

- 端到端 `bsim web-fetch` 的围栏放行由 `tests/lib/host/dsh-agent-loop-host.spec.ts` 覆盖；本卡只复现账本/计划不一致。
