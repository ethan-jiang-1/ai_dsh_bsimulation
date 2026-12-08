---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-calc-zero-denominator-domains
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:fbc0d8eb-c9a3-4e78-8fe5-eaced6fd8208
review_note: backlog:prove-red BUG-467 RED then GREEN; 11/11 calc tests + verify:fast pass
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
- 编组: solo
- 不并组: 其他协议或前端 UI 缺陷（`what-if-calc.mjs` 已要求分母 `> 0`，属于不同契约或无缺陷）。

## 修好判据

- 永久回归: tests/lib/method/calc.spec.mjs :: computeMetric rejects zero denominators with must be > 0 while allowing zero numerators
- 边界保持绿色: 分子参数为 `0`（`calc.cac.v1` 中 `spend: 0`、`calc.runway.v1` 中 `cash: 0`、`calc.human_efficiency.v1` 中 `revenue: 0`、`calc.revenue.v1` 中 `customers: 0`）仍须正常返回 `0`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="computeMetric rejects zero denominators with must be > 0 while allowing zero numerators" tests/lib/method/calc.spec.mjs` -> `AssertionError` (`Error: calc.cac.v1 did not produce a finite value`)
- 后绿: 同一命令 -> pass (`11/11` pass in `tests/lib/method/calc.spec.mjs`)
- 变异: `pnpm backlog:prove-red BUG-467-calc-domain-checks-allow-zero-denominators`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/calc.mjs
+++ b/packages/bizsim-pack/src/lib/calc.mjs
@@ -44,7 +44,7 @@ const DOMAIN_CHECKS = {
   },
   'calc.cac.v1': (args) => {
     if (args.spend < 0) return 'parameter spend must be >= 0';
-    if (args.customers <= 0) return 'parameter customers must be > 0';
+    if (args.customers < 0) return 'parameter customers must be > 0';
     return null;
   },
   'calc.ltv.v1': (args) => {
@@ -55,12 +55,12 @@ const DOMAIN_CHECKS = {
   },
   'calc.runway.v1': (args) => {
     if (args.cash < 0) return 'parameter cash must be >= 0';
-    if (args.monthly_burn <= 0) return 'parameter monthly_burn must be > 0';
+    if (args.monthly_burn < 0) return 'parameter monthly_burn must be > 0';
     return null;
   },
   'calc.human_efficiency.v1': (args) => {
     if (args.revenue < 0) return 'parameter revenue must be >= 0';
-    if (args.headcount <= 0) return 'parameter headcount must be > 0';
+    if (args.headcount < 0) return 'parameter headcount must be > 0';
     return null;
   },
 };
```

## 修复关联

- 代码: `packages/bizsim-pack/src/lib/calc.mjs` (`DOMAIN_CHECKS` 对 `calc.cac.v1`、`calc.runway.v1`、`calc.human_efficiency.v1` 分母改为 `<= 0`)
- 回归测试: `tests/lib/method/calc.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-calc-zero-denominator-domains/` (commit `edcf0c26`)
- 同类位置检查: 客户端同构计算 `packages/bizsim-pack/src/client/what-if-calc.mjs` 已检查为 `<= 0` / `> 0`；`calc.revenue.v1` 和 `calc.ltv.v1` 无除数分母，保持 `>= 0`。
