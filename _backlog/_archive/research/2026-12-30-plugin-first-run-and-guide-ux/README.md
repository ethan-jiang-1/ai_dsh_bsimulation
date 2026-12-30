---
status: 已定性
opened: 2026-12-30
review: user
reviewed: 2026-12-30
reviewer: human:owner
review_note: 
---

# 插件首次启动默认值与推演原理页可用性：用户刚装/启动 BizSim 后为什么还会被迫选工作区、看不到模型，以及「推演原理与示例」页为什么让人不知所措；默认应怎样继承 DSH 的设置，这一页应以哪条唯一主线把用户送到第一次可用推演？

> 问题：用户刚装/启动 BizSim 后为什么还会被迫选工作区、看不到模型，以及「推演原理与示例」页为什么让人不知所措；默认应怎样继承 DSH 的设置，这一页应以哪条唯一主线把用户送到第一次可用推演？
> 消费者：BizSim 客户端 `GuidePage` 改版（[2026-12-30-guide-five-gate-pipeline-ux](../../issues/2026-12-30-guide-five-gate-pipeline-ux.md)）
> 产出的卡：[2026-12-30-guide-five-gate-pipeline-ux](../../issues/2026-12-30-guide-five-gate-pipeline-ux.md)
> 结论：已定性——工作区与默认模型经源码核验属于本机开发 home 临时残留（已清理，发布包不写死模型且空 home 自动注册 `default-bsim-workspace`）；`GuidePage` 拍板采用 v4「5 关硬核推演流水线现场解剖」，由现有 `/bizsim/projection?specimen=<id>` + `detail=studio` 通用数据驱动渲染，以单一 OpenSpec change `guide-five-gate-pipeline-ux` 落地。
> 归档：2026-12-30

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [plugin-first-run-and-guide-ux.md](plugin-first-run-and-guide-ux.md) | 三条反馈的证据核对、GuidePage 问题清单与三个改版方向（推荐 A） | 2026-12-30 |

## 资产组

- `ux/`：**v4「5 关硬核推演流水线现场解剖」交互原型**（`index.html` + `prototype.css` + `prototype.js`；浏览器直接打开 `index.html`）。把 BizSim 真正建立信赖的 **5 道硬核治理门禁**做成唯一主骨架（① 拆依据·签字冻结 → ② What-If 程序引擎实算 → ③ 隔离反方事前验尸与压力回灌 → ④ 三席专家分歧保留 → ⑤ 全链溯源简报与人类拍板），每关左说铁律、右放 3 个跨行业真实案例的可交互硬核工件。

请打开 `ux/index.html` 顺着第 1→5 关实际点一遍（也可切 3 个案例），确认这个硬核方向是否对味；本 thread 仍为 `调研中`。
