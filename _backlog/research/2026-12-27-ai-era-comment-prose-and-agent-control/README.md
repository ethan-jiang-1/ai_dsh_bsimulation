---
status: 已定性
opened: 2026-12-27
review: agent
reviewed: 2026-12-27
reviewer: subagent:a5ebefae
review_note: 两路独立只读红蓝对抗（蓝方 subagent:a5ebefae + 绿方 subagent:cfade4cd）+ 全仓 805 文件 AST 标定 + 800+ 历史逃逸考古 + ACH/Pre-Mortem 裁决收口，产出 2 张待落地 Issue（2026-12-27-agent-surface-truth-and-leak-guard 与 2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync）；Track 0 永久驳回，Track 3 锁入 L3.5 repeat>=3 消融前置门槛
---

# AI 编码时代的坏注释、反影子散文哲学与 Agent 控制流派对标：对照 pstack 08_why-no-comments、AI 时代低质量注释研究与主流 Agent 控制流派（含 DSH），本仓传统代码、智能体提示词/配置与流程文档三层现状如何，应汲取什么、警惕什么？

> 问题：对照 pstack 08_why-no-comments、AI 时代低质量注释研究与主流 Agent 控制流派（含 DSH），本仓传统代码、智能体提示词/配置与流程文档三层现状如何，应汲取什么、警惕什么？
> 消费者：用户委托（2026-12-27） · [2026-12-27-agent-surface-truth-and-leak-guard](../../issues/2026-12-27-agent-surface-truth-and-leak-guard.md) · [2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync](../../_archive/issues/2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync.md)
> 产出的卡：[2026-12-27-agent-surface-truth-and-leak-guard](../../issues/2026-12-27-agent-surface-truth-and-leak-guard.md) · [2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync](../../_archive/issues/2026-12-27-code-ast-jsdoc-truth-and-doc-fact-sync.md)
> 结论：历史逃逸考古证实 Plane 1 传统代码注释逃逸为 0 起、Plane 2 运行态提示词/手册脱节逃逸为 22+ 起，ACH 矩阵中 H1（确定性精准手术 + 零误报闭集锁）以 0 反证胜出；已拆分为两张 `待落地` Issue 推进存量修复与机械防复发（Track 0 永久驳回，Track 3 锁入 L3.5 `repeat >= 3` 对照消融前置门槛）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [ai-era-comment-prose-and-agent-control.md](ai-era-comment-prose-and-agent-control.md) | 活文档（v2 对抗裁决版）：AI 时代坏注释 9 类谱系与学术实证、七大 Agent 控制流派对标（含 DSH 与 pstack）、8 阶动手前验真框架与四轨收敛结论 | 2026-12-27 |
| [2026-12-27-repo-three-plane-audit.md](2026-12-27-repo-three-plane-audit.md) | 时点记录（v2）：HEAD `f35ca518` 逃逸缺陷历史考古、TS AST 悬空 JSDoc 正反标定、三层逐行源码实证与 v1 偏差纠偏台账 | 2026-12-27 |
| [2026-12-27-red-blue-adjudication-and-validation.md](2026-12-27-red-blue-adjudication-and-validation.md) | 时点记录：两路独立只读红蓝对抗交锋裁决、ACH 竞争性假设证伪矩阵、事前验尸（Pre-Mortem）与动手前验真门槛（Kill Criteria） | 2026-12-27 |
