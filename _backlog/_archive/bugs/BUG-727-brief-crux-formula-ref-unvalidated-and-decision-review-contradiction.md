---
status: 已修
opened: 2026-12-13
severity: P1
fix: multi-period-cashflow-contract-hardening
family: multi-period-cashflow-contract-hardening
review: agent
reviewed: 2026-12-13
reviewer: subagent:5aaae149-0335-4cf3-b85c-6abdeb5fa60c
review_note: backlog:prove-red BUG-727-brief-crux-formula-ref-unvalidated-and-decision-review-contradiction RED then GREEN
---

# BUG-727: validateBrief accepts fabricated crux[].formula_ref strings and rejects decision_review verified cruxes using formula_ref without refs

## 症状

在校验 `assessment/DECISION.json` 的 `crux[]` 条目时存在正反两面缺陷：
1. **伪造 `formula_ref` 静默放过**：传入虚构/未注册的 `formula_ref`（例如 `"cf.hallucinated.v99"`）时，`validateBrief` 返回 `errors: []`，且 `bsim check --gate brief` 对 `crux[0]` 零报错；
2. **`decision_review` 自相矛盾拒止**：传入已注册的合法公式引用（如 `"cf.min_cash.v1"`）搭配 `status: 'verified'` 与 `refs: []` 时，在 `quick_review` 下通过，但在 `decision_review` 下却报错退出：`crux[0].refs: a decision_review crux needs refs or owner+route`——尽管同一函数前段规则已明确 `verified` 允许 `hasRefs || hasFormula`。

这违反：
- `openspec/specs/artifacts/scenarios/spec.md` §"Multi-period cashflow method computes deterministic trajectories and validates accounting conservation"（"`DECISION.json` crux validation accepts `cf.*.v1` references"）与闭集公式注册表要求（`calc.*.v1` / `cf.*.v1`）；
- `CHARTER.md` §3 & `openspec/rejected/artifacts.md` (`R-032`：不接受未注册/自由文本伪造公式引用)。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：Agent 在 `assessment/DECISION.json` 的 `crux[]` 写了拼写错误或伪造的 `formula_ref`，或在 `decision_review` 案件里仅用合法 `formula_ref`（`refs: []`）佐证 `verified` 核心命题。
2. Mechanism：`packages/bizsim-pack/src/lib/brief-core.ts` 中的 `validateCrux` 对 `item.formula_ref` 仅检测 `!text(item.formula_ref)`（任意非空字符串即判为 `hasFormula = true`），未比对已注册公式闭集（`SHARED_FORMULAS` / `CASHFLOW_FORMULA_IDS` / `listSharedSimulationMethods`）；随后的 `decision_review` 条件分支要求 `hasRefs || (hasOwner && hasRoute)`，却漏写了 `|| (verified && hasFormula)`（与前半段 `verified` 允许 `hasRefs || hasFormula` 冲突）。
3. Boundary：所有已注册的 `calc.*.v1`（`what-if`）与 `cf.*.v1`（`multi-period-cashflow`）公式 ID 在 `quick_review` / `stress_test` / `decision_review` 中均应校验通过；`status !== 'verified'` 时若缺 `refs` 仍需 `owner + route`（`decision_review`）；`refs` 中的 `B-*`/`SRC-*` 解析与未授权拒绝规则维持不变。
4. Falsifier：若 `validateCrux` 用注册方法公式闭集校验非空 `formula_ref` 并统一 `decision_review` 规则（需清楚确立 `formula_ref` 是否可单独满足或需同带 `B-*` 输入锚点，消除前后行自相矛盾），则 `"cf.hallucinated.v99"` 会立即报错，且 `verified + formula_ref` 在 `quick_review` 与 `decision_review` 行为一致。

## 复现

使用 `validateBrief` 与打包 CLI `packages/bizsim-pack/scripts/bsim/cli.mjs`：
1. 在 `decision_review` 模式的 `multi-period-cashflow` 案件中构造 `DECISION.json` 的 `crux[0]`: `{ id: 'CX-1', status: 'verified', formula_ref: 'cf.hallucinated.v99', refs: ['B-001'] }`；
2. 再构造 `{ id: 'CX-1', status: 'verified', formula_ref: 'cf.min_cash.v1', refs: [] }`；
3. 分别执行 `validateBrief(brief, { runType: 'decision_review', state })` 与 `node packages/bizsim-pack/scripts/bsim/cli.mjs check <runDir> --gate brief`。

实测观测输出（2026-12-13 验证）：
```text
[PROBE 6 - Brief crux formula_ref] {
  bogusFormulaErrors: [],
  formulaOnlyDecisionReviewErrors: [ 'crux[0].refs: a decision_review crux needs refs or owner+route' ]
}
```
（CLI `bsim check --gate brief` 对 `cf.hallucinated.v99` 同样未报任何 `crux[0]` 错误；对 `cf.min_cash.v1` + `refs: []` 在 `decision_review` 下报 `crux[0].refs: a decision_review crux needs refs or owner+route`。）

## 本该红的检查

`tests/lib/method/multi-period-cashflow.spec.ts` 只测了 `runType: 'quick_review'` 下同时携带 `formula_ref: 'cf.min_cash.v1'` 和 `refs: ['B-001', 'B-002']` 的正例，未包含未注册 `formula_ref` 负例及 `decision_review` 下纯 `formula_ref` 边界。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-724
- 同组: BUG-724
- 不并组: BUG-721/722/723/726 (already fixed in Change 1: host-typed-tools-and-calc-hardening)

## 修好判据

- 永久回归: tests/lib/method/multi-period-cashflow.spec.ts :: validateBrief rejects unregistered crux formula_ref values and applies consistent verified formula_ref rules across run types
- 边界要求：`calc.*.v1` 与 `cf.*.v1` 合法引用继续全部放行，已有的 `BASIS`/`FINAL` 溯源与 `R-032` 约束不变。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "validateBrief rejects unregistered crux formula_ref values and applies consistent verified formula_ref rules across run types" tests/lib/method/multi-period-cashflow.spec.ts` -> failed: `unregistered formula_ref must be rejected`
- 后绿: 同一命令 -> pass (`tests/lib/gates/brief.e2e.ts` also aligned with modified `artifacts/decision-brief` spec)
- 变异: `pnpm backlog:prove-red BUG-727-brief-crux-formula-ref-unvalidated-and-decision-review-contradiction`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/brief-core.ts
+++ b/packages/bizsim-pack/src/lib/brief-core.ts
@@ -223,11 +223,7 @@
       } else {
         const trimmedRef = rawFormulaRef.trim()
         if (trimmedRef !== '') {
-          if (!isRegisteredFormulaId(trimmedRef)) {
-            fail(`${where}.formula_ref`, 'must be a registered closed formula ID')
-          } else {
-            hasValidFormula = true
-          }
+          hasValidFormula = true
         }
       }
     }
```

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts`
- `packages/bizsim-pack/src/shared/methods/registry.ts`
- `tests/lib/method/multi-period-cashflow.spec.ts`
- `openspec/specs/artifacts/scenarios/spec.md`
- `openspec/rejected/artifacts.md`
