---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-studio-whatif-and-tornado-math
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:82846819-dc36-490c-ae74-050fe5e703d1
review_note: backlog:prove-red BUG-455 RED then GREEN; archived in 2026-12-04-fix-studio-whatif-and-tornado-math
---

# BUG-455: SensitivityTornado parseEffect 忽略 k/M/B/万/亿 量级后缀，200k 条形图比 1.5M 长百倍且排序倒挂

## 症状

`SensitivityTornado` 使用 `parseEffect` 解析灵敏度影响幅度（`effect`）并决定排序顺序与 SVG 条形长度，但 `parseEffect` 完全丢弃了数字后面的量级后缀（`k`/`m`/`b`/`万`/`亿`）：实测 `parseEffect("+200k")` 返回 `200`，而 `parseEffect("+1.5M")` 返回 `1.5`；`parseEffect("¥50万")` 返回 `50`，而 `parseEffect("¥2亿")` 返回 `2`。导致 200k 在龙卷风图中排在 1.5M 之上并渲染成 100% 满宽柱形，而实际更大的 1.5M 被压缩成仅 8% 宽度的极细短条；同时 `"±10%"` 返回 `null` 并退化为未计算。

## 根因

`packages/bizsim-pack/src/client/surfaces/charts.mjs` 中 `parseEffect` 仅把后缀放进非捕获正则 `(?:%|pp|bp|x|×|k|m|b|\u4e07|\u4ebf|...)?` 中丢弃，随后直接把裸数字 `match[2]` 转成 JS `Number` 参与 `SensitivityTornado` 的 `Math.abs(eb) - Math.abs(ea)` 排序和 `Math.abs(val) / maxAbs` 柱长归一化。trigger 为 `brief.change` 中同时出现不同量级缩写（如 `k` vs `M`，或 `万` vs `亿`），mechanism 为量纲/数量级后缀未乘以对应倍率且无符号兼容（`±`），symptom 为灵敏度龙卷风图的主次顺序与条形相对比例严重颠倒误导决策。Adjacent boundary：纯 `%`/`pp`/`bp`/无后缀同量纲数值以及 `not_computed` 行的排序和柱长逻辑须保持正确；可通过对 `["+1.5M", "+200k"]` 调用 `parseEffect` 与渲染 `SensitivityTornado` 比对排序与 `rect[width]` 证伪。

## 复现

```sh
node --input-type=module -e '
import { parseEffect } from "./packages/bizsim-pack/src/client/surfaces/charts.mjs";
console.log({ k200: parseEffect("+200k"), m1_5: parseEffect("+1.5M"), wan50: parseEffect("¥50万"), yi2: parseEffect("¥2亿"), pm10: parseEffect("±10%") });
// 输出: { k200: 200, m1_5: 1.5, wan50: 50, yi2: 2, pm10: null }
'
```

## 本该红的检查

现有前端/组件测试仅传入同单位纯数字或相同百分比字符串给 `SensitivityTornado`，未测混合数量级单位（`k`/`M`/`万`/`亿`）和 `±` 前缀。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: Decision Studio 的参数滑块范围、步进网格及敏感度龙卷风图数值解析必须与五公式闭式计算器及量纲语义严格一致。
- 同组: BUG-439

## 修好判据

- 永久回归: tests/contracts/cockpit-charts-whatif.spec.mjs :: parseEffect scales k/M/B/万/亿 magnitude suffixes and supports plus-minus prefix while SensitivityTornado sorts proportionally
- 边界保持绿色: `-3.2 months`、`+12.5pp`、`+10bp` 等时间/百分点单位以及多数字非标量叙述串（如 `30% -> 80万`）仍按原规则解析或返回 `null`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="parseEffect scales k/M/B/万/亿 magnitude suffixes and supports plus-minus prefix while SensitivityTornado sorts proportionally" tests/contracts/cockpit-charts-whatif.spec.mjs` -> AssertionError (`200 !== 200000`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-455-sensitivity-tornado-ignores-magnitude-suffixes`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/surfaces/charts.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/charts.mjs
@@ -90,24 +90,14 @@ export function BasisRefChip(props) {
   });
 }
 
-var EFFECT_MULTIPLIERS = {
-  k: 1e3,
-  m: 1e6,
-  b: 1e9,
-  '\u4e07': 1e4,
-  '\u4ebf': 1e8,
-};
-
 export function parseEffect(raw) {
   if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
   if (typeof raw !== 'string') return null;
   var trimmed = raw.trim();
   if (!trimmed) return null;
   var normalized = trimmed.replace(/(\d),(?=\d{3}(?:\b|[^\d]))/g, '$1');
-  var match = normalized.match(/^([+\-\u00b1]?)\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:(k|m|b|\u4e07|\u4ebf)(?=$|[\s/$€£¥%\u5143])(?:\u5143)?\s*)?(?:%|pp|bp|x|×|months?|mo|days?|yrs?|years?|EUR|USD|CNY|RMB)?$/i);
+  var match = normalized.match(/^([+-]?)\s*(?:[$€£¥]|EUR|USD|CNY|RMB)?\s*(\d+(?:\.\d+)?)\s*(?:%|pp|bp|x|×|k|m|b|\u4e07|\u4ebf|months?|mo|days?|yrs?|years?|EUR|USD|CNY|RMB)?$/i);
   if (!match) return null;
-  var sign = match[1] === '-' ? '-' : '';
-  var mult = match[3] ? (EFFECT_MULTIPLIERS[match[3].toLowerCase()] || 1) : 1;
-  var num = Number(sign + match[2]) * mult;
+  var num = Number((match[1] || '') + match[2]);
   return Number.isFinite(num) ? num : null;
 }
```

## 修复关联

- 代码: `packages/bizsim-pack/src/client/surfaces/charts.mjs` (`parseEffect` + `EFFECT_MULTIPLIERS`), `packages/bizsim-pack/client/client.js`
- 回归测试: `tests/contracts/cockpit-charts-whatif.spec.mjs`
- OpenSpec fix change: `openspec/changes/archive/2026-12-04-fix-studio-whatif-and-tornado-math/` (commit `ab3c82b1`)
- 同类位置检查: `SensitivityTornado` 排序与条宽计算均复用 `parseEffect`，无其他副本。
