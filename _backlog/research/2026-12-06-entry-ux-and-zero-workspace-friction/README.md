---
status: 已定性
opened: 2026-12-06
review: agent
reviewed: 2026-12-05
reviewer: agent
review_note: 已完成 vendor/dsh 与 bizsim-pack 全源码核验（含 ui-settings.enabled:false / ui-open-in-app / setTitle / stores.ts）与 10 状态 UX 矩阵，Owner 拍板 4 项决策并输出 Issue 2 两变更蓝图
---

# entry-ux-and-zero-workspace-friction：面向没有「工作区 / 预设 / 权限 / 斜杠指令」概念的普通商业用户，BizSim 当前入口体验存在哪些结构性摩擦？在不改 vendor/dsh 且遵守既有护栏的前提下，如何把首屏打磨到接近极致，又有哪些能力应沉淀为 DSH 上游诉求？

> 问题：面向没有「工作区 / 预设 / 权限 / 斜杠指令」概念的普通商业用户，BizSim 当前入口体验存在哪些结构性摩擦？在不改 vendor/dsh 且遵守既有护栏的前提下，如何把首屏打磨到接近极致，又有哪些能力应沉淀为 DSH 上游诉求？
> 消费者：用户调研委托（2026-12-06；继 [single-role-preset-surface](../../_archive/research/2026-12-06-single-role-preset-surface/README.md) 后，对 BizSim 全入口首屏与去工作区化做极致 UI/UX 审计）
> 产出的卡：[2026-12-06-entry-ux-and-zero-workspace-friction](../../issues/2026-12-06-entry-ux-and-zero-workspace-friction.md)
> 结论：已定性（紧随 Issue 1 串联产出 Issue 2，拆分为 2 个 `contract` 变更：① `entry-de-ide-and-managed-workspace`（`platform/host-boundary` + `platform/deployment`）：禁用 `ui-permission`、设 `ui-settings: { enabled: false }` 隐代码 Diff 且保留 `ui-open-in-app`、`workspace.setTitle('BizSim')`（带重名守卫）消除 `default-bsim-workspace` 裸串、通用 `default-workspace` 改去黑话一键切换；② `entry-concierge-polish`（`cockpit/ui`）：抽离 `syncSettingsLocale` 为无 UI 副作用、空白态隐藏 `SettingsEntry` 与重复文件夹按钮、在 `conversation.input.dock` 与 `conversation.hero.options` 落地 **UX v7 方案 A（幕僚三路微卡 + 右对齐历史案件/节奏入口 + `inputActions.submit()` 一键示例直跑）** 并按 0 案隐藏简报断链、重塑 `Cases` 空态去工作区化，按 10 状态 UX 矩阵与 `ux/index.html` 原型验收；Tier 3 的 4 项宿主底座能力留待 DSH 上游演进）
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-06-entry-ux-and-zero-workspace-friction.md](2026-12-06-entry-ux-and-zero-workspace-friction.md) | 全入口首屏 UI/UX 源码级审计（含 UX v1→v6→v7 演进定位、`ui-settings`/`ui-open-in-app`/`stores.ts`/`setTitle`）、六大结构性摩擦、三层可行性矩阵、10 状态 UX 矩阵、Owner 定论与 Issue 2 两变更蓝图 | 2026-12-06 |

## 资产组

- `ux/`：UX v7 交互式 HTML 原型工作台（`ux/index.html` + `ux/dsh-shell.css`，严格使用 100% 可落地 DSH 真实槽位并带「槽位透视」开关，同台对照当前 `V6 现状` 与 `A 幕僚三路微卡 [Owner 定案]` / `B 单焦投放带` / `C 极净胶囊`、6 类核心场景、1280 桌面 / 390 窄屏、明暗主题与中英双语切换）
