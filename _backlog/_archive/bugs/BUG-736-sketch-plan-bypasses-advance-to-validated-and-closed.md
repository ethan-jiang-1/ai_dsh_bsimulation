---
status: 已修
opened: 2026-12-13
severity: P0
fix: advance-target-phase-plan-level
family: none
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer5
review_note: reviewer5 VERDICT approve; pnpm backlog:prove-red BUG-736-sketch-plan-bypasses-advance-to-validated-and-closed RED then GREEN
---

# BUG-736: bsim advance --to validated / closed 绕过 plan_level: sketch 禁令，薄草图计划可一路推进至 validated 与 closed

## 症状

在 `decision_review` 案件中，候选计划 `candidates/C1/PLAN.md` 声明 `- plan_level: sketch`（仅含 3 张 sketch 表，缺少 `Workstreams` / `Milestones` / `Risks` / `Budget` 等 `draft`/`candidate` 必填章节），并补齐 PEV-C 验证与 `FINAL.md` 后：
- 执行 `bsim advance <run> --to validated` **返回退出码 0**，`state.phase` 推进到 `validated`；
- 紧接着执行 `bsim check <run> --gate plan` 立即报错失败（`PLAN.md plan_level sketch is not accepted at validated; declare draft or candidate`）；
- 记录 `candidate_disposition adopt` 并执行 `bsim advance <run> --to closed` 也**返回退出码 0**，案件直接以薄 `sketch` 计划结案（`state.phase = 'closed'`）。

违反 `openspec/specs/artifacts/candidate-plan/spec.md`（"Every candidate `PLAN.md` SHALL declare `plan_level` (`draft` or `candidate`)... prevent thin prose plans from reaching `validated`"）与 `openspec/specs/run/gates/spec.md`。

## 根因

`packages/bizsim-pack/src/lib/gates/plan.ts` 中的 `checkCandidatePlan` 通过读取磁盘上 `readState(runDir).phase` 判断是否处于 `'validated' || 'closed'` 以禁止 `plan_level: sketch`。然而当 `bsim advance --to validated`（`packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`）执行 `PHASE_GATES.validated`（`packages/bizsim-pack/src/lib/gates/phase-gates.ts`）时，事务尚未提交，`state.phase` 仍为 `'candidates'`，因此 `checkPlan` 放行 `sketch` 计划并把阶段写入 `validated`；而 `PHASE_GATES.closed` 中又未包含 `plan` 门禁，导致 `bsim advance --to closed` 也全程放行。

- 边界（boundary）：`candidates` 阶段本身（包括 `bsim check --gate plan` 在 `candidates` 阶段及 `bsim advance --to candidates`）仍须允许 `plan_level: sketch`；`draft` 与 `candidate` 级别的完整计划推进至 `validated` 和 `closed` 必须继续通过。
- 证伪观察：`checkPlan` 按目标阶段（或 `advance` 传入目标 `toPhase`）评估时，`bsim advance --to validated` 拒绝 `sketch` 计划并保持 `state.phase === 'candidates'`。
- 已查 `openspec/rejected/`：无禁止传入目标阶段评估的条款，属既有 phase-gate 目标阶段错配漏洞。

## 复现

在真实的 `reviewed` 阶段 `decision_review` 案件上通过真实 CLI 执行：
1. `bsim decide <run> --type review_route --option candidates --owner human`
2. 写入 `candidates/C1/PLAN.md`（声明 `- plan_level: sketch`，仅含 `Plan At A Glance`、`Decision Basis`、`Scenario Fit` 3 张表）与 `candidates/set.json`
3. `bsim decide <run> --type candidate_selection --option select --candidate C1 --owner human` && `bsim advance <run> --to candidates`
4. 写入有效 `candidates/C1/pev/c/iter-1/*`（`validation_verdict: pass`）
5. 执行 `bsim advance <run> --to validated` -> **exit 0**，`state.phase = "validated"`；紧接运行 `bsim check <run> --gate plan` -> **exit 1**（`FAIL plan: - PLAN.md plan_level sketch is not accepted at validated; declare draft or candidate`）
6. 记录 `candidate_disposition adopt`、写入 `FINAL.md`，执行 `bsim advance <run> --to closed` -> **exit 0**，`state.phase = "closed"`。

## 本该红的检查

`tests/lib/gates/gates.spec.ts` 等测试仅在人为将 `state.phase` 设为 `'validated'` 后直接调用 `checkPlan`，未通过真实 `bsim advance --to validated` / `--to closed` 命令检验 `PHASE_GATES` 与目标阶段 `plan_level` 约束的端到端一致性。

## 修复编组

- 编组: solo
- 共同契约: none: 一条门禁在其事务内按目标阶段评估
- 同组: none

## 修好判据

- 永久回归: `tests/cli/commands.spec.ts` :: `bsim advance --to validated refuses candidate PLAN.md with plan_level sketch and leaves state at candidates`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node tests/cli/commands.spec.ts -t "plan_level sketch"` -> FAIL `Missing expected exception: a thin sketch plan must not reach validated`
- 后绿: 同一命令 -> 1 passed（sketch 被拒且 phase 仍为 candidates；同候选改声明 draft 后正常推进）
- 变异: `pnpm backlog:prove-red BUG-736-sketch-plan-bypasses-advance-to-validated-and-closed`（反向补丁见下）

```diff
diff --git a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
index 9762f154..8ee76267 100644
--- a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
+++ b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts
@@ -240,8 +240,7 @@ export const advance = {
       ? ['record', ...baseGates]
       : baseGates
     if (gates.length > 0) {
-      // The transition judges the phase it enters, not the one still on disk.
-      const result = runGates(runDir, gates, undefined, { targetPhase: target })
+      const result = runGates(runDir, gates)
       if (!result.ok) {
         const failed = result.parts.filter(part => !part.ok).map(part => part.name).join(',')
         appendCheckLog(runDir, `advance:${target}`, false, `failed ${failed}: ${result.errors.join('; ')}`)
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`
- 测试: `tests/cli/commands.spec.ts`
- 契约: `openspec/specs/artifacts/candidate-plan/spec.md`, `openspec/specs/run/gates/spec.md`
