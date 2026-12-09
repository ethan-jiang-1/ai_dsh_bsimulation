---
status: 已定性
opened: 2026-12-07
review: user
reviewed: 2026-12-09
reviewer: human:bowhead
review_note: 用户确认本轮 P0 内容已落地并指示归档；P0 经 ts-01→04 序列交付（ts-02 合流本清单 Client 项），whole-client 拆分、client 域分层与 dom-replay 解耦均可在当前树复核
---

# 双智能体渐进披露与模块化治理调研：DSH 插件仓如何合流 Matt 套件与 `vendor/dsh` 原生方法治理长代码与长文档，并沉淀跨仓可复用框架？

> 问题：作为 DSH 插件与智能体仓库，长代码与长文档究竟卡在哪个智能体/哪一层，如何合流 Matt skills、`vendor/dsh` 原生方法与目标仓既有门禁进行治理，以及其中哪些方法可沉淀为跨仓手册与可复用 Skill？
> 消费者：[2026-12-07-ts-02-client-tsx-and-domain-graph](../issues/2026-12-07-ts-02-client-tsx-and-domain-graph.md)（P0 Client 项与其合流一次交付，已结）
> 产出的卡：—（P0 清单未单独立卡，经 ts-02 合流落地；`probes/e2e/dom-replay.ts` 按约留待独立开卡）
> 结论：P0 三项热点治理已全部落地——4,491L `dsh-whole-client.vitest.ts` 拆为 5 份 `tests/contracts/dsh-whole-client-*.vitest.ts` 并抽出 `tests/helpers/whole-client-harness.ts` 深模块；`src/client/` 迁 TS/TSX + `*.module.css` 域分层并废除 400 行死红线（与 ts-alignment 调研的 ts-02 合流一次交付）；`probes/e2e/dom-replay.ts` 抽出 `dom-replay-geometry.ts` 几何评估器与 `cdp-harness.ts` CDP 底座。P1 文档减压部分兑现（CHARTER.md 134→129L）；P2 的 Consumer A 观测探针与冷巨石治理按 YAGNI 留待触发时机；跨仓 Skill 未满足 3 条实证门槛、未升格。
> 归档：2026-12-09

## 阅读分流（零前置上下文读者从这里进）

本调研按**跨仓泛化层**与**BizSim 本仓特化层**拆成四份独立材料，完整合流 **Matt Pocock 工程 Skill 套件**与 **`vendor/dsh` 原生治理方法及宿主运行时原语**，不依赖前置对话上下文即可独立阅读：

- **其他 DSH 仓直接借鉴（泛化核心）**：读 [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md)（零 BizSim 绑定，含工具箱来源与兜底、宿主原语边界、四维盘点协议、Matt×DSH 路由与 4 槽接入清单）。
- **评估升格为跨仓 Skill**：读 [skill-graduation-blueprint.md](skill-graduation-blueprint.md)（User-invoked 编排 Skill + 零依赖扫描脚本 + `dsh-doc` 41 行路由样板 + 3 条实证门槛）。
- **看 BizSim 本仓实测与落地方案（特化样例）**：读 [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) 与 [bizsim-remediation-plan.md](bizsim-remediation-plan.md)。

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [dsh-plugin-general-playbook.md](dsh-plugin-general-playbook.md) | `[跨仓泛化]` 合流 Matt 套件 × `vendor/dsh` 原生治理方法与宿主原语的通用手册、四维盘点协议与 4 槽接入清单 | 2026-12-07 |
| [skill-graduation-blueprint.md](skill-graduation-blueprint.md) | `[跨仓泛化]` Skill 升格蓝图：推荐骨架（含便携扫描脚本）、不升格红线与 3 条实证门槛 | 2026-12-07 |
| [2026-12-07-bizsim-surface-audit.md](2026-12-07-bizsim-surface-audit.md) | `[BizSim 特化]` 基线 `4beb17f6` 的四维实测体检、既有探针状态与 5 个本地实证 | 2026-12-07 |
| [bizsim-remediation-plan.md](bizsim-remediation-plan.md) | `[BizSim 特化]` 4 槽本地适配填表、按活跃热点税排序的拆/留清单与 P0/P1/P2 路线图 | 2026-12-07 |
