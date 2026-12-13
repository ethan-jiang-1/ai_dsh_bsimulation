---
status: 修就绪
opened: 2026-12-13
severity: P0
fix: panel-strong-oppose-h1-surfacing
family: none
---

# BUG-738: 专家会审全员 strong_oppose（或 oppose+strong_oppose）时 checkPanel 提前 return，完全跳过 H1 选项强制校验

## 症状

在存在 `strong_oppose` 专家裁决的 `decision_review` 案件中，若将 `panel/PANEL.md` 中的所有 H1 升级选项（`more evidence`、`rerun`、`conditional`）全部删去：
- 当 3 席为 `strong_oppose` + `strong_oppose` + `strong_oppose`（或 2x `oppose` + 1x `strong_oppose`）且 `Consensus:` 写对应一致反对结论时，`bsim check <run> --gate panel` **返回退出码 0（`PASS panel`）**；
- 而混合面板（`support` + `conditional` + `strong_oppose`）在同样缺少 H1 选项时会正确拦截并报 `PANEL has a strong_oppose verdict but surfaces no H1 option (more evidence, rerun, or conditional progression)`。

违反 `openspec/specs/artifacts/expert-panel/spec.md`（"Any `strong_oppose` verdict SHALL surface H1 options for more evidence, rerun, or conditional progression"）与 `openspec/specs/run/gates/spec.md`（"a `strong_oppose` verdict surfaces no H1 option"）。

## 根因

`packages/bizsim-pack/src/lib/gates/panel.ts` 中的 `checkChairConsistency` 先把 `oppose` 与 `strong_oppose` 都归并到 `'oppose'` 桶，随后当所有席位都落在同一桶（`buckets.length === 1`，覆盖全员 `strong_oppose` 或全员 `oppose`/`strong_oppose` 组合）时直接执行 `return`，短路跳过位于其后的 `values.includes('strong_oppose')` H1 选项校验。

- 边界（boundary）：不含任何 `strong_oppose` 的全员一致面板（如全 `support`、全 `conditional` 或全 `oppose`）在未提供 H1 选项时必须继续通过。
- 证伪观察：即使全员意见落入同一个桶（`buckets.length === 1`），只要存在任意 `strong_oppose` 且 `PANEL.md` 未呈现 H1 升级选项，`bsim check --gate panel` 也必须失败。
- 已查 `openspec/rejected/`：无豁免一致反对时 H1 选项的要求。

## 复现

在有效的 `reviewed` 阶段 `decision_review` 案件中去除 `panel/PANEL.md` 内一切 `more evidence`、`evidence`、`rerun`、`conditional` 字样，仅保留固定四项（`Consensus` / `Dissent` / `Conditions` / `Unanswered`），分别更新 `panel/verdicts/*.json` 后运行 `bsim check <run> --gate panel`：
1. `["strong_oppose", "strong_oppose", "strong_oppose"]`（`Consensus: strong_oppose.`）-> **exit 0（`PASS panel`）**；
2. `["oppose", "oppose", "strong_oppose"]`（`Consensus: oppose.`）-> **exit 0（`PASS panel`）**；
3. 对照组 `["support", "conditional", "strong_oppose"]`（`Consensus: mixed.`）-> **exit 1（`FAIL panel - PANEL has a strong_oppose verdict but surfaces no H1 option...`）**。

## 本该红的检查

`tests/lib/gates/gates.spec.ts` / `tests/lib/gates/adversarial-matrix.spec.ts` 仅测试了混合意见面板中的 `strong_oppose`，未覆盖全员 `strong_oppose` 或 `oppose` + `strong_oppose` 归并后触发早退的分支。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/gates.spec.ts` :: `checkPanel rejects unanimous strong_oppose and oppose+strong_oppose panels that omit H1 escalation options`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/gates/panel.ts`
- 测试: `tests/lib/gates/gates.spec.ts`, `tests/lib/gates/adversarial-matrix.spec.ts`
- 契约: `openspec/specs/artifacts/expert-panel/spec.md`, `openspec/specs/run/gates/spec.md`
