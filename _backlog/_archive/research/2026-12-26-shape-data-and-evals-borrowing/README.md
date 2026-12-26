---
status: 已定性
opened: 2026-12-26
review: agent
reviewed: 2026-12-26
reviewer: agent
review_note: 四路全仓源码核查完成，Q1-Q6 Owner 决议落盘，Wave 0 9 张 bug 卡（BUG-1203..1211）已全修归档，Waves 1-4 已拆立 6 张推敲中 Issue 承接后续专项设计与测试计划
---

# pstack 05-shape-data-and-evals 全仓对标与借鉴规划：对照 05-shape-data-and-evals（左头 Data/Schema × 中间脚本底座与去 How 派活 × 右头行为契约与防胡说 Eval），在全仓源码核查后，本仓哪些已更强、哪些触碰禁区不借、哪些是高杠杆真缺口，以及应如何分波立卡落地？

> 问题：对照 05-shape-data-and-evals（左头 Data/Schema × 中间脚本底座与去 How 派活 × 右头行为契约与防胡说 Eval），在全仓源码核查后，本仓哪些已更强、哪些触碰禁区不借、哪些是高杠杆真缺口，以及应如何分波立卡落地？
> 消费者：用户委托（2026-12-26）；Wave 0 已修 [BUG-1203](../../bugs/BUG-1203-eval-compare-drops-manifest.md)–[BUG-1211](../../bugs/BUG-1211-skill-and-scaffold-order-method-journal-drift.md)；Wave 1–4 承接卡：[Wave 1A](../../../issues/2026-12-26-shape-w1a-http-dto-settings-and-brief-parser.md)、[Wave 1B](../../../issues/2026-12-26-shape-w1b-constructive-types-dead-api-and-locks.md)、[Wave 2](../../../issues/2026-12-26-shape-w2-organic-eval-explain-and-blind-ab.md)、[Wave 3A](../../../issues/2026-12-26-shape-w3a-bsim-levers-cli-hints-and-surface-split.md)、[Wave 3B](../../../issues/2026-12-26-shape-w3b-subagent-receipts-journal-and-h1-freeze.md)、[Wave 4](../../../issues/2026-12-26-shape-w4-test-debt-mutants-and-review-binding.md)
> 产出的卡：[BUG-1203](../../bugs/BUG-1203-eval-compare-drops-manifest.md)、[BUG-1204](../../bugs/BUG-1204-eval-compare-ignores-negative-control.md)、[BUG-1205](../../bugs/BUG-1205-eval-hygiene-misses-materialized-leaks.md)、[BUG-1206](../../bugs/BUG-1206-eval-oracle-ignores-peeking-and-answers-read.md)、[BUG-1207](../../bugs/BUG-1207-prove-red-dom-replay-stale-client-bundle.md)、[BUG-1208](../../bugs/BUG-1208-cockpit-post-json-array-coerced-to-empty-object.md)、[BUG-1209](../../bugs/BUG-1209-mutate-state-with-audit-validates-before-expect.md)、[BUG-1210](../../bugs/BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md.md)、[BUG-1211](../../bugs/BUG-1211-skill-and-scaffold-order-method-journal-drift.md)（均已修归档）；[Wave 1A](../../../issues/2026-12-26-shape-w1a-http-dto-settings-and-brief-parser.md)、[Wave 1B](../../../issues/2026-12-26-shape-w1b-constructive-types-dead-api-and-locks.md)、[Wave 2](../../../issues/2026-12-26-shape-w2-organic-eval-explain-and-blind-ab.md)、[Wave 3A](../../../issues/2026-12-26-shape-w3a-bsim-levers-cli-hints-and-surface-split.md)、[Wave 3B](../../../issues/2026-12-26-shape-w3b-subagent-receipts-journal-and-h1-freeze.md)、[Wave 4](../../../issues/2026-12-26-shape-w4-test-debt-mutants-and-review-binding.md)（`推敲中`，待各自设计与测试计划收口）
> 结论：完成 `05-shape-data-and-evals` 对标全仓四路源码审计与 Q1–Q6 拍板（严守 `R-003`/`R-028`/`R-030`/`R-047`/`R-054`/`R-057`/`R-061` 及 `GATE_LIST <= 32`）；Wave 0 9 张 live bug / 假绿漏洞（`BUG-1203`–`BUG-1211`）已全部经 5 个串行 OpenSpec 变更修完并归档，Waves 1–4 已拆立 6 张 `推敲中` Issue 承接后续专项设计与兼容性评估，本研究题结题归档。
> 归档：2026-12-26

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [shape-data-and-evals-borrowing.md](shape-data-and-evals-borrowing.md) | 活文档：总判断、增量差集、既有强项、禁区冲突检查、9 个立即可修漏洞、5 条借鉴主线（Track A–E）、Wave 0–4 路线图与 Owner 决议 | 2026-12-26 |
| [2026-12-26-pstack-05-mapping.md](2026-12-26-pstack-05-mapping.md) | 时点记录：`05-shape-data-and-evals` 五份正文逐条映射到本仓既有资产的判定矩阵 | 2026-12-26 |
| [2026-12-26-repo-evidence-ledger.md](2026-12-26-repo-evidence-ledger.md) | 时点记录：四路全仓只读源码核查的计数基线、`file:line` 坐标与可复跑取证命令 | 2026-12-26 |
