---
status: 调研中
opened: 2026-12-26
---

# pstack 05-shape-data-and-evals 全仓对标与借鉴规划：对照 05-shape-data-and-evals（左头 Data/Schema × 中间脚本底座与去 How 派活 × 右头行为契约与防胡说 Eval），在全仓源码核查后，本仓哪些已更强、哪些触碰禁区不借、哪些是高杠杆真缺口，以及应如何分波立卡落地？

> 问题：对照 05-shape-data-and-evals（左头 Data/Schema × 中间脚本底座与去 How 派活 × 右头行为契约与防胡说 Eval），在全仓源码核查后，本仓哪些已更强、哪些触碰禁区不借、哪些是高杠杆真缺口，以及应如何分波立卡落地？
> 消费者：用户委托（2026-12-26）
> 产出的卡：[BUG-1203](../../_archive/bugs/BUG-1203-eval-compare-drops-manifest.md)、[BUG-1204](../../_archive/bugs/BUG-1204-eval-compare-ignores-negative-control.md)、[BUG-1205](../../_archive/bugs/BUG-1205-eval-hygiene-misses-materialized-leaks.md)、[BUG-1206](../../_archive/bugs/BUG-1206-eval-oracle-ignores-peeking-and-answers-read.md)、[BUG-1207](../../_archive/bugs/BUG-1207-prove-red-dom-replay-stale-client-bundle.md)、[BUG-1208](../../_archive/bugs/BUG-1208-cockpit-post-json-array-coerced-to-empty-object.md)、[BUG-1209](../../_archive/bugs/BUG-1209-mutate-state-with-audit-validates-before-expect.md)、[BUG-1210](../../_archive/bugs/BUG-1210-gate-hints-plan-points-to-nonexistent-candidate-md.md)、[BUG-1211](../../_archive/bugs/BUG-1211-skill-and-scaffold-order-method-journal-drift.md)（Wave 0 全部已修归档；Wave 1–4 保持 `调研中`，待专项兼容与测试计划）
> 结论：—
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [shape-data-and-evals-borrowing.md](shape-data-and-evals-borrowing.md) | 活文档：总判断、增量差集、既有强项、禁区冲突检查、9 个立即可修漏洞、5 条借鉴主线（Track A–E）、Wave 0–4 路线图与 6 个待拍板问题 | 2026-12-26 |
| [2026-12-26-pstack-05-mapping.md](2026-12-26-pstack-05-mapping.md) | 时点记录：`05-shape-data-and-evals` 五份正文逐条映射到本仓既有资产的判定矩阵 | 2026-12-26 |
| [2026-12-26-repo-evidence-ledger.md](2026-12-26-repo-evidence-ledger.md) | 时点记录：四路全仓只读源码核查的计数基线、`file:line` 坐标与可复跑取证命令 | 2026-12-26 |
