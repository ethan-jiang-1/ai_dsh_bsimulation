---
status: 已定性
opened: 2027-01-01
review: skipped
reviewed: 2026-12-31
reviewer: 
review_note: 研究结论由 0.7.4 的发布复盘与 tsc 复现实验支撑；实现归 issue 2027-01-01-release-evidence-in-the-loop。
---

# 发布流程：证据为什么这么贵：为什么 0.7.4 的发布要跑 5 轮全量预检、还被 CI 判为不可复现？发布证据应该由谁、在什么时候、以什么成本产生？

> 问题：为什么 0.7.4 的发布要跑 5 轮全量预检、还被 CI 判为不可复现？发布证据应该由谁、在什么时候、以什么成本产生？
> 消费者：[2027-01-01-release-evidence-in-the-loop](../../issues/2027-01-01-release-evidence-in-the-loop.md)
> 产出的卡：[2027-01-01-release-evidence-in-the-loop](../../issues/2027-01-01-release-evidence-in-the-loop.md)
> 结论：发布慢的根因是证据在发布时现造、门禁不在循环里、检查依赖动作之后的结果；长线做法是证据属于树（CI 一次）、发布只做机械的 artifact 事实检查。0.7.4 的 CI 红是 tsc 增量声明生成的 union 顺序不可复现（已由 0.7.5 的 `tsc -b --force` 修复）。
> 归档：2027-01-01

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2027-01-01-release-flow-evidence.md](2027-01-01-release-flow-evidence.md) | 0.7.4 发布复盘：5 轮预检的成本、五条设计结论与长线方向 | 2027-01-01 |
| [2027-01-01-artifact-reproducibility.md](2027-01-01-artifact-reproducibility.md) | CI 判红的根因实验：tsc 增量声明生成的 union 顺序 | 2027-01-01 |
