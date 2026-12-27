---
status: 已定性
opened: 2026-12-26
review: agent
reviewed: 2026-12-27
reviewer: agent:lead
review_note: Settled Q1-Q4 asset tiering, 3-layer version governance, R-028 upgrade boundary, and pack-gate specimen anti-drift; promoted to 2026-12-27-specimen-schema-parity-and-version-governance.
---

# 例子与输出格式版本演进及升级计划：如何治理存量运行例子与随包样本的版本脱节，并制定今后输出格式、版本演进与防漂移计划？

> 问题：如何治理存量运行例子与随包样本的版本脱节，并制定今后输出格式、版本演进与防漂移计划？
> 消费者：用户委托（2026-12-27）
> 产出的卡：[2026-12-27-specimen-schema-parity-and-version-governance](../../issues/2026-12-27-specimen-schema-parity-and-version-governance.md)
> 结论：四类资产分级（随包标杆追平 `RUN_SCHEMA_VERSION`；兼容夹具刻意冻结 `v7`/`v11`；录制快照追平当前；`runtime/` 与历史案件按 `R-028` 禁止静默迁移），三层版本正交治理（`run_schema_version` / 子 schema / `agent_pack`），在既有 `checks/gates/pack.ts` 复用 `resolveBundledSpecimen` + `RUN_SCHEMA_VERSION` 防漂移（零新增门禁）并对齐架构文档 `v7..v14`。
> 归档：2026-12-27

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [case-format-version-and-example-upgrade.md](case-format-version-and-example-upgrade.md) | 现状版本盘点、现有迁移边界与 4 个待定议题 | 2026-12-26 |
