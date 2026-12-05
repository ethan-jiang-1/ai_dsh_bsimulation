---
status: 已定性
opened: 2026-12-05
review: user
reviewed: 2026-12-05
reviewer: human:user
review_note: 
---

# UI/UX 变更后高频缺陷复发根因与长期防线体系：为什么在 2026-12-05-post-ux-escape-autopsy 及其 3 张修复 Issue 全部落地之后，UI/UX 变动仍连续引发 Wave 3A/3B（BUG-548..593，45 张 P0/P1 UI/UX 缺陷）；除继续堆单测和 Gate 之外，如何通过架构、编译期契约、横向不变量测试资产、工具链闭环与变更前协议系统性降低未来 UI/UX 改造的缺陷漏出率？

> 问题：为什么在 2026-12-05-post-ux-escape-autopsy 及其 3 张修复 Issue 全部落地之后，UI/UX 变动仍连续引发 Wave 3A/3B（BUG-548..593，45 张 P0/P1 UI/UX 缺陷）；除继续堆单测和 Gate 之外，如何通过架构、编译期契约、横向不变量测试资产、工具链闭环与变更前协议系统性降低未来 UI/UX 改造的缺陷漏出率？
> 消费者：[2026-12-05-ui-real-seam-tooling-and-invariant-oracles](../../_archive/issues/2026-12-05-ui-real-seam-tooling-and-invariant-oracles.md)、[2026-12-05-client-viewmodel-and-session-mode-convergence](../../_archive/issues/2026-12-05-client-viewmodel-and-session-mode-convergence.md)
> 产出的卡：[2026-12-05-ui-real-seam-tooling-and-invariant-oracles](../../_archive/issues/2026-12-05-ui-real-seam-tooling-and-invariant-oracles.md)、[2026-12-05-client-viewmodel-and-session-mode-convergence](../../_archive/issues/2026-12-05-client-viewmodel-and-session-mode-convergence.md)
> 结论：Wave 3（45 张 UI/UX 缺陷）证明单纯堆点状假 Stub 单测或门禁无法阻止跨面撕裂与工具链逆向回流（`prove-red` 迫使 43/46 回归退回假 `ctx` `.spec.mjs`）；确定保持 `.mjs` 并在 `checks/types/` 经真实 `vendor/dsh` TS 桥接强类型校验、`prove-red` 支持 Vitest 与 `dom-replay`、增加路径触发的 `pre-push` `test:page`、冻结假 Stub 扩张，分两张 Issue 依次落地（1. 工具链/TS 边界/三套横向不变量矩阵；2. 客户端单一视图模型/`SessionMode` 矩阵/`LatestOnly` 原语）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [ui-ux-regression-prevention.md](ui-ux-regression-prevention.md) | 主分析（活文档）：Wave 3 失效的四大结构引擎、不能走的弯路、五维改善杠杆（工具链/架构收口/真实 TS 边界/三套横向不变量矩阵/变更前核对）与待拍板取舍 | 2026-12-05 |
| [2026-12-05-wave3-post-autopsy-forensics.md](2026-12-05-wave3-post-autopsy-forensics.md) | 时点实证基线（HEAD `a94dceba`）：584 张历史缺陷 UI/UX 演进、`BUG-548..593` 中 45 张 UI/UX 缺陷 MECE 六大家族分布、代码与测试体量审计及 `prove-red` 逆向淘汰取证 | 2026-12-05 |
