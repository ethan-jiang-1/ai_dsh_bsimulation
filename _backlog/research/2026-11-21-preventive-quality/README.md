---
status: 已定性
opened: 2026-11-21
review: user
reviewed: 2026-11-21
reviewer: human:user
review_note: 用户审阅调研结论并拍板收敛为 2 张 Issue 卡（确定性主干 3 changes 顺序落地 + 真回放独立尖峰卡）
---

# 预防性质量：从无尽探索补洞转向源头约束与跨消费者契约

> 问题：为什么已有治理棘轮与产物文法后仍连续出现百余个探索缺陷？应从 DSH FAQ 29/30 与两兄弟仓借鉴什么，并在本仓哪些生产源头、跨消费者接缝和验证资产上做有界试点？
> 消费者：[2026-11-21-preventive-single-owners](../../_archive/issues/2026-11-21-preventive-single-owners.md)、[2026-11-21-keyless-llm-replay](../../_archive/issues/2026-11-21-keyless-llm-replay.md)；关联探索卡 [2026-11-17-exploratory-tree-move](../../issues/2026-11-17-exploratory-tree-move.md)
> 产出的卡：[2026-11-21-preventive-single-owners](../../_archive/issues/2026-11-21-preventive-single-owners.md)（确定性源头预防总卡，3 changes 顺序落地）、[2026-11-21-keyless-llm-replay](../../_archive/issues/2026-11-21-keyless-llm-replay.md)（真 `dsh-llm-replay` 尖峰与升级卡，排在首卡之后）
> 结论：后棘轮 100 张探索缺陷集中在 7 条事实副本与每入口手工义务复发链（CLI `args`、Cockpit 绕开 `document.mjs`/`paths.mjs`/`ledger.mjs`、客户端手写异步竞态、`shippedFiles` 双份分叉、模型载体与门禁脱钩、静态伪回放及冻结 14-mutant）；已收敛为 2 张 Issue 卡顺序落地（Issue 1 吃下全部确定性单一拥有者改造与接线负控，Issue 2 独立承接有构建不确定性的真 `dsh-llm-replay` 升级）。
> 归档：—

## 研究边界与时态约定

- **采样基线**：HEAD `50a8749`（`0.5.6`），pinned `vendor/dsh` 为 `dsh-v0.2.1-rc.5`（`b830ec950faba0a46dda564be3e2d854afed94f1`），采样日期 `2026-11-21`。
- **三态分列**：正文严格区分 **历史已修**（归档 BUG 卡与提交）、**当前源码缺口**（对 HEAD `50a8749` 只读读源与只读内存探针已证，但不冒称已造成线上事故或自动授权修改）与 **建议**（立项范围，实施须经 OpenSpec change 正常授权与验收）。
- **本轮不改产品**：研究与立卡阶段不修改 `packages/bizsim-pack/`、`checks/`、`tests/`、`docs/` 或 `vendor/dsh`。
- **外部参考说明**：本次跨仓借鉴的起点位于本机相邻仓库 `deepseek-harness/_faq_on_digested/29_keyless-meaning-boundaries/`、`deepseek-harness/_faq_on_digested/30_schemastery-basics/`、`ai_dsh_company/_backlog/_archive/research/quality-prevention/` 与 `ai_dsh_deep_research/_backlog/research/preventive-quality/`；所有机制判断均已回查本仓真实源码与 pinned `vendor/dsh`，不把外部二手总结当作本仓现状。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-21-foundations-and-borrowing.md](2026-11-21-foundations-and-borrowing.md) | 消化 DSH FAQ 29/30 核心公理，对照两兄弟仓的试点成败与教训，划清本仓已有底座与仍缺层 | 2026-11-21 |
| [2026-11-21-bsim-recurrence-audit.md](2026-11-21-bsim-recurrence-audit.md) | 本仓 174 张归档缺陷（尤其后棘轮 100 张）的 7 条结构性复发链审计 + HEAD `50a8749` 只读源码实证探针 | 2026-11-21 |
| [2026-11-21-prevention-blueprint.md](2026-11-21-prevention-blueprint.md) | 机制诊断、收敛为 2 张 Issue（3+1 Change）的落地蓝图、明确不做项与探索退出契约 | 2026-11-21 |
