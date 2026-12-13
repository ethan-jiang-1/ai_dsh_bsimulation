---
status: 已修
opened: 2026-12-13
severity: P0
fix: multi-period-cashflow-contract-hardening
family: multi-period-cashflow-contract-hardening
review: agent
reviewed: 2026-12-13
reviewer: subagent:5aaae149-0335-4cf3-b85c-6abdeb5fa60c
review_note: backlog:prove-red BUG-725-unit-parser-scale-currency-period-r033-bypass RED then GREEN
---

# BUG-725: parseUnitSpec collapses 百万元/十万元 into wan, drops currency on kCNY/kUSD, and misses monthly/quarterly/yearly/weekly/季度 periods (R-033 bypass)

## 症状

在 `calc.runway.v1`（及全部 `what-if` 闭集公式）与 `multi-period-cashflow`（`scenarios/timeseries.json` + `scenario` gate）中，单位一致性校验出现三类静默放过（`R-033` 失效）：
1. 中文百倍/十倍万级单位坍缩：`computeMetric('calc.runway.v1', { cash: 5, monthly_burn: 50 }, { inputUnits: { cash: '百万元', monthly_burn: '万元/月' } })` 返回 `0.1`（正常应为 `10`，产生 100 倍静默计算错误并被当成相同量纲放行）；`十万元` 同理被当作 `wan` 与 `万元` 混算（10 倍误差）；
2. 紧凑前缀币种丢失：`kCNY`、`kUSD`、`MUSD`、`kEUR` 的 `currency` 解析为 `null`，导致 `computeMetric('calc.runway.v1', { cash: 500, monthly_burn: 50 }, { inputUnits: { cash: 'kCNY', monthly_burn: 'kUSD/month' } })` 静默通过并返回 `10`（跨币种混算）；
3. 常见周期词被漏判：`monthly`、`quarterly`、`quarter`、`yearly`、`annually`、`weekly` 与无斜杠 `季度` 的 `period` 均解析为 `null`。在 `multi-period-cashflow`（`period_unit: 'month'`）中引用单位为 `"CNY quarterly"` 的 `B-003`，`bsim calc` 退出码 `0` 且 `bsim check --gate scenario` 返回 `PASS scenario`；在 `calc.runway.v1` 中传 `monthly_burn` 单位 `"CNY quarterly"` 或 `"CNY yearly"` 返回 `6`（3 倍 / 12 倍静默数学错误）。

另外，`multi-period-cashflow` 对现金存量锚点（`opening_cash_basis_ref` / `safety_buffer_basis_ref`）也不会拒绝 `"studios"` 等非币种单位或 `"CNY/month"` 流率单位。

这直接违反 `openspec/specs/artifacts/scenarios/spec.md` 与 `openspec/rejected/artifacts.md` (`R-033`：量纲、数量级、币种或周期不一致时必须 fail closed，禁止静默猜测或自动换算)。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：用户/BP 在 `basis.json` 中使用中文真实财务常见写法（`百万元`、`十万元`）、无空格缩写（`kCNY`、`kUSD`）或形容词/无斜杠周期写法（`CNY quarterly`、`CNY monthly`、`CNY yearly`、`CNY 季度`），进入 `calc` 或 `multi-period-cashflow` 校验。
2. Mechanism：
   - `packages/bizsim-pack/src/shared/what-if.ts` 的 `parseUnitSpec` 中：中文缩放正则把 `万元` 子串匹配到 `百万元` 与 `十万元`（优先于或覆盖了更高位量级，把两者误标成 `wan`）；币种正则使用 `\b(USD|EUR|...)\b` 导致紧凑前缀 `kCNY`/`kUSD` 因前接字母无法命中词边界（即使 `scale` 正则对 `k/M/B` 无 `\b`）；周期正则只覆盖 `/quarter|/qtr|/month|/year` 或部分词形，漏掉 `monthly`、`quarterly`、`quarter`（无斜杠）、`yearly`、`annually`、`weekly` 及裸 `季度`。
   - `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts` 的 `validateCashflowUnitConsistency` 在 `spec.currency === null` 时静默放行，从而放过了无明确货币单位（或被紧凑前缀漏识别）的锚点及非存量周期单位。
3. Boundary：`CNY`、`CNY/month`、`EUR/month`、`kEUR`、`万元`、`亿元` 与 `calc.human_efficiency.v1` 的既有 `CNY/person` 契约行为必须保持一致且不被误杀；无单位 (`""`) 或通用计数单位（如 `customers` / `studios`）仍应严格区分于货币流量/存量场景，不引入任何自动汇率或比例重算（遵守 `R-033`）。
4. Falsifier：若补齐 `百万元`/`十万元` 独立量级识别（或拒止未知缩放）、兼容紧凑前缀币种与完整周期词表、并对 `multi-period-cashflow` 货币存量锚点要求显式匹配币种且无周期分母，则上述 4 组绕过都会转为明确的 unit mismatch 报错。

## 复现

使用 `computeMetric` 与 `packages/bizsim-pack/scripts/bsim/cli.mjs` 复现：
1. 执行 `computeMetric('calc.runway.v1', ...)` 测 4 组冲突单位：
   - `cash: '百万元'` vs `monthly_burn: '万元/月'` (`5` vs `50`)
   - `cash: 'kCNY'` vs `monthly_burn: 'kUSD/month'` (`500` vs `50`)
   - `cash: 'CNY'` vs `monthly_burn: 'CNY quarterly'` (`600000` vs `100000`)
   - `cash: 'CNY'` vs `monthly_burn: 'CNY yearly'` (`600000` vs `100000`)
2. 在 `multi-period-cashflow`（`period_unit: 'month'`）案件中让策略 `basis_refs` 引用单位为 `"CNY quarterly"` 的 `B-003`，执行 `bsim calc` 与 `bsim check --gate scenario`。

实测观测输出（2026-12-13 实跑验证）：
```text
百万元 vs 万元/月 => PASSED value= 0.1
kCNY vs kUSD/month => PASSED value= 10
CNY vs CNY quarterly => PASSED value= 6
CNY vs CNY yearly => PASSED value= 6

[PROBE 7 - Period-unit bypass ("CNY quarterly" in month cashflow & runway)] {
  cashflowCalcStatus: 0,
  cashflowScenarioGateStatus: 0,
  cashflowScenarioGateOut: 'PASS scenario',
  runwayQuarterlyVal: 6,
  runwayQuarterlyErr: null
}
```

## 本该红的检查

`tests/lib/method/multi-period-cashflow.spec.ts` 与 `tests/contracts/cockpit-studio.spec.ts` 仅测试了带斜杠形式（`CNY/year`、`EUR/month`）、单一 `万元` 与带空格 `kEUR`（未测 `百万元` vs `万元`、`kCNY` vs `kUSD`、`CNY quarterly`/`CNY yearly`）。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-724
- 同组: BUG-724
- 不并组: BUG-721/722/723/726 (already fixed in Change 1: host-typed-tools-and-calc-hardening)

## 修好判据

- 永久回归: tests/lib/method/multi-period-cashflow.spec.ts :: parseUnitSpec and cashflow unit consistency fail closed on 百万元/十万元 scale collisions, compact kCNY/kUSD currencies, and adjective period units
- 边界要求：不引入任何自动量纲换算或汇率转换（严格守住 `R-033`），既有合法 `EUR/month`、`CNY/person`、`CNY`、`kEUR` 成对校验继续全绿。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "parseUnitSpec and cashflow unit consistency fail closed on 百万元/十万元 scale collisions, compact kCNY/kUSD currencies, and adjective period units" tests/lib/method/multi-period-cashflow.spec.ts` -> failed: `parseUnitSpec('百万元') got scale: 'wan' instead of 'M'`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-725-unit-parser-scale-currency-period-r033-bypass`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/shared/what-if.ts
+++ b/packages/bizsim-pack/src/shared/what-if.ts
@@ -135,15 +135,11 @@
   /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD|SGD|CHF)|\b(?:[tT]housand)\b|千/
 
 export const UNIT_SCALE_PATTERNS: readonly (readonly [string, RegExp])[] = [
-  ['qianyi', /千亿/],
-  ['baiyi', /百亿/],
-  ['B', BILLION_UNIT_RE],
   ['yi', /亿/],
-  ['qianwan', /千万/],
-  ['M', MILLION_UNIT_RE],
-  ['shiwan', /十万/],
   ['wan', /万/],
+  ['M', MILLION_UNIT_RE],
+  ['B', BILLION_UNIT_RE],
   ['K', THOUSAND_UNIT_RE],
 ]
 
 export const UNIT_MONEY_PIN: Readonly<Record<string, readonly [string, string]>> = {
```

## 修复关联

- `packages/bizsim-pack/src/shared/what-if.ts`
- `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`
- `tests/lib/method/multi-period-cashflow.spec.ts`
- `openspec/specs/artifacts/scenarios/spec.md`
- `openspec/rejected/artifacts.md`
