---
status: 已定性
opened: 2026-11-28
review: agent
reviewed: 2026-11-28
reviewer: agent
review_note: 已完成 HEAD 实图/实源诊断、vendor/dsh 103 槽位实源核验与 Decision Studio 交互原型，5 项设计分叉定案并收敛为 3 个有界 OpenSpec 变更产出待落地卡 2026-11-28-bizsim-decision-studio-and-native-ux
---

# BizSim 决策工作台 UX/UI 深度调研与 DSH 原生能力实验：如何跳出侧栏只读工程表单，充分利用 DSH 103 槽位与高阶原生原语，把 BizSim 演进为可视化、可溯源、可试算、且在多代理推演期现场可见的商业决策工作台？

> 问题：如何跳出侧栏只读工程表单，充分利用 DSH 103 槽位与高阶原生原语，把 BizSim 演进为可视化、可溯源、可试算、且在多代理推演期现场可见的商业决策工作台？
> 消费者：[2026-11-28-bizsim-decision-studio-and-native-ux.md](../../issues/2026-11-28-bizsim-decision-studio-and-native-ux.md)
> 产出的卡：[2026-11-28-bizsim-decision-studio-and-native-ux.md](../../issues/2026-11-28-bizsim-decision-studio-and-native-ux.md)
> 结论：已通过 HEAD 源码与 14 张实景截图定位第一轮 UX 改造后的 7 项组件/视觉缺陷，并逐一实源核验 `vendor/dsh` 103 个槽位与扩展点（确认 `tool.call.toolview`、`ConvViewOwnerProps.openView` + `inputActions.setDraft`、`conversation.input.dock`、`sidebar.right.tab.document.actions` 与 `HoverCard`/`SegmentedControl`/`DisclosureRow` 为绿灯，同时避开已被占用的 `sidebar.toggle.badge` 与仅按后缀匹配的 `documentPreviews` 劫持陷阱）；5 项设计分叉全部定案并通过浏览器交互原型验证，收敛为 3 个有界 `cockpit` 变更，由待落地卡 [2026-11-28-bizsim-decision-studio-and-native-ux.md](../../issues/2026-11-28-bizsim-decision-studio-and-native-ux.md) 承接（该卡 2026-11-28 已结并归档，三个变更均已归档）。
> 归档：2026-12-02

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [01-ux-audit-and-journey-frictions.md](01-ux-audit-and-journey-frictions.md) | 现状全面诊断：7 项实图/实源证实的视觉与组件缺陷 + 5 个商业决策核心断点 + 客户端模块/行数预算盘点 | 2026-11-28 |
| [02-dsh-advanced-primitives-and-host-gaps.md](02-dsh-advanced-primitives-and-host-gaps.md) | `vendor/dsh`（`dsh-v0.2.1-rc.5`）103 槽位与高阶原语实源盘点、绿/黄/红灯能力地图、4 项上游 DSH Host 缺口清单 | 2026-11-28 |
| [03-decision-studio-and-ux-blueprint.md](03-decision-studio-and-ux-blueprint.md) | 目标 UX 架构蓝图（Decision Studio、Live Expert Room、Cases IA、5 项设计分叉定案、3 个有界 OpenSpec 变更契约与 `detail=studio` 数据结构） | 2026-11-28 |

## 草稿与交互原型（`candidates/`，不计入材料表）

- [candidates/decision-studio-prototype.html](candidates/decision-studio-prototype.html)：零外部依赖、可在浏览器直接打开审阅的交互原型（基于真实 DSH 亮/暗 token 与跨境 SaaS 扩张真实感案例数据，完整演示 Decision Studio 敏感度龙卷风图 + 同构只读 What-If 滑杆试算 + 4 席位专家评审团矩阵 + `B-*` 悬停溯源卡、Live Expert Room 聊天区多代理角色卡 + 空白会话 `input.dock` 快速启动条 + 修复后的 Grid `SegmentedTabs` + 卡片式设置、`ui-schedule` 对齐的 Cases 列表/详情，以及改造前后对比）。
