---
status: 调研中
opened: 2026-12-07
---

# 双智能体渐进披露与模块化治理调研：DSH 插件仓如何合流 Matt 套件与 `vendor/dsh` 原生方法治理长代码与长文档，并沉淀跨仓可复用框架？

> 问题：作为 DSH 插件与智能体仓库，长代码与长文档究竟卡在哪个智能体/哪一层，如何合流 Matt skills、`vendor/dsh` 原生方法与目标仓既有门禁进行治理，以及其中哪些方法可沉淀为跨仓手册与可复用 Skill？
> 消费者：—
> 产出的卡：—
> 结论：—
> 归档：—

## 阅读分流（零前置上下文读者从这里进）

本调研按**跨仓泛化层**与**BizSim 本仓特化层**拆成四份独立材料，完整合流 **Matt Pocock 工程 Skill 套件**与 **`vendor/dsh` 原生治理方法及宿主运行时原语**，不依赖前置对话上下文即可独立阅读：

- **其他 DSH 仓直接借鉴（泛化核心）**：读 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md)（零 BizSim 绑定，含工具箱来源与兜底、宿主原语边界、四维盘点协议、Matt×DSH 路由与 4 槽接入清单）。
- **评估升格为跨仓 Skill**：读 [skill-graduation-blueprint.md](skill-graduation-blueprint.md)（User-invoked 编排 Skill + 零依赖扫描脚本 + `dsh-doc` 41 行路由样板 + 3 条实证门槛）。
- **看 BizSim 本仓实测与落地方案（特化样例）**：读 [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) 与 [bizsim-remediation-plan.md](bizsim-remediation-plan.md)。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) | `[跨仓泛化]` 合流 Matt 套件 × `vendor/dsh` 原生治理方法与宿主原语的通用手册、四维盘点协议与 4 槽接入清单 | 2026-12-07 |
| [skill-graduation-blueprint.md](skill-graduation-blueprint.md) | `[跨仓泛化]` Skill 升格蓝图：推荐骨架（含便携扫描脚本）、不升格红线与 3 条实证门槛 | 2026-12-07 |
| [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) | `[BizSim 特化]` 基线 `4beb17f6` 的四维实测体检、既有探针状态与 5 个本地实证 | 2026-12-07 |
| [bizsim-remediation-plan.md](bizsim-remediation-plan.md) | `[BizSim 特化]` 4 槽本地适配填表、按活跃热点税排序的拆/留清单与 P0/P1/P2 路线图 | 2026-12-07 |
