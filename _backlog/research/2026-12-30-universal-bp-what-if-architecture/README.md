---
status: 已定性
opened: 2026-12-30
review: user
reviewed: 2026-12-30
reviewer: human:user
review_note: 用户审阅外部五大体系交叉验证与三件套防晃动锁后拍板定案，3 份跨行业探索型 BP 确定性原型与 10/10 故障注入验证全绿；拍板 Option B（仅留 what-if v2 单一核心引擎，Change 3 连根删净 4 个旧引擎）并按 3 张顺序 1:1 Issue 收口（01 待落地并已签批启动，02-03 推敲中）
---

# 探索型 BP 定调与统一 What-If 因果推演架构：如何将 BizSim 回调至辅助探索型 Business Plan、以透明因果赢得说服力的通用推演助手，用单一极强的统一 What-If 因果引擎（整合单期/多期递推、敏感性、反向求解与不确定性区间）替代多套垂类日常算账器，并清晰界定蓝图模板、UX 呈现与既有资产转轨？

> 问题：如何将 BizSim 回调至辅助探索型 Business Plan、以透明因果赢得说服力的通用推演助手，用单一极强的统一 What-If 因果引擎（整合单期/多期递推、敏感性、反向求解与不确定性区间）替代多套垂类日常算账器，并清晰界定蓝图模板、UX 呈现与既有资产转轨？
> 消费者：[01 宪章锁 + 统一引擎 + Agent Skill](../../_archive/issues/2026-12-30-01-bp-lock-engine-and-skills.md) → [02 旗舰样例、投影与 WhatIfLab 内芯升级](../../_archive/issues/2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md) → [03 彻底清退 4 个旧引擎噪声与体验台科普延伸](../../issues/2026-12-30-03-retire-legacy-engines-and-guide-extension.md)
> 产出的卡：[2026-12-30-01-bp-lock-engine-and-skills](../../_archive/issues/2026-12-30-01-bp-lock-engine-and-skills.md) · [2026-12-30-02-exploratory-bp-specimens-and-whatif-lab](../../_archive/issues/2026-12-30-02-exploratory-bp-specimens-and-whatif-lab.md) · [2026-12-30-03-retire-legacy-engines-and-guide-extension](../../issues/2026-12-30-03-retire-legacy-engines-and-guide-extension.md)
> 结论：定案「探索型 BP + 双面架构（专业复杂留后台，零黑话留前台）+ 单一统一 What-If 因果核（含单期/多期递推、敏感排行、反向保底红线、固定种子区间把握）+ 宪章级防晃动三件套锁」；3 份跨行业探索型 BP 确定性原型与 10/10 故障注入实测全绿（0.13–0.40ms），按门禁下界晋升为 3 张严格串行 1:1 Issue（01 待落地，02–03 推敲中）。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [north-star-and-recalibration.md](north-star-and-recalibration.md) | 复盘 10-22 → 12-30 演进偏航根因，重定调「探索型 BP + 双面架构零黑话」北极星与四层边界，并盘点既有资产留调清单 | 2026-12-30 |
| [unified-what-if-engine-design.md](unified-what-if-engine-design.md) | 统一通用 What-If 因果推演引擎技术设计草案：责任重构与 `R-032` 演进条件、受治理有限算子 DAG（单期/多期一体）、4 大分析视角与蓝图防护 | 2026-12-30 |
| [persuasion-ux-and-migration-options.md](persuasion-ux-and-migration-options.md) | 以「讲清为什么是这样」为核心的四步零黑话呈现、设置/体验台/回执卡纠偏、既有 5 引擎三套转轨路线与 5 个待拍板决策点 | 2026-12-30 |
| [core-thesis-validation-and-anti-drift-lock.md](core-thesis-validation-and-anti-drift-lock.md) | 外部五大体系与 Neuro-Symbolic 实证交叉检验中心思想、排查 4 项真实陷阱（V-1~V-4），并提出「允许延伸、禁止晃动」的仓库级三件套硬锁定机制 | 2026-12-30 |
| [2026-12-30-prototype-verification.md](2026-12-30-prototype-verification.md) | 3 份跨行业探索型 BP 确定性原型实跑报告、10/10 对抗故障注入结果、提炼的契约要点与交互原型索引 | 2026-12-30 |

## 交互原型资产（`ux/`）

离线零依赖交互原型（直接用浏览器打开 [ux/index.html](ux/index.html)，仅含 `ux/index.html` 与 `ux/demo.js`，支持浅/深色切换，在同一套零黑话界面里实时切换 3 份跨行业探索型 BP）：
- `ux/index.html` · `ux/demo.js`
