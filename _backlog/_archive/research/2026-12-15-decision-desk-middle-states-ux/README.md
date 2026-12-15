---
status: 已定性
opened: 2026-12-15
review: agent
reviewed: 2026-12-15
reviewer: agent
review_note: 完成 vendor/dsh 原生机制、packages/bizsim-pack 源码与 case-game-agent-park 会话日志交叉核验，收敛为单一自洽 UX v9 定稿基线（4 份正交材料 + 1 套统一 ux 原型）并双向同步晋升为 2 张待落地 Issue
---

# UX v9 决策台：全周期状态诚实、DSH 原生协同与可恢复架构

> 问题：在 UX v8 与「先交底」五段路标之上，如何对齐 `vendor/dsh` 原生 UI/会话骨架并消除跨面状态分裂与真实案件取证误判，构建一套全周期连续、状态诚实、容错可恢复且能力完整承接的 UX v9 决策台，并同步补齐底层包兼容恢复与 HITL 边界守卫？
> 消费者：用户 2026-12-15 委托；由已结底座卡 [2026-12-15-case-pack-recovery-and-hitl-boundary-guards](../../_archive/issues/2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md) 与活跃 Issue [2026-12-15-ux-v9-decision-desk-and-resilient-cockpit](../../issues/2026-12-15-ux-v9-decision-desk-and-resilient-cockpit.md) 消费
> 产出的卡：[2026-12-15-case-pack-recovery-and-hitl-boundary-guards](../../_archive/issues/2026-12-15-case-pack-recovery-and-hitl-boundary-guards.md)、[2026-12-15-ux-v9-decision-desk-and-resilient-cockpit](../../issues/2026-12-15-ux-v9-decision-desk-and-resilient-cockpit.md)
> 结论：已定性（确立对齐 vendor/dsh 原生骨架的 UX v9 单一架构：以 DSH WebSocket 活性/内核 flock 租约 + 确定性门禁错误码 + DSH userQuestions ⋈ DECISIONS.md ⋈ state.json 四阶梯构建三轴正交状态派生 deriveCaseSituation()，统一全周期六段决策台案卷并与底部常驻 composerSeat 原地协同，右栏 Brief 按 !session.blank 脉冲 / session.blank 与 Cases 完整只读案卷自适应，分离「评估结论」与「决策简报」并补齐 bizsim_* 工具卡；底层同步封锁 FEEDBACK.md/FINAL*.md 直写、放行 bin/bsim.mjs 兼容恢复子命令并实施检查点提问事前守卫；晋升为 2 张待落地 Issue 共 5 个垂直切片）
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [decision-desk-middle-states-ux.md](decision-desk-middle-states-ux.md) | UX v9 唯一总设计定稿：全桌面分工与 DSH 几何对齐、三轴正交处境模型 `deriveCaseSituation()`、全周期六段案卷、能力承接、15 项设计裁决与 2 卡 5 切片晋升映射 | 2026-12-15 |
| [2026-12-15-screenshot-state-forensics.md](2026-12-15-screenshot-state-forensics.md) | 实证底座 ①：截图真案现场、账本分裂及 `session.v4.jsonl.zstd` 会话日志全链路取证（纠正 PEV 误判与 `formula_ref` 成因，定位写围栏与入口顺序缺陷） | 2026-12-15 |
| [2026-12-15-not-ready-state-audit.md](2026-12-15-not-ready-state-audit.md) | 实证底座 ②：投影→客户端状态、Store 保鲜与监听、事务/锁/幂等底盘，以及 `vendor/dsh` `composerSeat` / `session.blank` / `userQuestions` / `flock` 原生骨架审计 | 2026-12-15 |
| [2026-12-15-capability-surface-audit.md](2026-12-15-capability-surface-audit.md) | 实证底座 ③：后 v8 已交付 18 项能力在投影、客户端与决策台可见面落点审计与 Top 5 缺口源码坐标 | 2026-12-15 |

## 资产组

- `ux/`：UX v9 唯一离线定稿交互原型（`ux/index.html`、`ux/ux-v9.css`、`ux/ux-v9.js`），完整还原 DSH 左栏 + 主画布（含粘性 `composerSeat` 原生 `QuestionComposer` / `InputBar`）+ 自适应右栏 Brief/Process + 设计规格与落卡映射栏，支持在 `v8 现状` / `v9 定稿方案` / `v8 / v9 并排对照` 之间切换并实操 6 组核心场景（含三轴正交状态组合器、`reveal()` 唤起与 What-If 试算）。
