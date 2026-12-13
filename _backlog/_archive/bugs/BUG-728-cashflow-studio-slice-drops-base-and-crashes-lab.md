---
status: 已修
opened: 2026-12-13
severity: P1
fix: multi-period-cashflow-contract-hardening
family: multi-period-cashflow-contract-hardening
review: agent
reviewed: 2026-12-13
reviewer: subagent:5aaae149-0335-4cf3-b85c-6abdeb5fa60c
review_note: backlog:prove-red BUG-728-cashflow-studio-slice-drops-base-and-crashes-lab RED then GREEN
---

# BUG-728: buildCashflowStudioModel drops "base" strategy when slicing >8 strategies, crashing Cockpit CashflowLab

## 症状

当一个 `multi-period-cashflow` 案件的 `scenarios/timeseries.json` 定义了 9 条以上策略且 `"base"` 策略位于索引 8 及以后（完全合法，可通过 `bsim calc` 与 `bsim check --gate scenario`）时，`buildStudioDetail` 导出的 `model.cashflow.strategies` 仅包含前 8 条备选策略、丢失了必需的 `"base"` 策略，导致前端 `CashflowLab` 调用 `evaluateCashflowModel` 时直接抛出异常 `scenarios/timeseries.json strategies must include a "base" strategy`，整块实验室退化成红色错误横幅、无法渲染图表、汇总表或滑动条。

这违反 `openspec/specs/cockpit/projection/spec.md`（有界投影不得破坏契约有效性）与 `openspec/specs/cockpit/ui/spec.md` §"Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS"。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：多策略现金流模型含有 `> 8` 条对比策略，且 `"base"` 并非排列在数组前 8 位。
2. Mechanism：`packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts` 中的 `buildCashflowStudioModel` 对全量 `evaluated.strategies` 直接调用 `.slice(0, STUDIO_STRATEGY_CAP)`（截断上限 8）做投影裁剪，却未确保 `"base"` 必须优先保留在切片中；而共享纯计算器 `evaluateCashflowModel`（被 `CashflowLab` 在每次渲染与拨动滑块时调用）强制要求输入策略集合必须包含 `"base"`。
3. Boundary：最多 8 条的策略投影上界 `STUDIO_STRATEGY_CAP` 与按原始相对序展示其余前 7 条策略的特性保持不变；`<= 8` 条策略时零行为变化；遵守 `R-037`（仅修正后端有界投影，不在客户端新增文件或绕过共享模型校验）。
4. Falsifier：若 `buildCashflowStudioModel` 在截断到 `STUDIO_STRATEGY_CAP` 前先确保提取 `"base"` 策略（保留 `"base"` 再顺位填充其余策略至上限 8），则 `"base"` 位于索引 8 的 9 策略案件在 `CashflowLab` 中可正常渲染和交互试算而不报错。

## 复现

使用打包 CLI `packages/bizsim-pack/scripts/bsim/cli.mjs` 与 `buildStudioDetail` / `evaluateCashflowModel`：
1. 在 `multi-period-cashflow` 案件的 `scenarios/timeseries.json` 中写入 `alt-1` .. `alt-8` 共 8 条策略后再追加 `base`（第 9 条），同步列出在 `scenarios/SCENARIOS.md` `Scenario Matrix`；
2. 运行 `bsim calc <runDir>`、`bsim check <runDir> --gate scenario`，再调用 `buildStudioDetail(runDir)` 与 `CashflowLab` 所依赖的 `evaluateCashflowModel`。

实测观测输出（2026-12-13 验证）：
```text
[PROBE 8 - 9 strategies with base at index 8] {
  calcStatus: 0,
  scenarioGateStatus: 0,
  studioStrategyIds: [
    'alt-1', 'alt-2',
    'alt-3', 'alt-4',
    'alt-5', 'alt-6',
    'alt-7', 'alt-8'
  ],
  studioErrors: [],
  cashflowLabEvalCrash: 'scenarios/timeseries.json strategies must include a "base" strategy'
}
```

## 本该红的检查

`tests/lib/method/multi-period-cashflow.spec.ts` 与 `tests/contracts/cockpit-studio.spec.ts` 仅使用 2 条策略且把 `"base"` 放在索引 0，未测试超过 `STUDIO_STRATEGY_CAP`（8）且 `"base"` 在后面的场景。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-724
- 同组: BUG-724
- 不并组: BUG-721/722/723/726 (already fixed in Change 1: host-typed-tools-and-calc-hardening)

## 修好判据

- 永久回归: tests/lib/method/multi-period-cashflow.spec.ts :: buildCashflowStudioModel always retains base strategy under STUDIO_STRATEGY_CAP so CashflowLab never crashes
- 边界要求：`strategies.length <= 8` 时输出顺序和字段完全不变；`> 8` 时总长度仍受 `STUDIO_STRATEGY_CAP = 8` 约束。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "buildCashflowStudioModel always retains base strategy under STUDIO_STRATEGY_CAP so CashflowLab never crashes" tests/lib/method/multi-period-cashflow.spec.ts` -> failed: `base strategy must be preserved in studio slice`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-728-cashflow-studio-slice-drops-base-and-crashes-lab`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts
+++ b/packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts
@@ -439,7 +439,7 @@
       const val = numericBasis[ref]
       if (val !== undefined) referencedNumeric[ref] = val
     }
-    const strategies: StudioCashflowStrategy[] = selectBoundedStudioStrategies(evaluated.strategies, STUDIO_STRATEGY_CAP)
+    const strategies: StudioCashflowStrategy[] = evaluated.strategies.slice(0, STUDIO_STRATEGY_CAP)
       .map(strategy => ({
         id: strategy.id,
         label: clipStudioText(normalize(strategy.label), 64) || strategy.id,
```

## 修复关联

- `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`
- `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`
- `tests/lib/method/multi-period-cashflow.spec.ts`
- `openspec/specs/cockpit/projection/spec.md`
- `openspec/specs/cockpit/ui/spec.md`
