---
status: 已修
opened: 2026-12-13
severity: P0
fix: multi-period-cashflow-contract-hardening
family: multi-period-cashflow-contract-hardening
review: agent
reviewed: 2026-12-13
reviewer: subagent:5aaae149-0335-4cf3-b85c-6abdeb5fa60c
review_note: backlog:prove-red BUG-724-cashflow-scenario-gate-fails-open-on-tampered-series-and-types RED then GREEN
---

# BUG-724: checkCashflowScenario fails open on 6 of 11 computed.series fields and silently strips tampered anchor/basis_refs types

## 症状

对已计算过的 `multi-period-cashflow` 案件 `scenarios/timeseries.json` 进行如下深度篡改后，运行 `bsim check <runDir> --gate scenario` 仍然返回退出码 `0`（`PASS scenario`）：
1. 把 `strategies[0].computed.series[0]` 的 6 个字段改写为荒谬或负数数值：`t: 999`、`revenue: 999999999`、`cogs: -123456`、`fixed_opex: 0`、`variable_spend: 0`、`capex: 0`（其余 5 个字段未改）；
2. 把顶层 `opening_cash`、`safety_buffer` 改成非数字字符串（`"TAMPERED_STRING"`）、把 `safety_buffer_basis_ref` 改成数字 `12345`，以及向 `strategies[0].basis_refs` 塞入非字符串元素 `[999, null, { bad: true }]`。

这违反 `openspec/specs/artifacts/scenarios/spec.md` §"Multi-period cashflow method computes deterministic trajectories and validates accounting conservation" 与 `CHARTER.md` §3（所有确定性轨迹字段与类型错误必须严格 fail closed，不得静默放过或剥离篡改类型）。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：Agent 或外部工具在 `bsim calc` 之后修改或伪造了 `scenarios/timeseries.json` 中 `computed.series[]` 的非净现金流/期末现金流展示字段，或写入了非数值/非字符串类型的锚点与 `basis_refs`。
2. Mechanism：在 `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts` 中：
   - `verifyStoredStrategy` 对每行 `computed.series[i]` 仅检查了 `['gross_profit', 'ebitda', 'working_capital_delta', 'net_cash_flow', 'ending_cash']` 这 5 个键，完全跳过了其余 6 个字段（`t`, `revenue`, `cogs`, `fixed_opex`, `variable_spend`, `capex`）；
   - `parseTimeseriesDocument` 使用 `asOptionalFiniteNumber(raw.opening_cash)` / `asOptionalFiniteNumber(raw.safety_buffer)` 与 `typeof raw.safety_buffer_basis_ref === 'string'` 在非合法类型时返回 `undefined` 静默丢弃，并对 `entry.basis_refs` 调用 `.filter((r): r is string => typeof r === 'string')` 静默过滤非字符串项，导致 `checkCashflowScenario` 完全察觉不到这些字段已被篡改。
3. Boundary：未运行过 `bsim calc` 时省略可选头字段（`opening_cash === undefined`、`safety_buffer === undefined`、`safety_buffer_basis_ref === undefined`、`basis_refs === undefined`）的合法输入 `bizsim-timeseries/1` 必须继续正常通过 `bsim calc`；合法字符串列表与正常浮点数允许容差 (`EPSILON = 0.01`) 仍须保持。
4. Falsifier：若 `verifyStoredStrategy` 逐字段校验 `t` 及全部 10 个数值列并与重算 `series[i]` 逐一比对，且 `parseTimeseriesDocument` 在相关字段 `!== undefined` 但类型错误时显式抛错，则上述任一篡改都会让 `bsim check --gate scenario` 红灯报错。

## 复现

使用打包 CLI `packages/bizsim-pack/scripts/bsim/cli.mjs`：
1. 用 `bsim init --method multi-period-cashflow` 初始化案件，推进过 `framed` / `basis` 并 `bsim decide --type basis_authorize`，编写合法 `scenarios/SCENARIOS.md` 和 `scenarios/timeseries.json` 后跑 `bsim calc <runDir>`；
2. 篡改 `scenarios/timeseries.json`：`computed.series[0].t = 999`、`revenue = 999999999`、`cogs = -123456`、`fixed_opex = 0`、`variable_spend = 0`、`capex = 0`；同时设 `opening_cash = "TAMPERED_STRING"`、`safety_buffer = "TAMPERED_STRING"`、`safety_buffer_basis_ref = 12345`、`strategies[0].basis_refs = ["B-001", 999, null, { bad: true }]`；
3. 执行 `node packages/bizsim-pack/scripts/bsim/cli.mjs check <runDir> --gate scenario`。

实测观测输出（2026-12-13 实跑 CLI 验证）：
```text
[PROBE 5 - Tampered computed.series + non-numeric opening_cash/safety_buffer + non-string basis_refs] {
  scenarioGateStatus: 0,
  scenarioGateOut: 'PASS scenario'
}
```
期望输出：退出码非 0（`FAIL scenario`），并指出 `computed.series[0]` 篡改字段及 `opening_cash`/`safety_buffer`/`safety_buffer_basis_ref`/`basis_refs` 类型非法。

## 本该红的检查

`tests/lib/method/multi-period-cashflow.spec.ts` 仅构造了 `ending_cash += 125`、`opening_cash + 1`、`safety_buffer + 1` 和 `summary.min_cash += 50` 负例，未对 `computed.series` 全 11 列做完整字段变异覆盖，也未测试字段存在但类型被篡改时的 fail-closed 解析。

## 修复编组

- 编组: cluster
- 共同契约: Multi-period cashflow integrity, strict unit/state/brief fail-closed contracts (`R-032`/`R-033`), Lead carrier routing (`R-015`), and localized full-width `CashflowLab` UI (`R-037`/`R-042`).
- 同组: BUG-724, BUG-725, BUG-727, BUG-728, BUG-729, BUG-730, BUG-731
- 不并组: BUG-721/722/723/726 (already fixed in Change 1: host-typed-tools-and-calc-hardening)
- 落地顺序: 2/2

## 修好判据

- 永久回归: tests/lib/method/multi-period-cashflow.spec.ts :: checkCashflowScenario fails closed on every tampered computed.series field and non-scalar anchor or basis_refs types
- 边界要求：未写可选字段 (`undefined`) 的合法 `bizsim-timeseries/1` 文档以及正常 `bsim calc` 产物继续通过 `scenario` 门禁。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "checkCashflowScenario fails closed on every tampered computed.series field and non-scalar anchor or basis_refs types" tests/lib/method/multi-period-cashflow.spec.ts` -> failed: `tampered computed.series[0].t must fail`
- 后绿: 同一命令 -> pass (all 11 computed columns, integer `t` / `cash_trough_period`, and strict scalar/array types enforced)
- 变异: `pnpm backlog:prove-red BUG-724-cashflow-scenario-gate-fails-open-on-tampered-series-and-types`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts
+++ b/packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts
@@ -306,9 +306,6 @@
       errors.push(`strategy ${expected.id} computed.series[${i}] must be an object`)
       return
     }
-    if (typeof rawRow.t !== 'number' || !Number.isInteger(rawRow.t) || rawRow.t !== exp.t) {
-      errors.push(`strategy ${expected.id} period ${exp.t} t ${String(rawRow.t)} != computed ${exp.t}`)
-    }
     const storedNet = rawRow.net_cash_flow
     const storedEnd = rawRow.ending_cash
     if (typeof storedNet === 'number' && typeof storedEnd === 'number') {
```

## 修复关联

- `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`
- `tests/lib/method/multi-period-cashflow.spec.ts`
- `openspec/specs/artifacts/scenarios/spec.md`
