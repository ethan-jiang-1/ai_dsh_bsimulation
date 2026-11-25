---
status: 调研中
opened: 2026-11-25
---

# dsh-sandbox-escalation：为什么一个纯读命令会被要求 danger-full-access，以及怎样把工作搬回可控工作区以避免这类审批

> 问题：为什么一个纯读命令会被要求 danger-full-access，以及怎样把工作搬回可控工作区以避免这类审批
> 消费者：本机 BizSim H0 operator run（session `<operator-run>`，2026-11-25；`/private/tmp` 下的非入库路径）
> 产出的卡：—
> 结论：—（分析结论见 [sandbox-escalation.md](sandbox-escalation.md)；定性前不写一句话结论）
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [sandbox-escalation.md](sandbox-escalation.md) | 活文档：三条执行面、机制（代码坐标）、根因（嵌套 seatbelt）、成本量化、分层处置、零提权取证方法 | 2026-11-25 |
| [zero-escalation-playbook.md](zero-escalation-playbook.md) | 操作手册：决策树、把外部内容搬进工作区、一条命令完成 H0、反模式与验收清单 | 2026-11-25 |
| [2026-11-25-approval-timeline.md](2026-11-25-approval-timeline.md) | 时点记录：原始事件序列、探针输出、环境快照、未验证项 | 2026-11-25 |
