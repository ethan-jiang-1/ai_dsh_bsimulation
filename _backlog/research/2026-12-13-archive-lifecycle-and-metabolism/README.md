---
status: 已定性
opened: 2026-12-13
review: user
reviewed: 2026-12-13
reviewer: human:owner
review_note: OpenSpec Archive（O1–O5）与 Backlog Archive（B1–B4）两条独立路线均已由 Owner 拍板定稿，分别显性化为待落地 issue（openspec-archive-metabolism 与 backlog-archive-metabolism），待两张卡落地闭环后再整目录归档。
---

# 归档生命周期与自动化代谢：OpenSpec 与 backlog 归档必然无限增长：如何设计有逻辑、不丢审计底线、且今后可自动执行的归档代谢机制，使其长期不干扰日常开发、门禁与 AI 上下文？

> 问题：OpenSpec 与 backlog 归档必然无限增长：如何设计有逻辑、不丢审计底线、且今后可自动执行的归档代谢机制，使其长期不干扰日常开发、门禁与 AI 上下文？
> 消费者：[2026-12-13-frozen-archive-rescan-cost](../../issues/2026-12-13-frozen-archive-rescan-cost.md)、[2026-12-13-openspec-archive-metabolism](../../_archive/issues/2026-12-13-openspec-archive-metabolism.md)、[2026-12-13-backlog-archive-metabolism](../../_archive/issues/2026-12-13-backlog-archive-metabolism.md)、[T-033](../../../openspec/triggers.md)
> 产出的卡：[2026-12-13-openspec-archive-metabolism](../../_archive/issues/2026-12-13-openspec-archive-metabolism.md)、[2026-12-13-backlog-archive-metabolism](../../_archive/issues/2026-12-13-backlog-archive-metabolism.md)
> 结论：OpenSpec Archive（`openspec/changes/archive/`）与 Backlog Archive（`_backlog/_archive/`）按独立问题解耦治理，均采用物理 L0（有界热窗工作树）+ L1（单一机读冷账本 `ledger.json`，浅克隆零依赖）+ L2（Git 历史 `parentSha` 按需直达 `git show`）及 Fail-closed 确定性 GC 闭环，分别沉淀为 [2026-12-13-openspec-archive-metabolism](../../_archive/issues/2026-12-13-openspec-archive-metabolism.md)（`O1–O5`）与 [2026-12-13-backlog-archive-metabolism](../../_archive/issues/2026-12-13-backlog-archive-metabolism.md)（`B1–B4`）两张 `待落地` issue，待双卡均闭环后再整目录归档。
> 归档：—

说明：OpenSpec Archive（仅 OpenSpec 仓特有）与 Backlog Archive（通用仓库问题）作为两个独立问题分别剖析，已据此劈出上述两张独立 issue 卡各自推敲与落地。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [openspec-archive.md](openspec-archive.md) | 活文档（专题 1，已定稿）：OpenSpec Archive 的定位、四项实测、7 大 SDD 开源先例、`v2.1.1–v2.4.0` 原生兼容性与防困惑审计、6 处源码级解耦与定版 `O1–O5` / L0–L2 方案（已同步至 [2026-12-13-openspec-archive-metabolism](../../_archive/issues/2026-12-13-openspec-archive-metabolism.md)） | 2026-12-13 |
| [backlog-archive.md](backlog-archive.md) | 活文档（专题 2，已定稿）：Backlog Archive 分池策略、4 大开源先例、被否决方案及定版 L0/L1/L2 + `ledger.json` 架构（已同步至 [2026-12-13-backlog-archive-metabolism](../../_archive/issues/2026-12-13-backlog-archive-metabolism.md) `待落地`） | 2026-12-13 |
| [2026-12-13-archive-anatomy-and-coupling-baseline.md](2026-12-13-archive-anatomy-and-coupling-baseline.md) | 时点记录：两区实测体量、年龄分布、`STATUS.md`/delta/`escape-rate` 解剖、耦合清单与复算命令 | 2026-12-13 |
