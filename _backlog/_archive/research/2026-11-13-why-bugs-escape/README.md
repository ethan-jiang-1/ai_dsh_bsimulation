---
status: 已定性
opened: 2026-11-13
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: 结论成立并被 schema 空格落地（observable-done）；"先红检查"转入 dsh-test-strategy 的 L7 由 bug-guard-loop 卡承载；两处链接随归档目录修正。
---

# 为什么"验收通过"的波次会漏出 22 个 bug：完成标准的替代品化

> 问题：我们怎样在流程里把"完成"从"检查表绿了"改回"有人在真入口看到它工作"
> 消费者：[observable-done](../../issues/2026-11-13-observable-done.md)（已结）；上游转交 [why-bugs-escape → dsh-test-strategy L7](../2026-11-13-dsh-test-strategy/README.md)
> 产出的卡：[observable-done](../../issues/2026-11-13-observable-done.md)、
> [landing-means-change](../../issues/2026-11-13-landing-means-change.md)、
> [bug-guard-loop](../../issues/2026-11-13-bug-guard-loop.md)
> 结论："完成"被三个可控替代品（文件、夹具、诚实字段）接管，所以在门禁可被形式满足时一定假绿；修复必须把规则放进模板空格而不是文档，并用"先红检查"给修复面增加分辨力。
> 归档：2026-11-13

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-11-13-why-bugs-escape.md](2026-11-13-why-bugs-escape.md) | 数据、机制、装修类比、规则落点与可证伪点 | 2026-11-13 |
| [2026-11-13-schema-experiment.md](2026-11-13-schema-experiment.md) | 两个 fresh agent 的 v1/v2 模板对照实验，暴露"非空≠已采集" | 2026-11-13 |
