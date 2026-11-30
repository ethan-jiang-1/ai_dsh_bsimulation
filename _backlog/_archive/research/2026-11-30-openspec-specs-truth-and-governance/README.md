---
status: 已定性
opened: 2026-11-30
review: agent
reviewed: 2026-11-30
reviewer: subagent:f05d6ca0-2e85-4db7-824e-85b2c8102bb2
review_note: All 4 spawned issues landed, independently reviewed, and archived (Phase 1 control-plane + anti-drift gates, Phase 2 D150 rebaseline + agent/orchestration dual-track sync)
---

# OpenSpec 规格真相、DSH 智能体双面同步与存量重基线：如何结合 DSH 插件双面架构与 OpenSpec 2.1.1 原生机制，先建防线管住今后增量（代码+提示词同步、去 bugfix 污染、防噪声），再对存量 327 条 openspec/specs 做受控重基线？

> 问题：如何结合 DSH 插件双面架构与 OpenSpec 2.1.1 原生机制，先建防线管住今后增量（代码+提示词同步、去 bugfix 污染、防噪声），再对存量 327 条 openspec/specs 做受控重基线？
> 消费者：[2026-11-30-openspec-control-plane-and-catalog](../../issues/2026-11-30-openspec-control-plane-and-catalog.md)（已结）、[2026-11-30-openspec-anti-drift-and-conformance-gates](../../issues/2026-11-30-openspec-anti-drift-and-conformance-gates.md)（已结）、[2026-11-30-openspec-specs-controlled-rebaseline](../../issues/2026-11-30-openspec-specs-controlled-rebaseline.md)（已结）、[2026-11-30-agent-surface-spec-and-dual-track-sync](../../issues/2026-11-30-agent-surface-spec-and-dual-track-sync.md)（已结）
> 产出的卡：[2026-11-30-openspec-control-plane-and-catalog](../../issues/2026-11-30-openspec-control-plane-and-catalog.md)（已结）、[2026-11-30-openspec-anti-drift-and-conformance-gates](../../issues/2026-11-30-openspec-anti-drift-and-conformance-gates.md)（已结）、[2026-11-30-openspec-specs-controlled-rebaseline](../../issues/2026-11-30-openspec-specs-controlled-rebaseline.md)（已结）、[2026-11-30-agent-surface-spec-and-dual-track-sync](../../issues/2026-11-30-agent-surface-spec-and-dual-track-sync.md)（已结）
> 结论：确立“先建今后防线（Issue 1 配对控制面 + `bizsim` schema 收紧 DAG、Issue 2 焊死全打包面监管/`x-conforms-to`/反污染/容量棘轮/递归嵌套底座）→ 再做存量受控重基线（Issue 3 按 5 域 17 能力两层嵌套无损压实 327→138 条并清退 7 条非产品需求与死版本，D150）→ 补齐模型可见面（Issue 4 完善 `agent/orchestration` 至 10 条并焊牢 5 Preset/11 Skill/40 Scaffold 双轨校验，全仓 140/140 确定性追溯）”的四卡路线，四张产出卡均已独立复核并归档。
> 归档：2026-11-30

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [`diagnosis-and-guardrails.md`](diagnosis-and-guardrails.md) | 现状 327 条 / 381 归档定量体检、DSH 插件双面架构与 OpenSpec 2.1.1 源码机理分析、4 张下游 Issue 防线设计 | 2026-11-30 |
| [`rebaseline-mapping.md`](rebaseline-mapping.md) | 目标 Capability Taxonomy 比选（方案 A 推荐 vs 方案 B）、327 条存量需求全量逐条处置台账（零遗漏）、受影响锚点清单 | 2026-11-30 |
