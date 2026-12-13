---
status: 已修
opened: 2026-12-13
severity: P1
fix: derived-surfaces-refresh
family: derived-view-fidelity
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer7
review_note: reviewer7 changes-required: 746 split out, the deleted suite restored, cluster metadata and 影响面 reconciled, the no-run guards removed with the reverse transition tested; pnpm backlog:prove-red BUG-747 RED then GREEN (BUG-743 carried in the same change)
---

# BUG-747: buildProcessDetail 使用 hitl.some 判断 review_route finalize，用户改选 candidates 并推进后仍将 validated 误标为 skipped

## 症状

在 `reviewed` 阶段 `decision_review` 案件中，用户先记录 `review_route finalize`，随后在同一阶段改选为 `review_route candidates`，创建候选方案并推进至 `candidates`（`state.phase === "candidates"`）。此时调用 `buildProcessDetail(runDir, readState(runDir))`（即 `GET /bizsim/projection?detail=process` 的底层数据）：
- `phases.find(p => p.id === 'candidates')` 返回 `{ state: "current", stage: "active" }`；
- 但 `phases.find(p => p.id === 'validated')` 被错误标为 **`{ state: "skipped", stage: "na" }`**（若案件进一步推进至 `validated`，则 `candidates` 也会受同条旧行影响）。

违反 `openspec/specs/run/protocol/spec.md`（以最新人工决策决定当前路由）与 `openspec/specs/cockpit/ui/spec.md`（Process 阶段轨道必须如实反映当前阶段与路由）。

## 根因

`packages/bizsim-pack/src/cockpit/process.ts` 中的 `phaseStates` 使用 `hitl.some(row => row.type === 'review_route' && row.option === 'finalize')` 判断是否走直接结案路由，而不是取 `hitl` 账本中**最新一条** `review_route` 记录。由于 `bsim decide` 允许在 `reviewed` 阶段追加新的 `review_route` 覆盖旧选项，历史账本中早先的 `finalize` 行会一直触发 `finalized = true`，令处于 `candidates`（非 `validated`）的候选阶段后续轨道被永久误标为 `skipped` / `na`。

- 边界（boundary）：最新 `review_route` 确实为 `finalize` 的案件（或 `quick_review` / `validation` 等不含候选阶段的运行类型）仍须将 `candidates` 和 `validated` 标为 `skipped` / `na`。
- 证伪观察：改按最新一条 `review_route` 决策（当未选择 `finalize` 且案件处于 `candidates`）判定后，`validated` 阶段应表现为 `pending`（而非 `skipped` / `na`）。
- 已查 `openspec/rejected/`：无禁止覆盖 `review_route` 时以最新决策为准的设计。

## 复现

在有效 `reviewed` 阶段 `decision_review` 案件上通过真实 CLI 执行：
1. `bsim decide <run> --type review_route --option finalize --owner human`
2. `bsim decide <run> --type review_route --option candidates --owner human`
3. 写入候选方案 `C1`，执行 `bsim decide <run> --type candidate_selection --option select --candidate C1 --owner human` 与 `bsim advance <run> --to candidates`
4. 调用 `buildProcessDetail(runDir, readState(runDir))`，实测输出：
   `{"actualStatePhase":"candidates","processCandidatesPhase":{"state":"current","stage":"active"},"processValidatedPhase":{"state":"skipped","stage":"na"}}`。

## 本该红的检查

`tests/contracts/cockpit-documents.spec.ts` 仅构造单条 `review_route finalize` 或 `candidates` 静态样本测试 `buildProcessDetail`，从未验证 `DECISIONS.md` 内连续记录 `finalize -> candidates` 后过程轨道各阶段的状态推导。

## 修复编组

- 编组: cluster
- 共同契约: `run/protocol` 与 `cockpit/ui`：只读派生态必须在源变化的那一刻从权威事实重算（路由取账本最新行；详情取实时投影指纹），不得保留历史副本
- 同组: BUG-743-use-studio-and-use-process-stuck-on-no-run-after-case-bind
- 落地顺序: 1/2

## 修好判据

- 永久回归: `tests/contracts/cockpit-documents.spec.ts` :: `buildProcessDetail uses the latest review_route option instead of a historical finalize row when advancing to candidates`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project client -t "latest review_route" tests/contracts/cockpit-documents.spec.ts` -> FAIL `expected 'pending', received 'skipped'`（历史 finalize 行把 validated 标为跳过）
- 后绿: 同一命令 -> 1 passed（candidates 为 current、validated 为 pending；最新路由为 finalize 时仍 skipped）
- 变异: `pnpm backlog:prove-red BUG-747-process-detail-marks-validated-skipped-on-superseded-finalize-route`（反向补丁见下：恢复 `hitl.some(... finalize ...)`）

```diff
diff --git a/packages/bizsim-pack/src/cockpit/process.ts b/packages/bizsim-pack/src/cockpit/process.ts
index 2dd6cbed..c290b9d9 100644
--- a/packages/bizsim-pack/src/cockpit/process.ts
+++ b/packages/bizsim-pack/src/cockpit/process.ts
@@ -391,11 +391,7 @@ function phaseArtifacts(
 
 function phaseStates(state: RunState, hitl: readonly HitlProcessRow[], exhausted = false) {
   const current = (PHASES as readonly string[]).indexOf(state.phase)
-  // The latest recorded route is the route: `bsim decide` lets the human switch
-  // from finalize to candidates in the same phase, and a historical finalize row
-  // must not keep marking the candidate lanes skipped (BUG-747).
-  const route = [...hitl].reverse().find(row => row.type === 'review_route')
-  const finalize = route?.option === 'finalize'
+  const finalize = hitl.some(row => row.type === 'review_route' && row.option === 'finalize')
   const quick = state.run_type === 'quick_review'
   return PHASES.map((id, index) => {
     let value = index < current ? 'done' : (index === current ? 'current' : 'pending')
```

## 修复关联

- 代码: `packages/bizsim-pack/src/cockpit/process.ts`
- 测试: `tests/contracts/cockpit-documents.spec.ts`, `tests/contracts/cockpit-documents.spec.ts`
- 契约: `openspec/specs/run/protocol/spec.md`, `openspec/specs/cockpit/ui/spec.md`
