---
status: 已修
opened: 2026-12-13
severity: P1
fix: host-typed-tools-and-calc-hardening
family: host-typed-tool-and-calc-boundary
review: agent
reviewed: 2026-12-13
reviewer: subagent:4ecbdb3a-4f42-43ed-8d49-16316b5d35db
review_note: backlog:prove-red BUG-726-bizsim-calc-explain-ref-breaks-on-explicit-write-false RED then GREEN
---

# BUG-726: bizsim_calc({ explain_ref, write: false }) violates JSON Schema default:false and crashes instead of explaining

## 症状

1. `bizsim_calc` 的工具参数 Schema（`CALC_TOOL_PARAMETERS.properties.write`）显式声明了 `default: false`。但当模型或调用方同时传入 `explain_ref` 和符合 Schema 默认值的 `write: false`（例如 `{ explain_ref: 'bizsim-timeseries/1', write: false }`）时，`bizsim_calc` 不进入 `mode: 'explain'`，而是去执行 `service.runCaseCalc(runDir, { write: false })`；在尚未写入 `scenarios/timeseries.json` 的阶段调用解释时直接报错崩溃（`isError: true`：`scenarios/timeseries.json is missing`），即使文件已存在也会错返回 `mode: 'case'` 而非 `mode: 'explain'`。
2. 当活动案件使用 `multi-period-cashflow` 方法、而模型调用单公式试算+解释 `{ formula_ref: 'calc.runway.v1', values: ..., explain_ref: 'calc.runway.v1' }` 时，结果中的 `explanation` 字段返回 `null`，因为只按案件的 `decl.method` 查解释表而非先定位 `formula_ref` 所属方法。

这违反 `openspec/specs/platform/host-boundary/spec.md` §"The host half registers Lead-only case-scoped BizSim typed tools"（"`bizsim_calc` executes read-only preview by default, supports optional controlled scenario write-back (`write: true`) without modifying `state.json`, and supports `explain_ref` across both `what-if` and `multi-period-cashflow`"）。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：LLM 或调用方按参数 Schema 的 `write: false` 默认值传入 `{ explain_ref: ..., write: false }`；或在 `multi-period-cashflow` 案件里配合 `formula_ref` 询问某 `calc.*.v1` 公式的解释。
2. Mechanism：`packages/bizsim-pack/src/host/typed-tools.ts` 的 `buildCalcTool` 将解释分支条件写作 `if (explainRef !== null && args.write === undefined)`（而非 `!write`，以及对同时传 `explain_ref` 与 `write: true` 的互斥拒止）；同时在 `formula_ref !== null` 分支调用 `service.explainMethod(decl.method, explainRef)` 而未跨已注册方法表查找 `explainRef`。
3. Boundary：传入 `{ explain_ref: '...' }`（省略 `write`）与 `{ explain_ref: '...', write: false }` 均须稳定进入 `mode: 'explain'`；常规不带 `explain_ref` 的 `runCaseCalc({ write: false|true })` 行为及 `write: true` 写盘语义保持不变；传未知 `explain_ref` 应按契约返回 `explanation: null` 或明确提示。
4. Falsifier：将 `args.write === undefined` 改为 `!write`（或 `args.write !== true`）并按注册方法归属解析 `explainMethod` 后，上述两组调用应分别返回 `mode: 'explain'` 及非空的 `calc.runway.v1` 解释文本。

## 复现

在真实 `ToolsService` + `packages/bizsim-pack/lib/index.js` 上对处于 `basis` 阶段（尚未创建 `scenarios/timeseries.json`）的 `multi-period-cashflow` 案件调用 `bizsim_calc`：
1. `{ explain_ref: 'bizsim-timeseries/1' }`
2. `{ explain_ref: 'bizsim-timeseries/1', write: false }`
3. `{ formula_ref: 'calc.runway.v1', values: { cash: 600000, monthly_burn: 50000 }, explain_ref: 'calc.runway.v1' }`

实测观测输出（2026-12-13 验证通过）：
```text
[PROBE 4 - explain_ref + write:false] {
  omittedWrite: { isError: false, mode: 'explain' },
  explicitWriteFalse: {
    isError: true,
    err: 'scenarios/timeseries.json is missing; author a "bizsim-timeseries/1" document for multi-period-cashflow runs'
  }
}
[PROBE 4b - formula_ref + explain_ref on cashflow case] {
  isError: false,
  value: 12,
  explanation: null
}
```

## 本该红的检查

`tests/lib/host/host-typed-tools.spec.ts` 只在省略 `write` 字段的情况下测试 `{ explain_ref }`，未测试显式传 `write: false`（工具定义自己的 `default` 值），也未测试在 `multi-period-cashflow` 案件上下文对 `calc.*.v1` 的跨方法 `explain_ref`。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-721
- 同组: BUG-721
- 不并组: BUG-724/725/727/728/729/730/731 (belong to multi-period-cashflow-contract-hardening)

## 修好判据

- 永久回归: tests/lib/host/host-typed-tools.spec.ts :: bizsim_calc explain_ref honors explicit write:false default and resolves cross-method formula_ref explanations
- 边界要求：`bizsim_calc({ write: false })` 与 `bizsim_calc({ write: true })`（不传 `explain_ref`）的 `mode: 'case'` 行为保持不变。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node -t "bizsim_calc explain_ref honors explicit write:false default and resolves cross-method formula_ref explanations" tests/lib/host/host-typed-tools.spec.ts` -> failed: `AssertionError: explain_ref + write:false must not attempt case calculation: expected true to equal false`
- 后绿: 同一命令 -> pass (plus 7-file host/method/surface specs 61/61 pass)
- 变异: `pnpm backlog:prove-red BUG-726-bizsim-calc-explain-ref-breaks-on-explicit-write-false`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/typed-tools.ts
+++ b/packages/bizsim-pack/src/host/typed-tools.ts
@@ -433,7 +433,7 @@ function buildCalcTool(
           args.values,
           inputUnits ? { inputUnits } : undefined,
         )
-        const explanation = explainRef ? resolveExplainRef(service, decl.method, explainRef) : null
+        const explanation = explainRef ? service.explainMethod(decl.method, explainRef) : null
         return {
           mode: 'formula',
           method: decl.method,
@@ -453,15 +453,15 @@ function buildCalcTool(
         }
       }
 
-      if (explainRef !== null && !write) {
+      if (explainRef !== null && args.write === undefined) {
         return {
           mode: 'explain',
           method: decl.method,
           method_version: methodVersion,
           write: false,
           model_path: null,
           not_applicable_reason: null,
-          explanation: resolveExplainRef(service, decl.method, explainRef),
+          explanation: service.explainMethod(decl.method, explainRef),
           formula_result: null,
           outputs: [],
         }
@@ -468,7 +468,7 @@ function buildCalcTool(
       }
 
       const calc = service.runCaseCalc(runDir, { write })
-      const explanation = explainRef ? resolveExplainRef(service, calc.method, explainRef) : null
+      const explanation = explainRef ? service.explainMethod(calc.method, explainRef) : null
       return {
         mode: 'case',
         method: calc.method,
```

## 修复关联

- `packages/bizsim-pack/src/host/typed-tools.ts`
- `packages/bizsim-pack/src/host/bizsim-service.ts`
- `tests/lib/host/host-typed-tools.spec.ts`
- `openspec/specs/platform/host-boundary/spec.md`
