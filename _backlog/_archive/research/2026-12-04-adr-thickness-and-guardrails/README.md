---
status: 已定性
opened: 2026-12-04
review: user
reviewed: 2026-12-04
reviewer: human:user
review_note: 用户审阅 openspec/ 实测盘点后定性：确立 openspec/rejected/ 四格单权威、退役 docs/reference/decisions.md，并转出 1 张待落地落地 issue（2 changes）承载宪法、原则、纪律与流程防错
---

# ADR 厚实化与负向约束护栏：收归 `openspec/rejected/` 四格单权威、退役 `decisions.md`、事前防错

> 问题：如何在不破坏单次阅读上限、也不制造双源维护的前提下，让架构负向约束与淘汰路线具备可读厚度，如何承接历史 153 条决策与 462 个归档 `design.md`，并让 `_backlog` 与 `openspec` 事前暴露并约束禁区？
> 消费者：用户委托（2026-12-04 研究 ADR 厚度、禁区约束与历史/未来方案）
> 产出的卡：[_backlog/_archive/issues/2026-12-04-openspec-rejected-and-retire-decisions.md](../../issues/2026-12-04-openspec-rejected-and-retire-decisions.md)
> 结论：否定在 `docs/reference/` 新建 6 卷平行 ADR 的初稿；在 `openspec/` 下新增与 `specs/`、`policies/`、`triggers.md` 平级的 `openspec/rejected/<domain>.md`（6 域、`R-NNN` 编号、单卷 ≤ 35 KB、准入三问、显式推翻协议），确立 `openspec/` 四格单权威并原子退役 `decisions.md` (retired) 与 `decision-homes.md`；历史 `D1..D153` 按“正向毕业、负向提炼”分流并打捞近期未记 `D-*` 的承重 `Alternatives`，随后通过 2 个 OpenSpec 治理变更在 `_backlog` 与 `openspec` 接入事前防错护栏。
> 归档：2026-12-04

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-04-openspec-excavation-and-constitution.md](2026-12-04-openspec-excavation-and-constitution.md) | `openspec/` 全量实测盘点（6 类既有载体 + 上游 CLI 源码验证）与完整的四格单权威宪法、准入三问、五字段模板、推翻协议、流程纪律及全仓载体同步清单 | 2026-12-04 |
| [adr-thickness-and-guardrails.md](adr-thickness-and-guardrails.md) | 主分析（定性版）：根因诊断、含初稿淘汰在内的 6 方案对比、最终 `openspec/rejected/` 方案摘要与可证伪止损边界 | 2026-12-04 |
| [2026-12-04-historical-excavation.md](2026-12-04-historical-excavation.md) | 历史挖掘：D1–D153 全量出处盘点、15KB 零和压缩退化实证，及“正向毕业 + 负向提炼 + 打捞漏记归档”的三批承接方案 | 2026-12-04 |
| [2026-12-04-workflow-and-gate-audit.md](2026-12-04-workflow-and-gate-audit.md) | 消费面迁移与流程接缝：退役 `decisions.md` 涉及的全部门禁/契约测试清单，及 `_backlog` / `openspec` 事前防错挂钩设计 | 2026-12-04 |
