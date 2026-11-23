---
status: 已定性
opened: 2026-11-23
review: user
reviewed: 2026-11-23
reviewer: human:user
review_note: 用户授权按最优工程切分将调研定性并收敛为 2 张顺序 Issue（首发 domain-linter-and-chaos-matrix 待落地 + 次发 result-types-strict-null-and-reachability 推敲中），并补入自研 TS-AST 领域 Linter 设计
---

# 后单一拥有者时代的源头预防编程实践与非 E2E 找 Bug 手段

> 问题：在 2026-11-21-preventive-single-owners 落地后仍连续暴露 42 个缺陷（BUG-184..225）的背景下：1) 代码实践上还能做什么从根本上提早预防 bug；2) 除了端到端测试之外，还有哪些更高效、可自动化的找 bug 手段（含自研领域 Linter 的可行性与设计）？
> 消费者：[2026-11-23-domain-linter-and-chaos-matrix](../../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md)、[2026-11-23-result-types-strict-null-and-reachability](../../_archive/issues/2026-11-23-result-types-strict-null-and-reachability.md)；历史背景：[2026-11-21-preventive-single-owners](../../_archive/issues/2026-11-21-preventive-single-owners.md)、[2026-11-21-e2e-quality](../2026-11-21-e2e-quality/README.md)
> 产出的卡：[2026-11-23-domain-linter-and-chaos-matrix](../../_archive/issues/2026-11-23-domain-linter-and-chaos-matrix.md)（首发 `已结`，3 changes 归档）、[2026-11-23-result-types-strict-null-and-reachability](../../_archive/issues/2026-11-23-result-types-strict-null-and-reachability.md)（次发 `已结`，3 changes 归档）
> 结论：后单一拥有者 42 张缺陷（15 P1 + 27 P2）76.2% 源于三类深层缺口（案例 I/O 可绕过 16 张、兄弟操作不对称与遗留现场 9 张、宽 catch 错误坍缩 7 张）；经 HEAD 2199c714 只读定标（41 处 fs 文件按三域切分、真吞错精准 34 处、7 核心文件 strictNullChecks 仅 41 错 vs noImplicitAny 445 错），收敛为「自研 TS-AST 领域 Linter（按域 Default-Deny + 行级理由豁免）+ 兄弟操作骨架 + 跨命令混沌 FS 矩阵」首发立卡落地，以及「显式 ReadResult + 34 处吞错收口 + strictNullChecks 核心棘轮 + 双向可达性/脏现场」次发承接；文法状态机/Fuzz/随机游走留作第三波储备。
> 归档：—

## 摘要与边界

- **采样基线**：HEAD `2199c714`（`0.5.6`，`2026-11-23`），覆盖 `2026-11-21-preventive-single-owners` 落地后全部 **42 张已修归档缺陷卡（`BUG-184..225`，15 P1 + 27 P2）** 与当前生产树（109 文件 / 18,007 行）的只读静态扫描及 `tsc 6.0.3` 实测。
- **本轮只研究并立卡，不动产品代码**：不修改 `packages/bizsim-pack/`、`checks/`、`tests/` 或 `openspec/`；研究结论通过两张顺序 Issue 进入正常 OpenSpec 审批与落地流程。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-23-post-single-owner-autopsy.md](2026-11-23-post-single-owner-autopsy.md) | 42 张后单一拥有者缺陷（`BUG-184..225`）MECE 尸检 + HEAD `2199c714` 三域 I/O / 34 处吞错 / `tsc` 严格度只读实证 | 2026-11-23 |
| [coding-practices-prevention.md](coding-practices-prevention.md) | 回答问题一：厘清“防御式 vs 保守式/Fail-Closed”误区 + 十大可落地源头预防编程与架构实践 | 2026-11-23 |
| [bug-finding-methods-beyond-e2e.md](bug-finding-methods-beyond-e2e.md) | 回答问题二：十二种非 E2E 系统化找 Bug 手段（AST、混沌 FS 矩阵、Fuzz、差分、状态机、双向可达性、脏现场、自动变异、靶向盲审）及 42 卡回溯命中表 | 2026-11-23 |
| [custom-domain-linter.md](custom-domain-linter.md) | 专题深化：自研领域 AST Linter（基于已有 `typescript 6.0.3`，零新依赖，8 条定制规则、三域切分、行级理由豁免与诚实边界） | 2026-11-23 |
| [roadmap-and-roi-matrix.md](roadmap-and-roi-matrix.md) | 综合 ROI 排序矩阵、明确不采纳的重型反模式与三波有界立项路线 | 2026-11-23 |
