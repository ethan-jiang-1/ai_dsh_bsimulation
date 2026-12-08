---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-case-import-calc-cli-and-patch
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 7730f22e: importCase validateState/prefix, calc scale/period checks, CLI --flag values/help, and CRLF profile-patch; 116/116 + verify:fast + backlog:prove-red RED->GREEN x4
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
- 编组: cluster
- 共同契约: see BUG-517-import-case-skips-validate-state-and-run-set-child-check
- 同组: BUG-517-import-case-skips-validate-state-and-run-set-child-check, BUG-506-calc-unit-scale-and-monthly-period-check-gaps, BUG-493-bsim-cli-args-rejects-double-dash-value-and-help-hijacks, BUG-502-profile-patch-crlf-retains-cr-breaking-find-and-uninstall

## 修好判据

- 永久回归: tests/lib/method/calc.spec.mjs :: computeMetric catches prefixed-currency scales, compound rate scales, and matched non-monthly burn periods
- 边界保持绿色: matching scaled monthly units (`$100K` vs `$10K/month`) and `EUR`/`EUR/month` compute cleanly.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="prefixed-currency scales" tests/lib/method/calc.spec.mjs` -> failed (returned `undefined` without throwing)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-506-calc-unit-scale-and-monthly-period-check-gaps`

```diff
--- a/packages/bizsim-pack/src/lib/calc.mjs
+++ b/packages/bizsim-pack/src/lib/calc.mjs
@@ -82,7 +82,7 @@ const SCALE_PATTERNS = [
   ['yi', /亿/],
   ['wan', /万/],
-  ['B', /(?:^|[\s0-9$€£¥])B(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[bB][nN]|[bB]illion)\b|十亿/],
-  ['M', /(?:^|[\s0-9$€£¥])(?:M|m(?=\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)))(?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[mM][nN]|[mM]illion)\b|百万/],
-  ['K', /(?:^|[\s0-9$€£¥])[kK](?=$|[\s/$€£¥]|EUR|USD|CNY|RMB|JPY|GBP|HKD)|\b(?:[tT]housand)\b|千/],
+  ['B', /(?:^|\s)B(?:\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)|$)|\b(?:bn|billion)\b|十亿/i],
+  ['M', /(?:^|\s)M(?:\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)|$)|\b(?:mn|million)\b|百万/],
+  ['K', /(?:^|\s)[kK](?:\s*(?:EUR|USD|CNY|RMB|JPY|GBP|HKD|\$|€|¥)|$)|\bthousand\b|千/],
 ];
 
@@ -132,5 +132,5 @@ export function validateMetricUnits(formulaRef, inputUnits) {
       throw new Error(`${formulaRef} mismatched input unit scales: cash (${cash.scale}) vs monthly_burn (${burn.scale})`);
     }
-    if (burn.period && burn.period !== 'month') {
+    if (burn.period && burn.period !== 'month' && cash.raw !== burn.raw) {
       throw new Error(`${formulaRef} monthly_burn unit "${burn.raw}" is not monthly`);
     }
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-case-import-calc-cli-and-patch/`
- `packages/bizsim-pack/src/lib/calc.mjs` (`SCALE_PATTERNS`, `validateMetricUnits`)
- `tests/lib/method/calc.spec.mjs`
- `tests/helpers/bundle/basis.mjs`
