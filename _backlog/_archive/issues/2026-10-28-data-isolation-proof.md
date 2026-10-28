# Issue: 数据隔离只有零件，没有一条端到端的 T5 证明

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

FAQ 24 §07 把 T5（data isolation）列为"只要插件持久化状态就必须有"的验收面：
两个会话/两个 case 不能串，安装不能污染 home，schema 不匹配必须 fail closed，
spine 里不能出现秘密。我们有零件，但没有一条能整体复述这个承诺的证明：

- `tests/lib/core/isolation.test.mjs` 只证明两个独立进程写两个目录；
- `tests/lib/state/state.test.mjs` 用 `withLock` 证明 stale lock 与 live writer，
  但不是两个 `bsim advance` 真正抢同一个 case；
- `checks/release/profile-smoke.mjs` 证明装/卸不写 pack 树，但没有安装前后
  `$DSH_HOME` 的目录 diff（哪些路径被创建、是否只有预期路径）；
- receipt 的"不串会话"由 `findPresentReceipt` 的 session id 过滤覆盖，已够。

期望：一条（或两条）测试能回答"两个写者同时来会怎样"和"一次 setup 到底在 home
里留下了什么"，并且失败时能指出是哪一个断言。

## 当前情况

- 单写者是 `state.json` 的锁 + 原子 rename；并发正确性目前靠锁原语的单测。
- `profile-smoke` 在安装后比对 pack 树哈希，但不枚举 home 新增路径。
- `case-boundaries` / `home-resolution` 覆盖的是"不许写到哪"，不是"写了哪些"。

## 未决问题

已定（2026-10-28）：

1. **并发用真实两进程，证明 fail-closed。** 一个 holder 进程持锁超过 2s 等待窗口，
   第二个 `bsim advance` 必须以 "locked by another bsim process" 退出、state 不变；
   holder 释放后再跑一次必须成功、`revision` 只 +1。in-process 交错证明不了跨进程锁。
2. **home diff 用白名单。** 快照 setup 前后的 home 路径集合，新增项必须落在
   `profiles/`、`bizsim/`、`workspace-documents/` 之内；用 `makeFakeDsh`，不拉真
   vendor 构建。
3. **写一条 requirement。** 并发下"等待、超时即失败、不丢更新"是单写者契约的一部分，
   挂到 `run-protocol` 的 "state.json has exactly one writer" 上。

## 下一步

开 change `state-writer-concurrency`：delta + 两个测试 + 67 证明表一行。

## 方案与取舍

- 只补测试（0 change）：最快；但"并发只有一个成功"目前没有 spec 语句，测试会
  悬空。
- 加一条 `run-protocol` requirement（1 change）：把"单写者在并发下仍成立"写死；
  代价是一次 delta + trace 行。
- 不做 home 全量 diff：噪声大；用白名单 + 新增路径集合更稳。

## Change map
- change_count: 1
- changes: state-writer-concurrency
- why_this_many: 一个并发单写者契约；失败路径与 home 白名单是同一个"隔离"问题的两面。
- not_split_because: 只补并发测试会让 home 写入仍然没有验收面；只做 home diff 回答不了丢更新。
- landing_order: run-protocol delta -> 两个红测试（行为已存在，预期直接绿）-> 67 证明行。

## 验收标准

- 两个并发 `bsim advance` 对同一 case：恰好一个成功、一个以锁错误退出，state
  只前进一次。
- `bsim setup` 前后 home 的新增路径全部在 `profiles/`、`bizsim/`、
  `workspace-documents/` 白名单内，且 `bsim clean` 后只剩空目录。
- 两条测试都能在失败时报出具体断言。

## 落地关联
- change: `state-writer-concurrency` (archived 2026-10-28)
