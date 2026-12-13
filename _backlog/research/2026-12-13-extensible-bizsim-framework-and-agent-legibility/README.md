---
status: 已定性
opened: 2026-12-13
review: agent
reviewed: 2026-12-13
reviewer: agent
review_note: 已完成两轮架构研究与源码/门禁验真并按项目发起人授权切分为 4 张分波次演进 Issue（Wave 1 已进待落地，Waves 2-4 保留推敲中以守依赖次序）；各产出的卡将在各自 OpenSpec 变更中独立承载实施与复核（含 Wave 2 protected 变更人审）
---

# 面向后续演进的 BizSim 柔韧扩展框架与 Fresh Agent 显性化设计：如何将本仓隐性定制知识充分显性化，并基于 DSH 原生插件与编排原语，把治理内核与具体商业模拟方法解耦，以低摩擦支持 What-If 之外的多范式 BP 商业模拟与 Fresh Agent 后续定制？

> 问题：如何将本仓隐性定制知识充分显性化，并基于 DSH 原生插件与编排原语，把治理内核与具体商业模拟方法解耦，以低摩擦支持 What-If 之外的多范式 BP 商业模拟与 Fresh Agent 后续定制？
> 消费者：[Wave 1: 显性化与公式收敛（已结）](../../_archive/issues/2026-12-13-customization-legibility-and-formula-single-source.md)、[Wave 2: SimulationMethod 与 ctx.bizsim（已结）](../../_archive/issues/2026-12-13-simulation-method-registry-and-host-service.md)、[Wave 3: multi-period-cashflow（已结）](../../_archive/issues/2026-12-13-multi-period-cashflow-simulation-method.md)、[Wave 4: Lead Typed Tools](../../issues/2026-12-13-dsh-typed-tools-for-simulation-loop.md)
> 产出的卡：[2026-12-13-customization-legibility-and-formula-single-source（已结）](../../_archive/issues/2026-12-13-customization-legibility-and-formula-single-source.md)、[2026-12-13-simulation-method-registry-and-host-service（已结）](../../_archive/issues/2026-12-13-simulation-method-registry-and-host-service.md)、[2026-12-13-multi-period-cashflow-simulation-method（已结）](../../_archive/issues/2026-12-13-multi-period-cashflow-simulation-method.md)、[2026-12-13-dsh-typed-tools-for-simulation-loop](../../issues/2026-12-13-dsh-typed-tools-for-simulation-loop.md)
> 结论：采用仓内演进的“不可变治理内核 + 五个正交定制面（方案 A+B 为主、精选 D）”架构：以 docs/engineering/ 定制地图/SOP 与源码生成目录实现 Fresh Agent 显性化，以三层同构 SimulationMethod 注册表与零依赖 ctx.bizsim 解耦模拟范式，选定 multi-period-cashflow 为 BP 第二方法，并在 R-014 双重隔离守卫下为模拟内循环暴露最小 Lead 专用 Typed Tools；落地切分为 4 张顺序演进 Issue（Wave 1 先行进待落地，Waves 2–4 按依赖保序推敲）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [extensible-bizsim-framework-and-agent-legibility.md](extensible-bizsim-framework-and-agent-legibility.md) | 架构体检、DSH 能力映射、A/B/C/D 方案对比、BP 第二方法选型与双智能体 Typed Tool 评估（活文档） | 2026-12-13 |
| [2026-12-13-technical-seam-and-issue-blueprint.md](2026-12-13-technical-seam-and-issue-blueprint.md) | 源码与门禁验真、三层同构契约、multi-period-cashflow 最小规格与 4 张待立 Issue 蓝图 | 2026-12-13 |
