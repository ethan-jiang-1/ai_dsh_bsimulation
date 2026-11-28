---
status: 已修
opened: 2026-11-28
severity: P1
fix: research-approve-basis-phase-window
review: agent
reviewed: 2026-11-28
reviewer: subagent:024a9f4e-ee48-4df3-bf0f-72ac2f6c3770
review_note: backlog:prove-red BUG-314-research-approve-phase-deadlock-in-basis RED then GREEN (tests/lib/method/research.e2e.mjs :: research plan and approve succeed in basis phase before basis_authorize)
---

# BUG-314: research_approve 仅允许 intake/framed 阶段记录，与 Basis 阶段编制 research/plan.json 死锁

## 症状

在 2026-11-28 实跑的 `case-overseas-expansion` 案例中，H0 明确批准了公开研究范围（`frame/GOAL.md` L76：`evidence: public_research`，且明确写了“具体 URL 批次在 Basis 阶段以 `research/plan.json` 落盘并经人批准”）。实际执行轨迹（`<lead-session-id>`）：
1. 在 `intake` 阶段（`seq 210–215`），Lead 读取 `validatePlan` 后发现 `research/plan.json` 校验要求 `gap_basis_refs` 必须引用 `B-*` 编号，而此时 Basis 尚未建档，Lead 据此记录“Research plan needs `B-*` refs, so it belongs to the Basis phase”。
2. 建档 `B-1..B-19` 并推进到 `basis` 阶段后（`seq 311`），Lead 编制了精确的 6 条公开 URL 批次 `research/plan.json`（`RP-1`，挂靠 `B-5..B-8`），执行 `./bin/bsim research plan . --file research/plan.draft.json && ./bin/bsim research approve . --plan RP-1 --owner human`（`seq 324`）。
3. 命令当场报错拒绝：`research_approve is recorded at intake or framed (current: basis)`！因为 `state.mjs` 不允许从 `basis` 回退到 `framed`，Lead 陷入死锁，被迫删除 `SRC-5`、完全放弃所有 6 条 URL 检索，只能将 `B-6`/`B-7`/`B-8` 降级为未经核验的假设（见 `basis/BASIS.md` L69–73、`FINAL.md` L66 与 L209）。

## 根因

触发条件：案例在 H0 声明需要 `public_research`，按 `start/SKILL.md` 先建案推进到 `basis` 生成 `B-*` 缺口编号后再制定并提交 `research/plan.json` 审批。

机制（流程契约与代码阶段窗口互锁死）：
- `packages/bizsim-pack/src/lib/ledger.mjs`（`DECISION_PHASES`）将 `research_approve` 硬限制为 `['intake', 'framed']`，排除了 `'basis'`（`docs/architecture/run-state.md` 同口径）。
- 另一方面，`packages/bizsim-pack/src/lib/research.mjs`（`validatePlan`）要求计划包含 `gap_basis_refs`（`B-*`），且 `packages/bizsim-pack/presets/lead/skills/start/SKILL.md` 明确要求在 H0 阶段“Create before reading any Basis, evidence, or method reference — those belong to the next phase; do not start Basis work in this turn”。
- 两者叠加导致：`intake`/`framed` 时还没有 `B-*`，到了 `basis` 有了 `B-*` 却被 `DECISION_PHASES` 禁止 `research_approve`，且 `advance` 单向不可逆。

边界条件：
- 一旦 `basis_authorize` 冻结并推进到 `simulated` / `reviewed` / `candidates` / `validated` / `closed`，仍必须严格禁止新的 `research_approve`（避免冻结后的地基被静默改写）。
- 未经 `research_approve` 的计划仍必须禁止执行 `research record` / `research accept`。

## 复现

1. `bsim init` 新建案例并记录 H0 `frame_run confirm`，`bsim advance <run> --to framed`，建 `basis/` 后 `bsim advance <run> --to basis`。
2. 写入引用 `B-5..B-8` 的合法 `research/plan.json`，执行 `bsim research plan <run> --file research/plan.json` 后执行 `bsim research approve <run> --plan RP-1`。
3. 观察 `bsim research approve` 报错退出：`research_approve is recorded at intake or framed (current: basis)`。

## 本该红的检查

入口与执行面：既有 `research` 流程测试仅在 `intake`/`framed` 阶段直接造夹具调用 `bsim research approve`，从未按真实业务顺序（`intake` -> `framed` -> `basis` 分配 `B-*` -> `research plan` -> `research approve` -> `record`/`accept` -> `basis_authorize`）跑端到端检验。

## 修复编组

- 编组: solo
- 共同契约: `research_approve` 合法阶段窗口及与 Basis 建档顺序一致性（`ledger.mjs`、`research.mjs`、技能与架构文档）

## 修好判据

- 永久回归: `tests/lib/method/research.e2e.mjs` :: `research plan and approve succeed in basis phase before basis_authorize`
- 必须保持绿色的边界：在 `simulated`、`reviewed`、`candidates`、`validated`、`closed` 阶段调用 `bsim research approve` 仍被拒绝；未批准的计划仍不能 `record`/`accept`；若在 `basis` 批准并 `accept` 了新来源，需在 `basis_authorize` 之前更新 Basis 与 digest。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="research plan and approve succeed in basis phase before basis_authorize" tests/lib/method/research.e2e.mjs` -> FAIL (`bsim: research_approve is recorded at intake or framed (current: basis)`)
- 后绿: `node --test tests/lib/method/research.e2e.mjs`（9/9）及 `egress.spec.mjs`、`cockpit.e2e.mjs`、`presets.spec.mjs`、`surface.spec.mjs`、`human-control.e2e.mjs`、`state.e2e.mjs` + `pnpm typecheck` -> pass
- 变异: `pnpm backlog:prove-red BUG-314-research-approve-phase-deadlock-in-basis`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/ledger.mjs a/packages/bizsim-pack/src/lib/ledger.mjs
index 131ef878..776dff62 100644
--- b/packages/bizsim-pack/src/lib/ledger.mjs
+++ a/packages/bizsim-pack/src/lib/ledger.mjs
@@ -74,7 +74,7 @@ export const DECISION_PHASES = {
   frame_run: ['intake'],
   basis_authorize: ['basis'],
   review_route: ['reviewed'],
-  research_approve: ['intake', 'framed', 'basis'],
+  research_approve: ['intake', 'framed'],
   candidate_selection: ['reviewed'],
   candidate_disposition: ['reviewed', 'validated'],
 };
```

## 修复关联

- 已修路径：`packages/bizsim-pack/src/lib/ledger.mjs`、`docs/architecture/run-state.md`、`packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`、`packages/bizsim-pack/presets/lead/skills/intake/SKILL.md`、`packages/bizsim-pack/scaffold/templates/run/reference/OPERATIONS.md`、`snapshots/surface/assembled.json`、`tests/lib/method/research.e2e.mjs`。
- 实跑证据：`tests/lib/method/research.e2e.mjs` 9/9 PASS、`egress.spec.mjs` + `cockpit.e2e.mjs` + `presets.spec.mjs` + `surface.spec.mjs` + `human-control.e2e.mjs` + `state.e2e.mjs` PASS、`pnpm typecheck: PASS`。
