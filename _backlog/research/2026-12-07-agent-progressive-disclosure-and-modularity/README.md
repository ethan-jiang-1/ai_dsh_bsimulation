---
status: 调研中
opened: 2026-12-07
---

# 双智能体渐进披露与模块化治理调研：作为 DSH 插件与智能体仓库，长代码与长文档究竟卡在哪个智能体/哪一层，应该如何组合使用 Matt skills 与本仓既有门禁进行治理？

> 问题：作为 DSH 插件与智能体仓库，长代码与长文档究竟卡在哪个智能体/哪一层，应该如何组合使用 Matt skills 与本仓既有门禁进行治理？
> 消费者：—
> 产出的卡：—
> 结论：—
> 归档：—

## 阅读分流（零前置上下文读者从这里进）

本调研按**跨仓泛化层**与**BizSim 本仓特化层**拆成四份独立材料。通用手册已合流 **Matt Pocock 工程 Skill 套件**与 **`vendor/dsh` 原生治理方法及宿主 6 大运行时原语**，并把所有外部 Skill 的出处、触发权限、核心标尺及无外部安装时的兜底路径完整自包含写入泛化层：

- **其他 DSH 仓来借鉴（泛化核心）**：直接读 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md)（零 BizSim 绑定，自带四维盘点协议、Matt×DSH 合流路由与 4 槽接入清单）。
- **评估把这套方法升格为跨仓 Skill**：读 [skill-graduation-blueprint.md](skill-graduation-blueprint.md)（User-invoked 编排 Skill + 只读采集脚本 + `dsh-doc` 41 行路由样板 + 3 条实证门槛）。
- **看 BizSim 本仓实证与落地样例（特化层）**：再读 [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) 与 [bizsim-remediation-plan.md](bizsim-remediation-plan.md)。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) | `[跨仓泛化]` 合流 Matt 套件 × `vendor/dsh` 原生治理方法与 6 大宿主原语的通用手册、四维盘点协议与 4 槽接入清单 | 2026-12-07 |
| [skill-graduation-blueprint.md](skill-graduation-blueprint.md) | `[跨仓泛化]` Skill 升格蓝图：推荐形态、不升格红线与 3 条实证门槛 | 2026-12-07 |
| [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) | `[BizSim 特化]` 按四维协议进行的 2026-12-07 本仓实测体检与 5 个本地实证 | 2026-12-07 |
| [bizsim-remediation-plan.md](bizsim-remediation-plan.md) | `[BizSim 特化]` 4 槽本地适配填表、具体文件的拆/留清单与 P0/P1/P2 路线图 | 2026-12-07 |
