---
status: 已定性
opened: 2026-12-26
review: agent
reviewed: 2026-12-26
reviewer: agent
review_note: 
---

# first-run-trust-and-brand-ux：面向首次打开 BizSim 的中国中小企业主（小老板），如何在不改 vendor/dsh 且遵守 R-NNN 护栏的前提下，把左上角品牌升级为中英双语锁标，并用低噪高说服力的 UX 手段消除首屏黑盒魔术感、在 60 秒内建立对推演原理与结论靠谱度的真实信任？

> 问题：面向首次打开 BizSim 的中国中小企业主（小老板），如何在不改 vendor/dsh 且遵守 R-NNN 护栏的前提下，把左上角品牌升级为中英双语锁标，并用低噪高说服力的 UX 手段消除首屏黑盒魔术感、在 60 秒内建立对推演原理与结论靠谱度的真实信任？
> 消费者：[2026-12-26-ux-v9-first-run-trust-and-brand](../../issues/2026-12-26-ux-v9-first-run-trust-and-brand.md)（用户 2026-12-26 插件首见反馈）
> 产出的卡：[2026-12-26-ux-v9-first-run-trust-and-brand](../../issues/2026-12-26-ux-v9-first-run-trust-and-brand.md)
> 结论：已定性（Owner 结合「主台极净、不吓跑老板」原则，完成 4 套基于真实 DSH 槽位的信息架构对比，推荐 **IA-1（极净主 Tab + 左下角 `sidebar.footer.action` 入口 + 独立 `main` 主页面「推演原理与示例」+ `conversation.hero.options` 轻文字链）**，并保留 **IA-2（左上角 `sidebar.panellist` 独立导航 Tab）** 作为零成本切换备选；左上角 `sidebar.brand.name` 定案单行双语锁标 `商业推演 · BizSim`（`en` 保持 `BizSim`）；3 秒成品标本随包固化经 `bsim check` 验证的只读包并复用原生 `DecisionView`。已产出 `待落地` Issue `2026-12-26-ux-v9-first-run-trust-and-brand` 拆 2 个串行 `contract` 变更）
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [first-run-trust-and-brand-ux.md](first-run-trust-and-brand-ux.md) | 活文档：UX v7→v8→kickoff→v9 演进定位、`sidebar.brand.name` 240px/56px 精确几何与 4 锁标对比、DSH `sidebar.footer.action` / `sidebar.panellist` / `main` 源码核验、4 套信息架构方案深度对比（IA-1 左下角+独立页 vs IA-2 左上独立Tab vs IA-3 融入案件厅 vs IA-4 主台原位对照）与 3 秒原生只读成品标本架构 | 2026-12-26 |

## 资产组

- `ux/`：UX v9 信息架构交互对照原型（`ux/index.html` + `ux/ux-v9.css` + `ux/ux-v9.js`，零外部依赖，双击即开）。支持同台切换 `现状 (v8)` / `IA-1 推荐（左下角入口 + 独立页）` / `IA-2（左上独立 Tab）` / `IA-3（融入案件厅）` / `IA-4（主台原位对照）`，实时切换 4 种左上角中英 Logo 锁标与 56px 折叠态、体验独立「推演原理与示例」主页面与可拖动滑块重算的「社区咖啡 10 店扩张」原生决策台标本，支持 1280/390 视口、明暗主题、中英文及 `🔍 槽位透视`。
