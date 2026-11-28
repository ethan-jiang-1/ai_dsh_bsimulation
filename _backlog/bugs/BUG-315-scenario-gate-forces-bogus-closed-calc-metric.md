---
status: 调查中
opened: 2026-11-28
severity: P1
fix: none
---

# BUG-315: 闭集计算器与 scenario 门禁强制要求 Derived Metrics，迫使非 SaaS 案例伪造错误量纲哑指标

## 症状

`case-overseas-expansion` 是人民币口径的工业视觉检测设备案例（核心派生指标是单台累计净现金垫资峰值、渠道价格瀑布净毛利率、资金成本占毛利比，均以万元/百分比计价）。然而为通过 `bsim check --gate scenario`，Lead 被迫在 `scenarios/model.json` 和 `scenarios/SCENARIOS.md` 中伪造了一个量纲和语义完全错误的指标 `M-1`：
- `formula_ref`: `"calc.cac.v1"`
- `inputs`: `{"spend": "B-4" (10%/年资金成本), "customers": "B-2" (36%毛利率)}`
- `output`: `0.28`，`unit`: `"EUR"`

该强制假指标在真实推演中造成了实质污染：
1. Lead 在 `scenarios/SCENARIOS.md` L25 与早期 `panel/brief.md` 中将 `0.28` 误写成“资金成本约占毛利的 28%”，被红队抓出（这其实是年化资金成本率÷毛利率的无意义比值，既不是资金成本占毛利比，更不是 `EUR` 获客成本）。
2. 独立校验员（validator）在 `pev/a/iter-1/VALIDATE.md`（`F-006`）和 `iter-2/VALIDATE.md`（`F-014`）两次将其列为 finding，并直接驳回“不可修”的借口。
3. Lead 不得不在 `SCENARIOS.md` L24–28、`ASSESSMENT.md` L155、`pev/a/iter-2/DISPOSITION.md`（`F-014`）、`FINAL.md` L212 四处打补丁解释门禁迫使写入错误量纲。

## 根因

触发条件：任何非 SaaS 获客模型（不适用 `revenue/cac/ltv/runway/human_efficiency`）或非欧元计价（`EUR`）的商业推演案例执行 `bsim check --gate scenario`。

机制：
1. `packages/bizsim-pack/src/lib/calc.mjs`（`FORMULAS`）仅提供 5 个硬编码公式，其中 3 个写死 `unit: 'EUR'`，1 个 `months`，1 个 `CNY/person`。
2. `packages/bizsim-pack/src/lib/gates/scenario.mjs`（`checkDerivedV6`、`checkDerivedRow`）在 v6+ 案例上**强制**要求：
   - `## Derived Metrics` 表格必须至少有 1 行；
   - `scenarios/model.json` 必须有对应 `derived[]` 项且 `inputs` 非空、每个参数映射到纯数字 `B-*`；
   - `formula_ref` 必须在 `FORMULAS` 闭集中且 `unit === computed.unit`。
   没有任何声明“本案计算器公式不适用（`not_applicable` / 外部复算脚本）”或币种参数化/无量纲比率公式的合法出口，结果反而逼着高自律的 Agent 去造假映射以过门禁。

边界条件：
- 凡在 `Derived Metrics` / `model.json` 中显式使用了闭集 `formula_ref` 的行，必须继续执行严格的确定性复算、输入类型检查和单位/精度比对（算错必红，禁止手写篡改 `output`）。
- 本缺陷聚焦“门禁强制非空且无合法退出/多币种表达路径导致垃圾输入过闸”；若需新增特定行业公式（如现金流垫资峰值），需遵守 `_backlog` 触发器 `T-005` 的边界评估。

## 复现

1. 创建任意 v11 人民币制造业案例（如 `B-2 = 36 %`、`B-4 = 10 %/年`），不伪造 `calc.cac.v1` / `EUR` 的 `M-1` 行，运行 `bsim check <run> --gate scenario`。
2. 若删空 `Derived Metrics`，`checkScenario` 报 `Derived Metrics has no row`；若填比率或 `CNY` 单位，`checkScenario` 报 `derived metric M-1 unit ... != EUR`。

## 本该红的检查

空间面：既有 `scenario` 门禁测试全部使用适配 5 个 SaaS/`EUR` 公式的合成夹具，从未用非 SaaS/人民币制造类 BP 走过完整 `scenario` 门禁。

## 修复编组

- 编组: solo
- 共同契约: `scenario` 门禁派生指标适用性与 `calc.mjs` 币种/非闭集域的诚实表达契约

## 修好判据

- 永久回归: `tests/lib/gates/scenario.spec.mjs` :: `non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric`
- 必须保持绿色的边界：声明了 `calc.*` 公式的行仍必须严格通过 `computeMetric` 复算（数值、参数、单位不匹配必须 FAIL）；不允许用空表静默跳过而不说明理由。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 待修路径：`packages/bizsim-pack/src/lib/gates/scenario.mjs`、`packages/bizsim-pack/src/lib/calc.mjs`、`packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`。
- 实跑证据：`~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion/scenarios/model.json`、`scenarios/SCENARIOS.md` L18–28、`assessment/ASSESSMENT.md` L155、`pev/a/iter-2/VALIDATE.md`（F-014）。
