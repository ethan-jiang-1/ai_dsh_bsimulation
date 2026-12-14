---
status: 已定性
opened: 2026-12-14
review: agent
reviewed: 2026-12-14
reviewer: agent:lead
review_note: 用户 2026-12-14 确认本轮收题并授权归档；7 张产出卡（BUG-781..787）已随 command-commit-integrity / write-failure-identity 落修归档，单卡复核由 reviewer-cci / reviewer-787 独立完成；A/B 矩阵最小切片已在 spec lane；A–D 完整矩阵未立卡，结论留在材料 §7–§8，后续需要时另起 issue。
---

# Why the 750-780 wave escaped and what test-asset unit stops the next one：After 31 exploratory e2e defects in one day, why did the existing gates and tests stay green, and which test-asset unit would catch the next sibling before it ships?

> 问题：2026-12-14 的 31 张探索性 e2e 缺陷为什么在 32 道门禁与全绿测试下漏出；下一层测试资产的单位、优先级与可证伪指标是什么。
> 消费者：用户委托（2026-12-14「系统性分析为什么有这么多漏洞、怎么增强测试资产、再做端到端多抓 bug」）
> 产出的卡：[BUG-781](../../bugs/BUG-781-publish-success-audit-atomicity.md), [BUG-782](../../bugs/BUG-782-rerun-audit-atomicity.md), [BUG-783](../../bugs/BUG-783-block-disposition-feedback-atomicity.md), [BUG-784](../../bugs/BUG-784-research-approve-plan-atomicity.md), [BUG-785](../../bugs/BUG-785-research-record-atomicity.md), [BUG-786](../../bugs/BUG-786-research-plan-derived-atomicity.md), [BUG-787](../../bugs/BUG-787-write-failure-absolute-path.md)（均已修）
> 结论：资产错在「一条 bug 一条 literal 回归」，不是门禁数量；下一单位是「输入空间矩阵 + 提交边界故障矩阵 + 变异体」，本轮已用真实 CLI 抓到 7 个同类新缺陷（P1 5、P2 2），7 张产出卡已全部落修归档，`write-fence-matrix` 与 `transaction-matrix` 两个最小切片已入 spec lane；A–D 完整矩阵仍待后续起卡。
> 归档：2026-12-14

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [escape-after-750-780.md](escape-after-750-780.md) | 主分析：31 卡归因、五个结构原因、A–D 资产组合、7 个新缺陷、可证伪指标 | 2026-12-14 |
