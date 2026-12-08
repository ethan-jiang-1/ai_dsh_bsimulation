---
status: 已定性
opened: 2026-12-07
review: user
reviewed: 2026-12-07
reviewer: human:bowhead
review_note: 用户确认以 vendor/dsh 为默认基准确立语言与代码长度/反膨胀纪律，并产出 4 张按序编号的自包含 Issue（ts-01→ts-04）
---

# 编程语言选型与 TypeScript 对齐 vendor/dsh 调研：在 JS/TS/MJS 多形态并存的生态下，DSH 插件仓应如何以完全借鉴 vendor/dsh 为默认宪法定规矩，并将极少数例外显性化，指导本仓与各兄弟仓低风险落地？

> 问题：在 JS/TS/MJS 多形态并存的生态下，DSH 插件仓各层应如何定语言规矩以对齐 vendor/dsh 的 TypeScript 工程体系，如何彻底理顺 TS 与 JS/MJS 互调、DSH 插件系统与运行时的耦合，以及 BizSim 应如何低风险增量落地？
> 消费者：[2026-12-07-ts-01-foundation-and-gates](../../_archive/issues/2026-12-07-ts-01-foundation-and-gates.md)、[2026-12-07-ts-02-client-tsx-and-domain-graph](../../_archive/issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md)、[2026-12-07-ts-03-pack-host-lib-and-lib-distribution](../../_archive/issues/2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md)、[2026-12-07-ts-04-scripts-and-vitest-convergence](../../_archive/issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md)
> 产出的卡：[2026-12-07-ts-01-foundation-and-gates](../../_archive/issues/2026-12-07-ts-01-foundation-and-gates.md)（1/4 · Phase 0）→ [2026-12-07-ts-02-client-tsx-and-domain-graph](../../_archive/issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md)（2/4 · Phase 1）→ [2026-12-07-ts-03-pack-host-lib-and-lib-distribution](../../_archive/issues/2026-12-07-ts-03-pack-host-lib-and-lib-distribution.md)（3/4 · Phase 2+3）→ [2026-12-07-ts-04-scripts-and-vitest-convergence](../../_archive/issues/2026-12-07-ts-04-scripts-and-vitest-convergence.md)（4/4 · Phase 4）
> 结论：全仓按 Tier A 100% 借鉴 vendor/dsh 确立语言与代码反膨胀纪律（全线 TS/TSX + *.module.css + Vitest 4 + tsx 脚本 + Oxlint 全家桶 + 六项结构/语义门禁，不设人工 max-lines 改用域分层/入口极简/max-len: 140/jscpd/圈复杂度控长，仅留 3 永久 + 2 过渡闭集例外），拆为 4 张自包含有序 Issue（Phase 0→4，约 16.5–25 人日）增量落地；Tier B 逐文件 100% 覆盖待产品包 TS 收口后再定。
> 归档：—

## 阅读分流（先跨仓泛化、后单仓特化）

本调研严格按**跨仓泛化层（零单仓绑定，供其他 DSH 仓直接汲取思想）**与**BizSim 本仓特化层**拆成 2 + 2 四份独立材料：

### 一、跨仓泛化层（其他 DSH 仓直接拿走这两份即可）
- **通用语言宪法与技术机理**：读 [dsh-plugin-language-and-ts-architecture.md](dsh-plugin-language-and-ts-architecture.md)（确立「完全借鉴 `vendor/dsh`，除非有经登记的 Class A/B/C 或有退场条件例外」R1–R8 硬规矩；写透 `vendor/dsh/scripts/` 脚本控制与 hook 体系、Oxlint/tsgolint/sonarjs/@stylistic 精确口径、六项程序/结构门禁、`vendor/dsh` 靠域分层而非死板 `max-lines` 的反膨胀实证，以及 Tier A / Tier B 两层对齐边界）。
- **生态实测代价、5 步自查审计法与接入指南**：读 [cross-repo-adoption-and-exception-guide.md](cross-repo-adoption-and-exception-guide.md)（`vendor/dsh` 与 4 仓实证及用真实工具干跑出的对齐成本账单、3 个已 TS 兄弟仓各自拿走清单、各仓通用的 **5 步只读自查成本审计法**、「非常特别的原因」偏离审查表模板与 5 条反面否决判例）。

### 二、BizSim 本仓特化层（填入 5 个本地槽位与 Tier A/B 成本评估）
- **本仓现状审计**：读 [2026-12-07-bizsim-language-audit.md](2026-12-07-bizsim-language-audit.md)（基线 `bd8c2d7c` 全仓盘点、`checkJs` 四大假严格盲区、6 例真实 P1 缺陷尸检、对照 `vendor/dsh` 六项程序/结构门禁及 Tier B 覆盖率标准的精确缺口，与 5 大迁移约束）。
- **本仓落地计划与成本评估**：读 [bizsim-typescript-migration-plan.md](bizsim-typescript-migration-plan.md)（5 个本地槽位填表、BizSim 全仓闭集例外表、Phase 0–4 完全对齐 `vendor/dsh` 增量路线图、**Tier A（~16.5–25 人日）与 Tier B（+15–20 人日）量化成本评估**、与模块化 P0 协同及 Q1–Q4 Owner 拍板推荐）。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-plugin-language-and-ts-architecture.md](dsh-plugin-language-and-ts-architecture.md) | `[跨仓泛化]` 零单仓绑定的 DSH 语言宪法（100% 借鉴 `vendor/dsh`）、脚本治理、无 `max-lines` 结构反膨胀、六项门禁与 Tier A/B 分层 | 2026-12-07 |
| [cross-repo-adoption-and-exception-guide.md](cross-repo-adoption-and-exception-guide.md) | `[跨仓泛化]` 五仓实测代价对照表、各仓 5 步只读自查审计法、三类起点清单、例外审查表与 5 条反面判例 | 2026-12-07 |
| [2026-12-07-bizsim-language-audit.md](2026-12-07-bizsim-language-audit.md) | `[BizSim 特化]` 基线 `bd8c2d7c` 语言与工具链盘点、6 例 P1 尸检、六项 DSH 门禁与覆盖率缺口、迁移测试/脚本实测 | 2026-12-07 |
| [bizsim-typescript-migration-plan.md](bizsim-typescript-migration-plan.md) | `[BizSim 特化]` 5 个本地槽位、闭集例外表、Phase 0–4 对齐路线图、Tier A/B 量化成本评估与 Q1–Q4 Owner 拍板推荐 | 2026-12-07 |
