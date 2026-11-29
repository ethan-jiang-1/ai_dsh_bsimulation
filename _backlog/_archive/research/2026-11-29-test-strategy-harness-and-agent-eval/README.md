---
status: 已定性
opened: 2026-11-29
review: agent
reviewed: 2026-11-29
reviewer: agent
review_note: 
---

# test-strategy-harness-and-agent-eval：对照 RE-01/RE-02/RE-04 与 vendor/dsh 原生能力，在首轮测试治理之后，本仓测试资产、防线闭环与 BizSim 多智能体本体评测还缺什么，如何以最薄的 DSH-native 方案分期落地？

> 问题：对照 RE-01/RE-02/RE-04 与 vendor/dsh 原生能力，在首轮测试治理之后，本仓测试资产、防线闭环与 BizSim 多智能体本体评测还缺什么，如何以最薄的 DSH-native 方案分期落地？
> 消费者：[2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard](../../issues/2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard.md)、[2026-11-29-dsh-native-bizsim-agent-eval-mvp](../../issues/2026-11-29-dsh-native-bizsim-agent-eval-mvp.md)、[2026-11-29-harness-rule-metabolism-and-output-backpressure](../../issues/2026-11-29-harness-rule-metabolism-and-output-backpressure.md)
> 产出的卡：[2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard](../../issues/2026-11-29-test-asset-portfolio-escape-ledger-and-baseline-guard.md)、[2026-11-29-dsh-native-bizsim-agent-eval-mvp](../../issues/2026-11-29-dsh-native-bizsim-agent-eval-mvp.md)、[2026-11-29-harness-rule-metabolism-and-output-backpressure](../../issues/2026-11-29-harness-rule-metabolism-and-output-backpressure.md)
> 结论：已将 RE-01/02/04 与 DSH 核心律条内化至 CHARTER §14 与 openspec/policies/agent-eval-and-harness.md；本仓在首轮治理后代码测试与 Coding Harness 已达准 L2+，真正空白在 L3→L4 之间的 L3.5 BizSim 多智能体本体评测，次级缺口在历史缺陷逃逸账本/基线防放宽与规则新陈代谢/输出背压；vendor/dsh 6 大核心包可在纯 Node 22 直接复用，派生 3 张独立 goal-driven 待落地 Issue 分期推进。
> 归档：2026-11-29

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [test-strategy-harness-and-agent-eval.md](test-strategy-harness-and-agent-eval.md) | 主分析（活文档）：承接首轮测试治理成果，对照 RE-01/02/04 盘点三维缺口、宪章内化落点、vendor/dsh 原生复用矩阵与 3 张 goal-driven Issue 拆解 | 2026-11-29 |
| [2026-11-29-dsh-eval-primitives-and-gap-baseline.md](2026-11-29-dsh-eval-primitives-and-gap-baseline.md) | 时点基线记录：`HEAD 62886052` 下的 208 套件/54 变异体/311 归档 Bug/45KB 模型面基线与 DSH 6 包纯 Node 22 导入实测 | 2026-11-29 |
