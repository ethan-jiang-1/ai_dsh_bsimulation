---
status: 调查中
opened: 2026-12-04
severity: P1
fix: none
family: none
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
