---
status: 已定性
opened: 2026-12-05
review: user
reviewed: 2026-12-04
reviewer: human:user
review_note: User authorized full owner decision-making, issue creation, and autonomous end-to-end execution of the 3 resulting issues.
---

# post-ux-escape-autopsy：为什么在已有 23 道门禁、235 个测试套件、54/54 变异体与五轮预防研究之后，近期 UI/UX 变革与探索测试仍集中暴露 180+ 缺陷（含 13 个 P0）；根因在哪些结构盲区，今后测试与工程建设应如何调整以获得更高长期复利？

> 问题：为什么在已有 23 道门禁、235 个测试套件、54/54 变异体与五轮预防研究之后，近期 UI/UX 变革与探索测试仍集中暴露 180+ 缺陷（含 13 个 P0）；根因在哪些结构盲区，今后测试与工程建设应如何调整以获得更高长期复利？
> 消费者：[2026-12-05-dsh-real-boundary-and-ui-interaction-guards](../../_archive/issues/2026-12-05-dsh-real-boundary-and-ui-interaction-guards.md)（已结）、[2026-12-05-new-file-coverage-cap-and-dual-track-conformance](../../_archive/issues/2026-12-05-new-file-coverage-cap-and-dual-track-conformance.md)（已结）、[2026-12-05-ingest-real-corpus-and-honest-guardrails](../../_archive/issues/2026-12-05-ingest-real-corpus-and-honest-guardrails.md)（已结）
> 产出的卡：[2026-12-05-dsh-real-boundary-and-ui-interaction-guards](../../_archive/issues/2026-12-05-dsh-real-boundary-and-ui-interaction-guards.md)（已结）、[2026-12-05-new-file-coverage-cap-and-dual-track-conformance](../../_archive/issues/2026-12-05-new-file-coverage-cap-and-dual-track-conformance.md)（已结）、[2026-12-05-ingest-real-corpus-and-honest-guardrails](../../_archive/issues/2026-12-05-ingest-real-corpus-and-honest-guardrails.md)（已结）
> 结论：10 天内 +61% 新增代码（客户端 +138%、宿主 +156%、全新 2,345 行纯 Node PDF/OOXML 解析器）撞上了偏重元治理（25% 测试在测门禁自身、仅 0.6% 测真实 DSH 运行态）与假 Stub 自证的旧测试底座；收敛为 3 张 `待落地` Issue 顺序推进（DSH 真实边界校验 + 66 插件整机交互旅程 + 390px 几何门禁 → 新文件覆盖率封顶 + 模板/技能可执行门禁校验 + 写者驱动 oracle + 5 处热点变异体 → 真实 Chrome/OOXML 黄金语料库 + pre-execute 诚实边界/`T-032` + cluster 强制 family）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [post-ux-escape-autopsy.md](post-ux-escape-autopsy.md) | 主分析（活文档）：7 大结构盲区深度尸检、5 项必须立刻停手的惯性、6 项高复利长期建设蓝图、UI/UX 变更前验证契约与 30 天可证伪指标 | 2026-12-05 |
| [2026-12-05-git-and-bug-forensics.md](2026-12-05-git-and-bug-forensics.md) | 时点实证基线（HEAD `f0c76488`）：10 天 +61% 代码扩张、538 张卡时间线、`BUG-425..547`（123 张）MECE 统计、235 套件/23 门禁投向审计与 6 组全绿漏网现场 | 2026-12-05 |
