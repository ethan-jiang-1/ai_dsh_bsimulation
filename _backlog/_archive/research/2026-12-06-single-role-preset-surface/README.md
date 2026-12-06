---
status: 已定性
opened: 2026-12-06
review: user
reviewed: 2026-12-05
reviewer: human: user
review_note: 用户确认方案一（单角色零选择）并授权以 Owner/UX 视角定型研究，待立 Issue 1 实施
---

# single-role-preset-surface：BizSim 只有唯一面向用户的入口角色（BizSim Lead），如何在不改 vendor/dsh 的前提下实现无需用户选择预设的「零选择（Zero-Choice）」体验，并妥善处理默认预设基线、内部子代理隔离、旧空白会话恢复与既有 R-005 护栏边界？

> 问题：BizSim 只有唯一面向用户的入口角色（BizSim Lead），如何在不改 vendor/dsh 的前提下实现无需用户选择预设的「零选择（Zero-Choice）」体验，并妥善处理默认预设基线、内部子代理隔离、旧空白会话恢复与既有 R-005 护栏边界？
> 消费者：用户调研委托（2026-12-06；对照 `dsh-company-pack` 的 `preset-surface-and-visibility`，评估 BizSim 单角色零选择预设体验）
> 产出的卡：[2026-12-06-single-role-zero-choice-preset](../../issues/2026-12-06-single-role-zero-choice-preset.md)
> 结论：已定性（采用「方案 1 彻底零选择」作为唯一前台心智；产出 1 个 `class: protected` 变更 `pack-zero-choice-lead-preset`，覆盖 `platform/host-boundary` + `platform/deployment`：在 `packages/bizsim-pack/cordis.patch.yml` 设 `agent-preset-registry.config.default: lead` 并设 `ui-agent-preset: disabled: true`，走 `Supersedes: R-005 -> R-059` 保留个人 profile/Settings 覆盖权；不加 `QuickstartDock` 非 `lead` 提示条；已产出 Issue 1 [2026-12-06-single-role-zero-choice-preset](../../issues/2026-12-06-single-role-zero-choice-preset.md)（`待落地`），串联 Research 2 的 Issue 2 UX v7）
> 归档：2026-12-06

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-06-single-role-preset-surface.md](2026-12-06-single-role-preset-surface.md) | `vendor/dsh` 与 `bizsim-pack` 源码实证、单角色零选择 vs 多角色选择器对比、`R-005` 与门禁影响盘点、五方案横向评估、Owner 定论与 Issue 1 交接清单 | 2026-12-06 |
