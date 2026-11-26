---
status: 已定性
opened: 2026-11-26
review: agent
reviewed: 2026-11-26
reviewer: agent
review_note: 已完成 vendor/dsh 与 packages/bizsim-pack 源码级实证核验，4 项设计分叉受托拍板定案，产出待落地卡 2026-11-26-cockpit-native-ux-elevation
---

# DSH 原生能力深挖与 BizSim 体验/UI 跃升：如何不魔改 DSH、严格站在 DSH 原生扩展面上，把 BizSim 的体验与 UI 拉高到旗舰级商业决策工作台，并在 DSH 后续版本升级时自然继承宿主能力？

> 问题：如何不魔改 DSH、严格站在 DSH 原生扩展面上，把 BizSim 的体验与 UI 拉高到旗舰级商业决策工作台，并在 DSH 后续版本升级时自然继承宿主能力？
> 消费者：[2026-11-26-cockpit-native-ux-elevation.md](../../_archive/issues/2026-11-26-cockpit-native-ux-elevation.md)
> 产出的卡：[2026-11-26-cockpit-native-ux-elevation.md](../../_archive/issues/2026-11-26-cockpit-native-ux-elevation.md)
> 结论：已通过 vendor/dsh 与 packages/bizsim-pack 源码核验，确认不魔改 DSH 即可通过 ui-primitives 薄适配、原生文档预览、左栏 Cases 主面板 + 右栏合一 BizSim、对话流增量挂槽与可选 ctx.inject 事件刷新实现体验与 UI 全面跃升；4 项分叉全部定案并收敛为 3 个有界 OpenSpec 变更转入待落地卡 2026-11-26-cockpit-native-ux-elevation。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-native-capability-atlas.md](dsh-native-capability-atlas.md) | `vendor/dsh` 原生能力图谱：平台模块、`ui-primitives`、令牌、Slot、服务、实时通道与标杆插件 | 2026-11-26 |
| [current-ux-diagnosis.md](current-ux-diagnosis.md) | 当前 BizSim UX/UI 实证诊断：断令牌 Bug、灰方块、折叠盲区与能力闲置矩阵 | 2026-11-26 |
| [upgrade-safety-and-feasibility.md](upgrade-safety-and-feasibility.md) | 不魔改与 DSH 升级自然继承可行性审计（Green/Yellow/Red 分级、降级防线与激活保障） | 2026-11-26 |
| [ux-ui-elevation-blueprint.md](ux-ui-elevation-blueprint.md) | 体验与 UI 跃升蓝图：目标信息架构、视觉升级清单、3 个 OpenSpec 变更收束、4 项定案分叉与接口速查 | 2026-11-26 |
