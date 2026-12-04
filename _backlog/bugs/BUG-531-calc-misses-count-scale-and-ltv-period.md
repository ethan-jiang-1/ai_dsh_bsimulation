---
status: 调查中
opened: 2026-12-05
severity: P1
fix: none
family: none
---

# BUG-531: calc validateMetricUnits ignores scale on count params and period on calc.ltv.v1 arpu

## 症状

确定性计算器 `computeMetric`（`bsim calc` 与 `checkScenario` 共用）在计算 `calc.human_efficiency.v1`（`headcount: "万人"`）、`calc.revenue.v1` / `calc.cac.v1`（`customers: "K users"`）以及 `calc.ltv.v1`（`arpu: "EUR/year"` 乘以 `lifetime_months`）时未拒绝量级与周期不匹配，直接输出相差 12 倍至 10,000 倍的错误指标数值。

## 根因

`MONETARY_BASE_PIN` 与 `validateMetricUnits`（`packages/bizsim-pack/src/lib/calc.mjs`）仅校验每个公式中单个被钉住的货币输入参数的量级/币种，遗漏了对计数型参数（`headcount`、`customers`）的 `scale === 'base'` 检查，也未校验 `calc.ltv.v1` 中 `arpu` 的时间周期（应为月周期或与 `lifetime_months` 一致）。

- Boundary：合法基准单位（`headcount: "person"`、`customers: "users"`、`arpu: "EUR/month"`）与 `calc.runway.v1` 既有同倍比校验不受影响。
- Falsification：若上述三组跨量级/跨周期单位输入被 `computeMetric` 抛错拒绝，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { computeMetric } from "./packages/bizsim-pack/src/lib/calc.mjs";
console.log("human_efficiency with 万人:", computeMetric("calc.human_efficiency.v1", { revenue: 200000000, headcount: 8 }, { inputUnits: { revenue: "CNY", headcount: "万人" } }));
console.log("revenue with K users:", computeMetric("calc.revenue.v1", { customers: 5, arpu: 10 }, { inputUnits: { customers: "K users", arpu: "EUR" } }));
console.log("ltv with EUR/year + months:", computeMetric("calc.ltv.v1", { arpu: 120, margin: 0.5, lifetime_months: 24 }, { inputUnits: { arpu: "EUR/year", margin: "ratio", lifetime_months: "months" } }));
'
```

实测输出：分别返回 `{ value: 25000000 }`、`{ value: 50 }`、`{ value: 1440 }`，无任何单位报错。

## 本该红的检查

`tests/` 仅测试了货币字段（`revenue`、`arpu`、`spend`、`cash`/`monthly_burn`）的单位量级校验，未覆盖计数参数缩放及 `calc.ltv.v1` `arpu` 周期一致性。

## 修复编组

- 编组: solo

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
