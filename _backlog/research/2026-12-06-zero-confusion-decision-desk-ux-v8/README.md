---
status: 已定性
opened: 2026-12-06
review: agent
reviewed: 2026-12-06
reviewer: agent
review_note: 已完成 vendor/dsh 与 bizsim-pack 全桌面与全推演生命周期 20 项源码实证审计、8 条 Owner 拍板（含 ui-sidebar-files 与 permission 边界终裁）与高保真交互原型，产出 3 切片 Issue 2026-12-06-ux-v8-zero-confusion-decision-desk
---

# zero-confusion-decision-desk-ux-v8：UX v8 全旅程零困惑原生商业决策台

> 问题：在 UX v7 完成零阻力首屏入口之后，面向无 IDE/工作区/斜杠指令心智的商业决策者，BizSim 在推演全生命周期（启动→进行中→H0/H1/H2拍板→全景试算→交付→复盘）与全桌面（设置/+菜单/顶栏/右栏/案件库）还存在哪些 DSH 工程暴露面、自家多头冗余与体验断点？在不修改 vendor/dsh 且严守本仓所有 R-NNN 护栏的前提下，UX v8 应如何实现零困惑原生商业决策台？
> 消费者：用户调研委托（2026-12-06；顺接已归档的 UX v7 [`entry-ux-and-zero-workspace-friction`](../../_archive/research/2026-12-06-entry-ux-and-zero-workspace-friction/README.md)，面向商业推演自身问题域做第 8 代全桌面与全旅程极致 UI/UX 推敲）
> 产出的卡：[2026-12-06-ux-v8-zero-confusion-decision-desk](../../issues/2026-12-06-ux-v8-zero-confusion-decision-desk.md)
> 结论：已定性（产出 Issue `2026-12-06-ux-v8-zero-confusion-decision-desk`，拆分为 3 个 `contract` 变更：① `desk-native-purification`（`platform/deployment` + `platform/host-boundary`）：`ui-chat.performanceUsage: compact` + 声明式禁用 18 项纯 UI/开发者插件含 `ui-sidebar-files`，100% 锁死保留 `permission`、`tool-goal`、`tool-skill`、`tool-todo`、`shortcuts`、`ui-deliverables`、`ui-open-in-app`、`ui-sidebar-documentpreview`；② `desk-orthogonal-ia-and-live-run`（`cockpit/ui`）：三域正交、去幽灵 `decision` 分支与双 Tab 收敛、单行商业进度带并条件静默同槽 `TodoPanel`、推演中隐藏错位 `SettingsEntry`、消除双交付卡、`not_ready` 升级活推演现场卡、右栏 Guide `order: 5` 提权、稳定语义 CSS 隐藏设置/输入栏工程噪音；③ `desk-commercial-language-and-closures`（`cockpit/ui` + `cockpit/projection`）：14 处全界面双语商业词表净化与投影 KPI/商业问题主标题补齐、`Cases` 卡片 4 要素降噪、`Process` 去重、HITL 只读回对话拍板引导与只读单横幅收口；5 项上游硬边界诚实记录留待 DSH 演进）
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-06-bizsim-ux-v8-zero-confusion-decision-desk.md](2026-12-06-bizsim-ux-v8-zero-confusion-decision-desk.md) | UX v1→v7→v8 版本序列核查、BizSim vs 私人助理问题域本质分野、全桌面与全推演生命周期 20 项源码级实证盘点（P0–P3）、8 条 Owner 拍板、5 项诚实上游边界声明、门禁核验与 3 切片落地蓝图 | 2026-12-06 |

## 资产组

- `ux/`：UX v8 诚实高保真交互式 HTML 原型（`ux/index.html` + `ux/ux-v8.css`，同台一键对照 **UX v7 现状** vs **UX v8 目标态**，覆盖 6 大商业推演全生命周期场景、真实可拖动 What-If 敏感性试算、交互式 `⚙ 设置` / `+ /` 指令菜单 / `模型 ▾` 两级下钻、`🔍 透视：已清噪音 & 上游边界`、1280 桌面 / 390 窄屏与明暗主题切换）
