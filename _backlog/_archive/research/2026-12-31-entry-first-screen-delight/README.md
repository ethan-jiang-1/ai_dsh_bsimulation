---
status: 已定性
opened: 2026-12-31
review: user
reviewed: 2026-12-31
reviewer: human:owner
review_note: 用户确认按红蓝对抗终审 UX v11-Final promote 为 issue 2026-12-31-entry-first-screen-polish 并单 change 落地
---

# 极致友好入口体验与首屏信任建立研究：面向带着真实商业决策、时间紧迫且警惕 AI 编造的决策者，如何在严守 vendor/dsh 只读与既有护栏前提下，消除轻视感、术语障、草稿遮蔽与首屏三问悬空，打造零压力、高尊重、一秒上手的 BizSim 入口体验？

> 问题：面向带着真实商业决策、时间紧迫且警惕 AI 编造的决策者，如何在严守 vendor/dsh 只读与既有护栏前提下，消除轻视感、术语障、草稿遮蔽与首屏三问悬空，打造零压力、高尊重、一秒上手的 BizSim 入口体验？
> 消费者：[2026-12-31-entry-first-screen-polish](../../issues/2026-12-31-entry-first-screen-polish.md)
> 产出的卡：[2026-12-31-entry-first-screen-polish](../../issues/2026-12-31-entry-first-screen-polish.md)
> 结论：已通过隔离红蓝对抗收敛为 UX v11-Final 极简尊严定案（砍掉违宪 Trust Strip、构思便签、行业 pill、卡片 meta、空白注脚与熟手自动折叠，聚焦 6 项真痛点：平等语气宪章与去黑话、Rule-6 单次副标题、瘦身 3 卡 + 卡 2 聚焦、草稿态单按钮「清空草稿」脱困、右上角 0px 待办计数、开发态默认空间标题 `BizSim`），由单 change Issue 落地。
> 归档：2026-12-31

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [entry-first-screen-delight.md](entry-first-screen-delight.md) | 首屏入口源码级真相解剖、8 大结构性摩擦、真实宿主槽位地图、语气与尊严宪章、UX v11 初稿与 12 状态 UX 矩阵 | 2026-12-31 |
| [2026-12-31-red-blue-adversarial-review.md](2026-12-31-red-blue-adversarial-review.md) | 隔离红蓝对抗终审报告：源码级纠偏（Rule 6 / Flexbox 顶裁 / 互斥与 CLS）、11 项「要 / 降维 / 坚决砍」裁决与 UX v11-Final 极简定案 | 2026-12-31 |

## 资产组

- `ux/`：红蓝对抗交互式 HTML 原型工作台（`ux/index.html` + `ux/dsh-shell.css`，默认展示终审 `UX v11-Final` 空白/点卡2/草稿脱困 3 态，并与 `现状 V10`、`初稿 v11 过度设计对照` 同台切换，含 1280px/390px、深浅主题、中英双语与 DSH 真实槽位透视开关）
