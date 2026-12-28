---
status: 已定性
opened: 2026-12-28
review: agent
reviewed: 2026-12-28
reviewer: planning-agent
review_note: V2 deep diagnosis cross-checked live AST, 32 gates, 443 tests, vendor/dsh, and 7 organic eval transcripts; promoted into 4 serial wave issues.
---

# 06-what-and-eval-not-how 思想采纳与本仓质量范式重构：对照 06-what-and-eval-not-how（及 Matt Pocock 技能体系），面对历史 1,195 个 Bug 与 2026-12-27 真模型 organic eval 9.5% 通过率的现状，本仓在硬功夫、流程、改码思路与智能体质量观上卡在哪里，如何根本改观而非再做一轮流程加法？

> 问题：对照 06-what-and-eval-not-how（及 Matt Pocock 技能体系），面对历史 1,195 个 Bug 与 2026-12-27 真模型 organic eval 9.5% 通过率的现状，本仓在硬功夫、流程、改码思路与智能体质量观上卡在哪里，如何根本改观而非再做一轮流程加法？
> 消费者：用户委托（2026-12-28）
> 产出的卡：[2026-12-28-eval-live-wiring-and-oracle-truth](../../_archive/issues/2026-12-28-eval-live-wiring-and-oracle-truth.md) · [2026-12-28-agent-ux-schema-clarity-and-cut-the-how](../../_archive/issues/2026-12-28-agent-ux-schema-clarity-and-cut-the-how.md) · [2026-12-28-deep-seams-scc-collapse-and-two-axis-review](../../_archive/issues/2026-12-28-deep-seams-scc-collapse-and-two-axis-review.md) · [2026-12-28-test-replace-dont-layer-retirement](../../_archive/issues/2026-12-28-test-replace-dont-layer-retirement.md)
> 结论：已定性并显性拆为 4 张串行 Wave issue（先修量尺采集干净真模型基线 → 修提示词/schema 并做真模型 `--compare` → 破 38 文件 SCC/4 条反向边并升级双轴审查 → 退役假 React `client-hooks` 测试并禁新 `round<N>-*`）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [what-and-eval-not-how-paradigm-shift.md](what-and-eval-not-how-paradigm-shift.md) | 活文档（V2 深度定案版）：V1→V2 四项纠偏、四根支柱根因总账、7 项自主决断的长期架构决策、4 波推进蓝图与唯二 `class: protected` 战略分叉 | 2026-12-28 |
| [2026-12-28-repo-diagnosis-and-06-mapping.md](2026-12-28-repo-diagnosis-and-06-mapping.md) | 时点记录（V2）：HEAD `252bcdd9` 实时 AST 导入图与单边破环发现、85.7K 元机器 A/B 桶解剖、443 测试真实 Seam 耦合审计、`vendor/dsh` 443 包原生能力对照、Matt `06`+`01–05` 完整映射与 6 项上游局限 | 2026-12-28 |
| [2026-12-28-live-eval-transcript-autopsy.md](2026-12-28-live-eval-transcript-autopsy.md) | 时点记录：`2026-12-27` 首次真模型 `organic` eval 7 份原始 transcript 与 `2026-11-29` 两份报告逐工具调用尸检（Disease A 五项基建自相矛盾 vs Disease B 三项产品/提示词缺陷） | 2026-12-28 |
