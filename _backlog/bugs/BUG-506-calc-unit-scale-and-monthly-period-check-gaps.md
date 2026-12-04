---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
---

# BUG-506: calc validateMetricUnits misses K / EUR M/month scale mismatches and skips annual burn check when both units use /year

## 症状

`validateMetricUnits('calc.runway.v1', ...)` 存在两类单位与周期漏检：

1. 将 `$100K`（前缀货币+量级）或 `EUR M/month`（货币+量级+周期）与无量级 `USD`/`EUR` 混合传入 `cash` / `monthly_burn` 时，量级校验未报 `mismatched input unit scales` 直接返回 `undefined` 放行（将百倍/百万倍量级当 `base` 计算）；
2. 当 `cash` 和 `monthly_burn` 均写成 `"EUR/year"`（两者都不是 `'month'`）时，`validateMetricUnits` 跳过月支出周期检查，允许用年烧钱直接除以现金得出误标为 `"months"` 的跑道月数。

## 根因

`parseMetricUnit` 与 `validateMetricUnits`（`packages/bizsim-pack/src/lib/calc.mjs`）：

- `SCALE_PATTERNS` 要求量级符号紧接行首或空白且只能紧邻尾部货币/结尾，不识别 `$100K`（紧邻数字/货币前缀）或 `EUR M/month`（后接 `/period`）；
- 月支出检查条件写成了 `if (burn.period && burn.period !== 'month' && cash.raw !== burn.raw)`，用字符串相等绕过了非月周期一致性检查。

- Boundary：相同合法量级与正确按 `/month`（或无周期基础货币）记录的输入校验不受影响。
- Falsification：若 `validateMetricUnits('calc.runway.v1', { cash: '$100K', monthly_burn: 'USD' })`、`'EUR M/month'` vs `'EUR'` 以及双 `'EUR/year'` 均抛出单位/周期校验错误，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { validateMetricUnits } from "./packages/bizsim-pack/src/lib/calc.mjs";
console.log("$100K:", validateMetricUnits("calc.runway.v1", { cash: "$100K", monthly_burn: "USD" }));
console.log("EUR M/month:", validateMetricUnits("calc.runway.v1", { cash: "EUR M/month", monthly_burn: "EUR" }));
console.log("EUR/year both:", validateMetricUnits("calc.runway.v1", { cash: "EUR/year", monthly_burn: "EUR/year" }));
'
```

实测 3 例均返回 `undefined`（未报错）。

## 本该红的检查

`tests/lib/` 中计算器单位校验只测试了 `"K USD"`、`"M EUR"`、及单边 `EUR/year` 样本，未测混合格式与双边非 `month` 周期。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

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
