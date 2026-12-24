---
status: 已定性
opened: 2026-12-23
review: skipped
reviewed: 2026-12-24
reviewer: 
review_note: 六项可验收结论已写入 issue 2026-12-24-batch-bug-fix-closeout-contracts；研究只准备该卡，实施复核由该卡落地承担。
---

# 批量修 Bug 效能复盘：为何 Waves 1-4 后仍只有约 1/3 速度：为何 Round 6/7 批量修 bug 收尾耗时仍是实现耗时的 3-4 倍？如何根治反向补丁同步税、收据失效、伪批处理与工序错配，在不降门禁底线前提下实现 3x 提速？

> 问题：为何 Round 6/7 批量修 bug 收尾耗时仍是实现耗时的 3-4 倍？如何根治反向补丁同步税、收据失效、伪批处理与工序错配，在不降门禁底线前提下实现 3x 提速？
> 消费者：用户委托（2026-12-23 追问；承接 [2026-12-21-round3-closeout-speed-retro](../2026-12-21-round3-closeout-speed-retro/README.md) 与 [2026-12-22-closeout-tail-anatomy](../2026-12-22-closeout-tail-anatomy/README.md)）
> 产出的卡：[2026-12-24-batch-bug-fix-closeout-contracts](../../issues/2026-12-24-batch-bug-fix-closeout-contracts.md)
> 结论：Round 6/7 收据零命中的历史原因是没有调用 `closeout --apply`；拆键后 `test:spec` / `test:e2e` 仍必须键入代码字节与它们读到的 `docs/` + `openspec/`，未读 `_backlog` 卡片正文可以不进这两条 lane。静态围栏可保留，用 `reverse-patch --write` 降低刷新税。`closeout --apply` 作默认路径，`skippedCarried` 不能当成全部关完。`prove-red --batch` 可以合桶并回写，每张卡仍必须自己红、自己绿。波次收口不改现有逐 change pack 门禁。8–15 只作过程启发。「改造后 3x」仍是未测量目标。
> 归档：2026-12-24

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [batch-bug-fix-velocity.md](batch-bug-fix-velocity.md) | 活文档：2026-12-24 核对后的六项未决契约可验收结论、红线守恒与待审定拆卡路线 | 2026-12-24 |
| [2026-12-23-round6-round7-measurements.md](2026-12-23-round6-round7-measurements.md) | 时点记录：Round 6/7 精确 git 时间账、`history.jsonl` 遥测、缓存与源码坐标取证 | 2026-12-23 |
| [2026-12-23-recurrence-history.md](2026-12-23-recurrence-history.md) | 时点记录：复发史建账——逐波时间线（11-16 起）、失败模式复发台账 M1–M8、已试机制结局审计、runtime/ 考古 | 2026-12-23 |
| [2026-12-24-undecided-contracts.md](2026-12-24-undecided-contracts.md) | 时点记录：收据键、反向补丁证据、closeout 入口、prove-red 批处理、波次收口、拆卡边界的一手源核对与可验收结论 | 2026-12-24 |
