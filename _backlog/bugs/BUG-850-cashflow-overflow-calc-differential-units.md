---
status: 调查中
opened: 2026-12-20
severity: P1
source: contract
fix: none
family: none
---

# BUG-850: 多期现金流溢出产生 `NaN`、前后端数值解析分叉（`PBT-2`）与单位校验 4 处绕过

## 症状

前后端公式求值须完全等价；现金流计算不得输出静默 `NaN`；跨币种/量纲不匹配必须被 `formulaUnitError` 拦截。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

三期 `revenue: 1e307` 溢出后 `min_cash=0`、`cumulative_net_cash=NaN`；服务端接受千分位 `"1,000"` 而客户端返回 `null`，相反客户端把 `"0x10"`/`"0b10"`/`"0o10"` 当数值计算而服务端拒抛错；`formulaUnitError` 对 `EUR` vs `¥/month`、`USDk`、`EUR/month * years`、`M EUR` vs `""` 均返回 `null`。

定位：[multi-period-cashflow.ts](../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts#L465)（`evaluateCashflowModel`）· [calc.ts](../../packages/bizsim-pack/src/lib/calc.ts#L101)（`computeMetric`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [shared/what-if.ts](../../packages/bizsim-pack/src/shared/what-if.ts#L177)（`formulaUnitError`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C8` — 数值内核差分与单位/溢出。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
- Track 5：`[CONFIRMED] R1-42 [P1] cfMin=0 cfCum=NaN comma=10000/null hex=THREW/160 units=[null,null,null,null]`
  - `PBT-2`（抽样 12 条分叉）：`("2e-323", "0o10") => srv=ERR cli=0`、`("0x10", "0b10") => srv=ERR cli=32`、`("1,000", "0") => srv=0 cli=null`、`("999999999.9999998", "1,234.56") => srv=1234560000000 cli=null`。
```

## 本该红的检查

- 现有 calc / what-if / cashflow 测试只覆盖常规值；缺 `fast-check` 差分、非有限输出与跨币种单位负测。
- 修就绪时须先在建议泳道（`tests/lib/method / tests/contracts`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: solo
- 共同契约: 候选簇 C8（数值内核差分与单位/溢出）；修就绪时再按同一契约确认 cluster / solo。
- 同组: none
- 不并组: none

## 修好判据

- 用 `## 复现` 的最小输入复跑，旧实现的错误结果不再出现（改为拒绝、结构化错误、有界结果或正确投影）。
- 在建议泳道新增永久回归：旧实现先红、修复后绿；合法输入与相邻路径的既有行为保持绿色。

## 红绿证据

尚未修复（状态 `调查中`）；`修就绪` / `已落修` 时补先红、后绿、变异与 reverse diff。

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[multi-period-cashflow.ts](../../packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts#L465)（`evaluateCashflowModel`）· [calc.ts](../../packages/bizsim-pack/src/lib/calc.ts#L101)（`computeMetric`）· [what-if-calc.ts](../../packages/bizsim-pack/src/client/contract/what-if-calc.ts#L43)（`computeWhatIfMetric`）· [shared/what-if.ts](../../packages/bizsim-pack/src/shared/what-if.ts#L177)（`formulaUnitError`）
- 建议修复泳道：`tests/lib/method / tests/contracts`（待修时落盘）。
