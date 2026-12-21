---
status: 已定性
opened: 2026-12-20
review: agent
reviewed: 2026-12-20
reviewer: agent:lead
review_note: 基于 Round 1 报告、47 张归档卡与 Git 历史的内部复盘。2026-12-21 用户决定把未落地候选升格为 issue 并立 goal 推动落地：前两项已落成 closeout-test-lane-proof 与 owner-pair-parity-witness（已结归档），其余 5 个候选转为待落地 issue。
---

# Round 1 47 bug 复盘：绿测试为何未提前红，下一次把预防写进哪里

> 问题：Round 1 的 47 个 P0/P1 缺陷借助哪些测试思路被发现；现有测试资产、门禁与流程中哪些缺口本可以提前拦住它们，接下来最值得先补哪几件事？
> 消费者：用户委托（2026-12-20 retrospective）
> 产出的卡：[closeout-test-lane-proof](../../_archive/issues/2026-12-20-closeout-test-lane-proof.md)、[owner-pair-parity-witness](../../_archive/issues/2026-12-20-owner-pair-parity-witness.md)、[production-shaped-fixtures](../../_archive/issues/2026-12-21-production-shaped-fixtures.md)、[state-sequence-invariants](../../_archive/issues/2026-12-21-state-sequence-invariants.md)、[guard-decision-table-hostile-shape](../../_archive/issues/2026-12-21-guard-decision-table-hostile-shape.md)、[round1-defect-family-metadata](../../_archive/issues/2026-12-21-round1-defect-family-metadata.md)、[proof-friction-reverse-patch](../../_archive/issues/2026-12-21-proof-friction-reverse-patch.md)
> 结论：高产的不是「更多测试」，而是让独立真相源互相对射；最值得提前做的是 owner-pair 差分/roundtrip 资产、真实生产形状的 fixture、状态序列不变量，以及让 closeout 以实际的 `test:spec`/`test:e2e` 结果（而非 `verify` 绿）为证。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [round1-retro-early-prevention.md](round1-retro-early-prevention.md) | 主分析：47 bug 的事实、6 类假绿机制、按回报排序的可执行改进与最短行动单 | 2026-12-20 |
