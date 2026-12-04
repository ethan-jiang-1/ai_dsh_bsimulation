---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
---

# BUG-467: calc.mjs DOMAIN_CHECKS 对 customers/monthly_burn/headcount 错用 < 0 而非 <= 0，允许除零穿透且报错与契约不符

## 症状

`computeMetric` 在调用 `calc.cac.v1`（`customers: 0`）、`calc.runway.v1`（`monthly_burn: 0`）、`calc.human_efficiency.v1`（`headcount: 0`）时，未抛出 `DOMAIN_CHECKS` 自己定义的域校验错误（如 `parameter customers must be > 0`），而是放行进入除零计算并抛出兜底异常 `did not produce a finite value`。

## 根因

`packages/bizsim-pack/src/lib/calc.mjs` 中 `DOMAIN_CHECKS` 对以上三个以分母为严格正数要求的公式误写了 `< 0` 而非 `<= 0`（但右侧报错字符串却写了 `must be > 0`；同客户端同构 `what-if-calc.mjs` 已写为 `> 0`）。trigger 为任意分母参数取 `0`，mechanism 为校验边界误放行 `0` 导致直通 `compute()` 除零产生 `Infinity`/`NaN`，symptom 为域错误契约不一致、客户端与服务端同构模型对零值分母校验语义背离。Adjacent boundary：分子参数允许为 `0`（如 `spend: 0`、`cash: 0`、`revenue: 0`、`customers >= 0` 在 `calc.revenue.v1` 中仍须允许）不得误伤；可通过传入分母为 `0` 检查异常文案证伪。

## 复现

```sh
node --input-type=module -e '
import { computeMetric } from "./packages/bizsim-pack/src/lib/calc.mjs";
for (const [ref, args] of [
  ["calc.cac.v1", { spend: 100, customers: 0 }],
  ["calc.runway.v1", { cash: 100, monthly_burn: 0 }],
  ["calc.human_efficiency.v1", { revenue: 100, headcount: 0 }],
]) {
  try { computeMetric(ref, args); } catch (e) { console.log(ref, e.message); }
}
// 全部报错 "... did not produce a finite value" 而非 "parameter ... must be > 0"
'
```

## 本该红的检查

`tests/` 对 `calc.mjs` 域边界的测试仅测试了负数或通用异常是否抛出，未断言错误消息满足 `must be > 0` 与零分母边界。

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
