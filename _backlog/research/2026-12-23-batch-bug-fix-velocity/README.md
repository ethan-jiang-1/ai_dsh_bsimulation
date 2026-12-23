---
status: 调研中
opened: 2026-12-23
---

# 批量修 Bug 效能复盘：为何 Waves 1-4 后仍只有约 1/3 速度：为何 Round 6/7 批量修 bug 收尾耗时仍是实现耗时的 3-4 倍？如何根治反向补丁同步税、收据失效、伪批处理与工序错配，在不降门禁底线前提下实现 3x 提速？

> 问题：为何 Round 6/7 批量修 bug 收尾耗时仍是实现耗时的 3-4 倍？如何根治反向补丁同步税、收据失效、伪批处理与工序错配，在不降门禁底线前提下实现 3x 提速？
> 消费者：用户委托（2026-12-23 追问；承接 [2026-12-21-round3-closeout-speed-retro](../../_archive/research/2026-12-21-round3-closeout-speed-retro/README.md) 与 [2026-12-22-closeout-tail-anatomy](../../_archive/research/2026-12-22-closeout-tail-anatomy/README.md)）
> 产出的卡：—（待用户审定后拆为 P0/P1 issue，建议路线见 `batch-bug-fix-velocity.md` §6）
> 结论：—（调研中：已定位 Waves 1-4 之外的 5 个剩余结构根因——`docsDigest` 击穿 `test:e2e` 收据导致 Round 6/7 零使用、静态反向补丁第二事实源刷新税、`prove-red --batch` 伪批处理与只验不写、30 卡单批爆炸半径与工序错配、以及缺少自动填表与波次级全量收口）
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [batch-bug-fix-velocity.md](batch-bug-fix-velocity.md) | 活文档：5 大根因深度拆解、P0/P1 改造蓝图、红线守恒与建议拆卡路线 | 2026-12-23 |
| [2026-12-23-round6-round7-measurements.md](2026-12-23-round6-round7-measurements.md) | 时点记录：Round 6/7 精确 git 时间账、`history.jsonl` 遥测、缓存与源码坐标取证 | 2026-12-23 |
| [2026-12-23-recurrence-history.md](2026-12-23-recurrence-history.md) | 时点记录：复发史建账——逐波时间线（11-16 起）、失败模式复发台账 M1–M8、已试机制结局审计、runtime/ 考古 | 2026-12-23 |
