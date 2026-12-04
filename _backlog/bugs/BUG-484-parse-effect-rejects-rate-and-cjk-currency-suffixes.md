---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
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
