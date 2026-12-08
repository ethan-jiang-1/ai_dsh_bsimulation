---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-cockpit-settings-whatif-and-surfaces
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Archived with Batch B cluster fix-cockpit-settings-whatif-and-surfaces; independent review by subagent:e20a4bd5 PASS; backlog:prove-red RED->GREEN verified.
---

# BUG-484: parseEffect returns null on Chinese currency and rate suffixes (+10万元/月, +50k/mo), hiding SensitivityTornado bars

## 症状

商业分析简报中常见带中文单位或周期的敏感性影响文本（例如 `"+10万元/月"`、`"+50万人民币"`、`"+6个月"`、`"+50k/mo"`、`"+200k EUR/yr"`）传入 `parseEffect` 均返回 `null`。在 `SensitivityTornado` 中，尽管行数据并非 `not_computed` 且第 3 列正常展示原始数值，第 2 列却渲染为“未计算”（`studio.notComputed`）并丢失 SVG 条形图，且行被沉底排序。

## 根因

`parseEffect`（`packages/bizsim-pack/src/client/surfaces/charts.mjs`）尾部正则在匹配可选量级（`k|m|b|万|亿`）后，只允许单个枚举后缀 `%|pp|bp|x|×|months?|mo|days?|yrs?|years?|EUR|USD|CNY|RMB`，不支持 `/月`、`/mo`、`/yr` 等复合速率斜杠后缀，也不支持 `人民币`、`个月` 或不带量级后缀的中文货币 `元`。

- Boundary：已支持的单位（`k/M/B/万/亿`、`EUR/USD/CNY/RMB`、`%/pp/bp`）及真正的非数值文本（如 `'TBD'`、`'unknown'`）行为不变。
- Falsification：若 `parseEffect('+10万元/月')` 返回 `100000`、`parseEffect('+50万人民币')` 返回 `500000`、`parseEffect('+6个月')` 返回 `6`、`parseEffect('+50k/mo')` 返回 `50000`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import { parseEffect } from "./packages/bizsim-pack/src/client/surfaces/charts.mjs";
for (const s of ["+10万元/月", "+50万人民币", "+6个月", "+50k/mo", "+200k EUR/yr"]) {
  console.log(s, "=>", parseEffect(s));
}
'
```

实测上述 5 例全部输出 `null`。

## 本该红的检查

`tests/contracts/cockpit-charts-whatif.spec.mjs` 仅测试了独立量级后缀（`+200k`、`¥50万`、`+1.5M EUR`），未测试常见中文周期/币种（`万元/月`、`人民币`、`个月`、`k/mo`、`EUR/yr`）。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-481-pace-command-clobbers-evidence-and-output-before-hydration
- 同组: BUG-481-pace-command-clobbers-evidence-and-output-before-hydration, BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min, BUG-483-group-cases-sorts-null-updatedat-above-valid-dates, BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes, BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked, BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches, BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness

## 修好判据

- 永久回归: tests/contracts/cockpit-charts-whatif.spec.mjs :: parseEffect supports Chinese currency and slash rate suffixes while preserving uncomputed non-scalars
- 边界保持绿色: uncomputed markers (`TBD`) continue returning `null`.

## 红绿证据

- 先红: `node --test --test-name-pattern="parseEffect supports Chinese currency and slash rate suffixes" tests/contracts/cockpit-charts-whatif.spec.mjs` -> failed (returned `null` for `'+10万元/月'`, `'+50k/mo'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes`

```diff
--- a/packages/bizsim-pack/src/client/surfaces/charts.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/charts.mjs
@@ -105,5 +105,5 @@
   if (!trimmed) return null;
   var normalized = trimmed.replace(/(\d),(?=\d{3}(?:\b|[^\d]))/g, '$1');
-  var match = normalized.match(/^([+\-\u00b1]?)\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:(k|m|b|\u4e07|\u4ebf)(?=$|[\s/$€£¥%\u5143\u4eba])(?:\u5143|\u4eba\u6c11\u5e01)?\s*)?(?:(?:%|pp|bp|x|×|EUR|USD|CNY|RMB|\u4eba\u6c11\u5e01|\u5143)\s*)?(?:(?:\/|\u6bcf)?\s*(?:months?|mo|days?|yrs?|years?|\u4e2a?\u6708|\u5e74|\u5929|\u65e5))?$/i);
+  var match = normalized.match(/^([+\-\u00b1]?)\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:(k|m|b|\u4e07|\u4ebf)(?=$|[\s/$€£¥%\u5143])(?:\u5143)?\s*)?(?:%|pp|bp|x|×|months?|mo|days?|yrs?|years?|EUR|USD|CNY|RMB)?$/i);
   if (!match) return null;
   var sign = match[1] === '-' ? '-' : '';
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-settings-whatif-and-surfaces/`
- `packages/bizsim-pack/src/client/surfaces/charts.mjs` (`parseEffect`)
- `tests/contracts/cockpit-charts-whatif.spec.mjs`
