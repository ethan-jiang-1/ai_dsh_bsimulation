---
status: 已定性
opened: 2026-12-06
review: user
reviewed: 2026-12-07
reviewer: human:bowhead
review_note: 0.2.2 host migration (dsh-0-2-2-host-migration) and consumer issue 2026-12-06-dsh-0-2-2-migration have landed and archived; user confirmed archiving the research thread.
---

# dsh-0-2-2-upgrade-assessment：是否应立刻升级全局 DSH 到 0.2.2，以及将 vendor/dsh 与 bizsim-pack 从 0.2.1-rc.5 升级到 0.2.2-rc.5 的风险、障碍与迁移路线是什么？

> 问题：是否应立刻升级全局 DSH 到 0.2.2，以及将 vendor/dsh 与 bizsim-pack 从 0.2.1-rc.5 升级到 0.2.2-rc.5 的风险、障碍与迁移路线是什么？
> 消费者：[2026-12-06-dsh-0-2-2-migration](../../issues/2026-12-06-dsh-0-2-2-migration.md)
> 产出的卡：[2026-12-06-dsh-0-2-2-migration](../../issues/2026-12-06-dsh-0-2-2-migration.md)
> 结论：已完成阶段一实测（`upgrade/dsh-0.2.2` 干净同步 `vendor/dsh` 至 `dsh-v0.2.2-rc.5`、`build:artifacts` 8/8 全绿、2413 用例 2403 PASS / 10 FAIL 且 10/10 命中预审 P0、typecheck PASS、whole-client 10/11 PASS）、7 组上游升级指南逐篇复核、CI/Node 24.9+ 断层排查及 5 项长远架构定案（`0.6.0` + `Node >=24.9.0`、跟随 `fs-observation-policy` 关闭、显式 `interrupt: false`、禁用 `skill-office` / `ui-agent-team` / `ui-brand-official`）；已全部显性化为就绪 Issue `2026-12-06-dsh-0-2-2-migration`。
> 归档：2026-12-07

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-0-2-2-upgrade-assessment.md](dsh-0-2-2-upgrade-assessment.md) | 深度审计 + 阶段一实测红榜 + 7 组升级指南复核 + 5 项长远架构定案与五工作流彻底迁移方案 | 2026-12-06 |
