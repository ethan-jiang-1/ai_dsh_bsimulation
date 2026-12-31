---
status: 已定性
opened: 2027-01-01
review: skipped
reviewed: 2026-12-31
reviewer: 
review_note: 研究结论已由 bisect 与隔离实验支撑；实现归 issue 2027-01-01-ci-red-remediation。
---

# CI 为什么从 12-27 起一直红：0.7.4/0.7.5 的 tag CI 为什么仍红：annotated-tag 警告、whole-client reconnect 失败、dsh-page 探针失败各是什么？

> 问题：0.7.4/0.7.5 的 tag CI 为什么仍红：annotated-tag 警告、whole-client reconnect 失败、dsh-page 探针失败各是什么？
> 消费者：[2027-01-01-ci-red-since-dec27](../../issues/2027-01-01-ci-red-remediation.md)
> 产出的卡：[2027-01-01-ci-red-since-dec27](../../issues/2027-01-01-ci-red-remediation.md)
> 结论：dsh-page 失败是探针 wait 重构回归（bisect→76975e50c，回退 page-replay.ts 即 PASS）；annotated-tag 是 actions/checkout 对 tag push 的 lightweight ref 副作用；reconnect 是间歇失败（根因未定）。
> 归档：2027-01-01

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2027-01-01-ci-red-three-failures.md](2027-01-01-ci-red-three-failures.md) | CI 从 12-27 起红的三项失败：annotated-tag 警告、reconnect 失败、dsh-page 探针；含已排除假设 | 2027-01-01 |
