---
status: 已定性
opened: 2026-11-11
review: agent
reviewed: 2026-11-11
reviewer: independent-subagent
review_note: 独立复核确认 F1/F2/F4；F3 修正为双 writer CAS；PEV gate A1/A3、goal 创建、固定 subagent 组合由实验记录支持。
---

# BizSim 编排面与 DSH 原生原语：按通道、合同、证据三层的对照

> 问题：DSH 的委派/编排原语各自保证什么；BizSim 把 run 编排放在了哪条通道、哪层合同；哪些是 DSH 的能力缺口、哪些是本仓的设计缺口，先改哪个？
> 消费者：[仓库 owner（本轮直接请求）](../../../../AGENTS.md)
> 产出的卡：[pev-evidence-contract](../../../_archive/issues/2026-11-11-pev-evidence-contract.md)、[worker-topology-native](../../../_archive/issues/2026-11-11-worker-topology-native.md)、[run-goal-contract](../../../_archive/issues/2026-11-11-run-goal-contract.md)
> 结论：当前 PEV gate 是形状 gate（空 hooks/空诊断/第 4 次 pass 都能过），goal 只能在首个 human turn 创建，固定 subagent 角色组合已用真实 header 证明；按 worker topology → PEV evidence → run goal 三张卡改造。
> 归档：2026-11-11

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-11-orchestration-native-fit.md](2026-11-11-orchestration-native-fit.md) | 活文档：DSH 原语 → BizSim 诉求 → 本仓 as built → 对照表 → G1–G6 → 处置顺序 | 2026-11-11 |
| [2026-11-11-pev-orchestration-design.md](2026-11-11-pev-orchestration-design.md) | PEV 转型设计：原意图合同、现状、目标编排、PEV 循环、goal/HITL、workflow/team 定位、三张 issue 地图、验收测试 | 2026-11-11 |
| [2026-11-11-experiment-record.md](2026-11-11-experiment-record.md) | 实验记录：PEV gate 证伪（A1–A5）、goal 创建/round 探针（B1–B3）、固定 subagent 组合（C1–C4） | 2026-11-11 |
| [2026-11-11-teammate-face-observation.md](2026-11-11-teammate-face-observation.md) | 时点记录：`case-operator-1` 三个 teammate 的 header、工具面、persona 与 Lead 的派工顺序 | 2026-11-11 |
| [2026-11-11-independent-review.md](2026-11-11-independent-review.md) | 独立复核：F1/F2/F4 确认，F3 修正为 CAS 竞态，补 G7–G9 | 2026-11-11 |
