---
status: 已定性
opened: 2026-11-13
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: two cards landed and archived; the second pass re-ran the suite and found the product-side scan; no product code in either landing
---

# 测试资产围栏：用最少的慢资产守住最大的面

> 问题：现有测试资产（单元/契约/CLI/门禁/探针）哪些该更新、哪些该补、哪些该淘汰，才能让缺陷主要在快的单元与集成层被抓住，而不是靠端到端和探索测试？
> 消费者：test-hermetic-home、test-cost-fence（两卡均已归档）
> 产出的卡：[test-hermetic-home](../../bugs/2026-11-13-test-hermetic-home.md)、[test-cost-fence](../../issues/2026-11-13-test-cost-fence.md)
> 结论：围栏的形状是对的；慢的主因是测试继承开发者的 DSH home（已修，122.9–157.3s → 30.1s），其次是 client harness 漂移（已合并）；端到端没有越位；产品侧关账扫描另卡，不应被测试修复掩盖。
> 归档：2026-11-13

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [test-asset-fence.md](test-asset-fence.md) | 活文档：成本分级模型、诊断（F1–F6）、更新/补充/淘汰清单、端到端政策、建议卡集、可证伪点、第二遍复核记录 | 2026-11-13 |
| [2026-11-13-test-inventory.md](2026-11-13-test-inventory.md) | 时点记录：规模、墙钟（四次）、真实 home 规模、覆盖、需求追踪、复算片段与未测项 | 2026-11-13 |
