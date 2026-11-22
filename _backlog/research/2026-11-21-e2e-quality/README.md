---
status: 调研中
opened: 2026-11-21
---

# 端到端质量评估：在预防性单一拥有者改造之后，端到端用户旅程能否比探索测试更有效地暴露近期改动引入的回归？

> 问题：在预防性单一拥有者改造之后，端到端用户旅程能否比探索测试更有效地暴露近期改动引入的回归？
> 消费者：[2026-11-21-preventive-single-owners](../../_archive/issues/2026-11-21-preventive-single-owners.md)（已归档）
> 产出的卡：第一轮 BUG-184..190（7 个；185 仍 `需要人`）；第二轮 BUG-192..198（7 个；192/198 同一 G18 读簇，193 独立 workspace 边界）；BUG-191 由用户发现并修复
> 结论：两轮共登记 14 个缺陷（P1 × 5、P2 × 9，未计 191）；第二轮 7 个再次集中在“同一事实的多个消费者”（FINAL 读、workspace/runs symlink、settings 读失败、null brief、坏卡片、spec/README 漂移）。端到端有效，但仍未形成 keyless CI，并发/真实 turn 仍是盲区。
> 修复计划：[2026-11-22-remediation-plan.md](2026-11-22-remediation-plan.md)（第一轮 7 卡，已执行）；
> 第二轮执行计划：[2026-11-22-repair-program-round2.md](2026-11-22-repair-program-round2.md)（7 卡 → 5 个 fix change + 1 个人类决策，待 goal 执行）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-21-e2e-matrix.md](2026-11-21-e2e-matrix.md) | E2E 设计：入口、状态矩阵、断言、场景 J1–J19、证据分级与不承诺项 | 2026-11-21（J15–J18 于 11-22 扩充） |
| [2026-11-21-e2e-run.md](2026-11-21-e2e-run.md) | 第一轮执行记录：入口、观察、缺陷与盲区 | 2026-11-21 |
| [2026-11-22-e2e-round2.md](2026-11-22-e2e-round2.md) | 第二轮：上一轮修复回归、J15–J18、7 个新缺陷与盲区 | 2026-11-22 |
| [2026-11-22-remediation-plan.md](2026-11-22-remediation-plan.md) | 修复次序、契约家族编组、流程门、系统视角、风险与 goal seed（草案） | 2026-11-22 |
| [2026-11-22-repair-program-round2.md](2026-11-22-repair-program-round2.md) | 第二轮 7 卡修复程序：本机复验、三类结构缺陷、5 个 change 的次序/契约/guard、流程保障、自主边界、完成判据 | 2026-11-22 |

## 边界

- 本轮只做 **观察与登记**：发现缺陷写 `_backlog/bugs/`，不改产品、不改测试、不开 fix change。
- “端到端”按本仓证据分级理解：真实浏览器/真实 npm 包/真实 `bsim` 入口的 **controlled observation**，
  不是 `pnpm verify` 的确定性门禁；不把一次绿色旅程写成 release 证据。
- 不评估模型答案质量（L3/L4 与人类评审），只评估页面、路由、CLI、安装和回放的**行为一致性**。
