---
status: 已定性
opened: 2026-11-25
review: user
reviewed: 2026-11-26
reviewer: user
review_note: 非嵌套终端实测 sandbox-exec 返回 ok（排除 macOS 26 全局禁用）；dev 权限模式开关已于 0ffe828a/4b52f8c2/f06ac819 落地；上游 DSH 建议不在本仓范围，研究定性归档；另顺手修正 start/SKILL.md 的 H0 bsim CLI 路径指引
---

# dsh-sandbox-escalation：为什么一个纯读命令会被要求 danger-full-access，以及怎样把工作搬回可控工作区以避免这类审批

> 问题：为什么一个纯读命令会被要求 danger-full-access，以及怎样把工作搬回可控工作区以避免这类审批
> 消费者：本机 BizSim H0 operator run（session `<operator-run>`，2026-11-25；`/private/tmp` 下的非入库路径）
> 产出的卡：—
> 结论：已确认根因是受限/沙箱父进程拉起 dev host 导致的 macOS seatbelt 嵌套（2026-11-26 非嵌套终端实测 sandbox-exec 返回 ok，排除 macOS 26 整体禁用）；dev 持久化权限开关与文档已于 0ffe828a/4b52f8c2/f06ac819 落地；上游 DSH 改进建议不在本仓修改范围；candidates/scan-sandbox-failures.mjs 强依赖本机非入库日志，不升格为仓库门禁，随研究定性归档。
> 归档：2026-11-26

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [sandbox-escalation.md](sandbox-escalation.md) | 活文档：三条执行面、机制（代码坐标）、根因（嵌套 seatbelt）、成本量化、分层处置、零提权取证方法 | 2026-11-25 |
| [zero-escalation-playbook.md](zero-escalation-playbook.md) | 操作手册：决策树、把外部内容搬进工作区、一条命令完成 H0、反模式与验收清单 | 2026-11-25 |
| [2026-11-25-approval-timeline.md](2026-11-25-approval-timeline.md) | 时点记录：原始事件序列、探针输出、环境快照、未验证项 | 2026-11-25 |
