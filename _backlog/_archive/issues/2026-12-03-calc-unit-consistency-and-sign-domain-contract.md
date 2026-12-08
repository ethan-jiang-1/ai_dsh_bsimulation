---
status: 已结
opened: 2026-12-03
type: Task
review: agent
reviewed: 2026-12-03
reviewer: subagent:dd67c3c6-a8d0-481a-bfa0-95eb0ae57bd2
review_note: APPROVE by independent subagent; calc.mjs unit/scale/period and sign-domain checks shared across calc CLI, scenario gate, and what-if-calc mirror; 61/61 tests + verify:fast pass.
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

1. 已裁定：在 `calc.mjs`（共享给 `bsim calc` 与 `gates/scenario.mjs`）统一补齐三项硬校验：① 货币/量级与时间基准一致性校验（`calc.runway.v1` 要求货币与量级一致且 `monthly_burn` 非年/周/日基准；定锚输出币种公式 `calc.human_efficiency.v1` / `calc.revenue.v1` / `calc.cac.v1` / `calc.ltv.v1` 要求基础币种单位、拒绝未换算的 `M EUR`/`万元` 等缩尺导致 `decimals: 0` 归零）；② 非物理符号定义域 fail-closed（如 `cash >= 0`、`monthly_burn > 0`、`customers > 0`/`>= 0`、`headcount > 0`、`0 <= margin <= 1`）；③ 客户端 `what-if-calc.mjs` 同步镜像符号定义域约束并重建 `client/client.js`。

## 下一步

- [x] 通过 OpenSpec change `calc-unit-and-domain-guards` 落地 `artifacts/scenarios/spec.md` 增量、代码与单测/门禁回归，并重建 `client/client.js`。

## 方案与取舍

- **选择：基础单位一致 + 符号定义域 fail-closed，统一放在 `src/lib/calc.mjs`**。理由：由 `calc.mjs` 统一承接，`bsim calc` CLI 与 `bsim check --gate scenario` 天然同源一致，不写两套校验；未填 `unit` 的既有纯数值测试保持兼容。
- **不选：在 `calc.mjs` 内硬编码汇率或自动缩放**。汇率不是静态常量，自动缩放会掩盖 Basis 账本单位不一致；要求在 `basis.json` 规范化为基础货币单位并显式报错更诚实。

## 验收标准

- AC1：`openspec/specs/artifacts/scenarios/spec.md` 成文规定闭集公式的货币/量级一致性、非物理符号定义域与基础单位精度约束。
- AC2：`computeMetric`、`bsim calc` 与 `bsim check --gate scenario` 均拒绝混币种输入（如 `EUR` vs `JPY/month`）、负值域（如 `cash < 0` + `monthly_burn < 0`）与未换算大单位（如 `M EUR` / `万元` 喂给 `calc.human_efficiency.v1`），而合法基线用例及既有测试全部通过（`tests/lib/method/calc.spec.mjs`、`tests/lib/gates/scenario.spec.mjs`、`tests/cli/calc.e2e.mjs`、`tests/contracts/cockpit-charts-whatif.spec.mjs`）。

## Change map
- change_count: 1
- changes: calc-unit-and-domain-guards
- why_this_many: 单一能力 `artifacts/scenarios` 内的计算器与 scenario 门禁校验补齐。
- not_split_because: `calc.mjs` 校验逻辑、门禁调用、`what-if-calc.mjs` 镜像与 spec 更新同属闭集计算器输入合法性契约。
- landing_order: calc-unit-and-domain-guards

## 落地关联

- change: `calc-unit-and-domain-guards` (archived 2026-12-03)
- AC1: `openspec/changes/archive/2026-12-03-calc-unit-and-domain-guards/specs/artifacts/scenarios/spec.md` (`Deterministic calculator validates numeric Basis inputs`)
- AC2: `tests/lib/method/calc.spec.mjs` + `tests/lib/gates/scenario.spec.mjs` + `tests/cli/calc.e2e.mjs` + `tests/contracts/cockpit-charts-whatif.spec.mjs` (40/40 pass)
