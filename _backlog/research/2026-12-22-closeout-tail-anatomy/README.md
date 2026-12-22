---
status: 调研中
opened: 2026-12-22
---

# 收尾尾部解剖：同一类收尾问题修了至少 6 次，为什么“做完之后”还要 1.5–2 小时

> 问题：同一类收尾问题在 11-25 到 12-22 之间修了至少 6 次，为什么“做完之后”仍然要再花 1.5–2 小时？Git 时间账、门禁耗时和本次会话的收尾记录，能不能把时间归因到等待、验证或协议增长，并指出还没被碰过的根因？
> 消费者：用户委托（2026-12-22 追问）；由 [2026-12-21-closeout-latency-and-proof-tooling](../../_archive/issues/2026-12-21-closeout-latency-and-proof-tooling.md) 的收尾过程触发
> 产出的卡：[2026-12-22-closeout-isolation-and-lock-fix](../../_archive/issues/2026-12-22-closeout-isolation-and-lock-fix.md) · [2026-12-22-closeout-tier-unification-and-receipts](../../_archive/issues/2026-12-22-closeout-tier-unification-and-receipts.md) · [2026-12-22-closeout-orchestrator-and-review-flow](../../_archive/issues/2026-12-22-closeout-orchestrator-and-review-flow.md) · [2026-12-22-closeout-metabolism-and-budget-guard](../../issues/2026-12-22-closeout-metabolism-and-budget-guard.md)
> 结论：—（调研中。目前最有力的读法：收尾的**固定成本**没被度量也没被压下来——一次 `verify:closeout` 实测 5m04s、review 等待 44m、还要为共享工作树的干扰另造隔离树；六次修复都是“加一道检查”，不是“缩短闭环”。）
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [closeout-tail-anatomy.md](closeout-tail-anatomy.md) | 活文档：六次修复史、两次收尾时间账、门禁实测、共享工作树事件、根因假设与下一棒实验 | 2026-12-22 |
| [2026-12-22-closeout-measurements.md](2026-12-22-closeout-measurements.md) | 时点记录：复算命令、原始数字与实验输出 | 2026-12-22 |

## 一句话给下一棒

先读 `closeout-tail-anatomy.md` 的 §2（这次 1h49m 收尾的时间账）和 §4（三个不是 change 自己造成的阻塞），
再决定要打 §5 的哪条假设。最该先测的是 **H1 固定成本** 与 **H3 共享工作树**：
一次小 change 的收尾 ≈ 5 分钟全量门禁 × 多次重跑 + 44 分钟 review 等待；门禁读的是整棵共享工作树
（别的 agent 的 untracked 测试、别的 mutation run 的全局锁都能把 closeout 卡死）。
