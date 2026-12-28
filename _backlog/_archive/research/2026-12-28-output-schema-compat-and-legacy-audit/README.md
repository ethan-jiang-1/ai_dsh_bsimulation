---
status: 已定性
opened: 2026-12-28
review: user
reviewed: 2026-12-28
reviewer: human:bowhead
review_note: 用户于 2026-12-28 批准四轴正交 Schema 治理、Pre-MVP 滑动窗口（保活 v11、后续提窗退场 v7..v10）与 Wave 1/2 受保护变更路线。
---

# 产物 Schema 体系、历史兼容断裂与升级策略全量深挖：为什么存量历史案件打开即报错？当前产物 Schema 与版本兼容存在哪些深层断裂与漂移？今后如何建立防回归的产出 Schema 与兼容升级策略？

> 问题：为什么存量历史案件打开即报错？当前产物 Schema 与版本兼容存在哪些深层断裂与漂移？今后如何建立防回归的产出 Schema 与兼容升级策略？
> 消费者：用户委托（已定性，Wave 1 立项推进）
> 产出的卡：2026-12-28-schema-compat-protocol-and-gate-boundaries, 2026-12-28-lifecycle-write-safety-and-compat-guards, 2026-12-28-artifact-schema-registry-and-drift-reconciliation, 2026-12-28-cockpit-readonly-ux-and-process-polish, 2026-12-28-raise-supported-schema-min-to-v11
> 结论：确立四轴正交产物 Schema 治理、读写分离、Pre-MVP 有界滑动窗口（保活有价值 v11 案 + 后续 T-028 提窗退场 v7..v10）与冻结语料回归机制，分 4 波推进落地。
> 归档：2026-12-28

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [01-empirical-cases-and-ui-autopsy.md](01-empirical-cases-and-ui-autopsy.md) | 实测 6 个存量 `v11` 案件、随包 `v14` 样本与 65 个附加目录；Cockpit 全视图视觉故障、17 处英文透传与 HTTP/Wire 边界 | 2026-12-28 |
| [02-gates-protocol-and-silent-breaks.md](02-gates-protocol-and-silent-breaks.md) | `v0..v14` 门禁契约矩阵、4 种冲突版本读取器、22 项未门控静默破坏与 `v13`/`v14` 死锁、`v15+` 崩溃链、12 个 `bsim` 动词缺陷 | 2026-12-28 |
| [03-artifact-schema-inventory-and-drift.md](03-artifact-schema-inventory-and-drift.md) | 8 种版本字段碎片、27 项 JSON/JSONL/Host 与 23 类 MD 产物清单、18 处历史别名、14 项生产↔校验↔消费漂移 | 2026-12-28 |
| [04-target-architecture-governance-and-roadmap.md](04-target-architecture-governance-and-roadmap.md) | OpenSpec 违约对账、`class: protected` 与 `R-NNN`/`T-NNN` 边界、`GATE_LIST` 32/32 上限、四层目标架构、4 波落地蓝图与 Q1–Q5 议题 | 2026-12-28 |
