---
status: 推敲中
opened: 2026-12-03
type: Task
---

# Issue: bsim calc 与 scenario 门禁缺少输入币种/量纲一致性、正负定义域与量级精度契约

> 来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 问题与期望结果

当前 `openspec/specs/artifacts/scenarios/spec.md`（Derived metrics use a registered formula / Deterministic calculator validates numeric Basis inputs）仅要求 `basis.json` 输入为有限数字，未定义输入 `unit` 的同币种/同量纲一致性、正负值域约束或量级精度规则。在 `packages/bizsim-pack/src/lib/calc.mjs` 与 `src/lib/gates/scenario.mjs` 上实测暴露三类静默错误结果且门禁均 **PASS (0)**：
1. **同公式混用不同币种**：`cash = 100000`（`unit: "EUR"`）与 `monthly_burn = 1000000`（`unit: "JPY/month"`），`calc.runway.v1` 直接相除输出 `0.1 months`（差 160×），`scenario` PASS。
2. **负现金 / 负月烧钱得出正跑道**：`cash = -100000 EUR`、`monthly_burn = -5000 EUR/month`，`calc.runway.v1` 输出 `+20 months` 正跑道，`scenario` PASS。
3. **百万/万元量级输入在 `decimals: 0` 下归零**：`revenue = 0.5`（`unit: "M EUR"`）、`headcount = 800`，`calc.human_efficiency.v1` 输出 `0 CNY/person`，`scenario` PASS。

## 当前情况

- 前置 `BUG-421`/`BUG-422`（`2026-12-03-calc-numeric-strictness-and-scenario-gate`）已合入严格数字解析与表头/名称校验，但 `calc.mjs`（`numericBasisValues`/`computeMetric`）与 `scenario.mjs`（`basisValues`）仍未读取 `basis.json` 的 `item.unit`，也未校验 `cash >= 0` / `monthly_burn > 0` / `customers > 0` / `headcount > 0` 等定义域或大单位精度归零。
- 复现脚本：`runtime/explore/c7-r2-2026-12-02/repro/03-currency-numeric-calc.mjs`；证据：`runtime/explore/c7-r2-2026-12-02/evidence/03-currency-numeric/{c2-mixed-currency-runway,c2-neg-cash-neg-burn,c2-millions-precision-collapse}.json`。

## 未决问题

1. 闭集公式是否应强制校验输入 `unit` 币种/时间基准一致（或引入显式单位规范）？
2. `calc.runway.v1` 等公式是否应对 `cash < 0` / `monthly_burn <= 0` 等非物理定义域 fail-closed？
3. `decimals: 0` 在百万/万元单位下归零应通过规范输入基元（只允许基本货币单位）还是按量级保留精度处理？

## 下一步

- [ ] 人工审定契约边界，决定在 `scenarios/spec.md` 中补齐哪些规则并拆 change 落地。

## 方案与取舍

待分诊定夺。

## 验收标准

- 待 `待落地` 阶段补全 `AC1..ACn`。
