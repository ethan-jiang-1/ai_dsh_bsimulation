---
status: 调研中
opened: 2026-12-14
---

# single-agent-harness-borrowing：结合 DSH 原生能力与历史 Bug 考古，借鉴 single-agent-engineering 强化双系统质量

> 问题：围绕 `ai_dsh_bsimulation` 的「生产态研发 Harness」与「运行态 BizSim 插件 Harness」两套系统，如何以 `vendor/dsh` 原生能力为第一优先（先挖满原生，实在不够再补），结合 Git 历史 781 条漏网 Bug 的根因教训，从 `ai_dev_harness_testing/40-for-coding-agents/single-agent-engineering` 及其上游章节（`RE-01..RE-51`）精准借鉴高杠杆质量机制并守住显式克制边界？
> 消费者：用户委托（2026-12-14）
> 产出的卡：—
> 结论：—
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [single-agent-harness-borrowing.md](single-agent-harness-borrowing.md) | 主报告：双系统基线、DSH-First 借鉴原则、7 处一手代码盲区、生产态与运行态分波借鉴设计、显式克制边界与候选卡提案（活文档） | 2026-12-14 |
| [dsh-native-and-git-bug-archaeology.md](dsh-native-and-git-bug-archaeology.md) | 双底座实证：上篇深挖 `vendor/dsh` 原生组件/钩子/测试设施的「已用 / 闲置未用满 / 原生留白」三档地图；下篇考古 Git 历史 781 条漏网 Bug 的 6 条结构性根因（活文档） | 2026-12-14 |
| [upstream-mechanism-audit.md](upstream-mechanism-audit.md) | 逐章全量机制审计台账：覆盖 `BRIEF` / `probes-and-gates-map` / `MODEL` 及上游 `RE-01/02/03/11/12/21/22/31/41/51`，按「上游证据边界 × DSH 原生度 × 本仓现状 × 处置结论」1:1 建账（活文档） | 2026-12-14 |
