---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: GATE_LIST exported; gate proof validated; install test deleted; verify still runs pack-install; test 985/985, verify 17 gates.
---

# Issue: Install 证明一次：spec-trace gate proof，删 install 测试

## 问题与期望结果

`pack-install` 在 `pnpm verify` 里已经真实打包/安装/组合 tarball；但
`the removed install-gate test` 在 `pnpm test` 里又跑一遍（24.3s），
CI 的 `test:coverage` 又跑同一 suite。install 证明被付 2–3 次。

期望：install 只有一个真实执行点（`pack-install`），`tests` 不再重跑；
`docs/spec-trace.md` 的两条 distribution proof 改成 `gate: pack-install`，
spec-trace guard 接受并校验已注册的 gate。

## 当前情况

- `GATE_LIST` 在 `runAllGates` 函数体内，guard 无法读取；
- spec-trace guard 只接受 `` `path` :: test name`` 或 `human:`；
- 两条 distribution 行都指向 `the removed install-gate test`；
- `pnpm test` 985 个测试中 install 测试 24.3s，占总时长的大头。

## 未决问题

- gate proof 是否等于“测试”？——不是测试，是确定性的 gate 结果；spec-trace
  仍要求 proof 指向一个可执行的断言，gate 必须已注册且由 verify 执行。
- 删除测试会不会丢负例？——`pack-install` 的失败诊断由 gate 自己的 fixture/
  真实运行覆盖；`the removed install-gate test` 只是重跑同一 gate。
- 其他 install surface 测试？——`tests/installation/*` 是 fake-host 逻辑，保留。

## 下一步

1. `checks/gates/index.mjs` 导出 `GATE_LIST`（`runAllGates` 复用）；
2. `tests/contracts/spec-trace.test.mjs` 接受 `gate: <name>` 并校验注册；
3. 改两条 distribution proof；删 install-gate 测试；
4. 更新 tests/checks/dev README、67/AGENTS 中“test 重跑 install”的表述；
5. 加 D109；全量 `pnpm test`（应显著变快）/`verify`。

## 方案与取舍

- **gate proof（选中）**：install 只跑一次；guard 仍知道 proof 对应的 gate。
- **保留测试**：多跑 24s + CI 重复；不选。
- **把测试改成读 verify report**：又引入缓存/树/时间窗，刚删过；不选。
- **proof 指向 install.mjs 的 checkPackInstall**：文件名不是测试，guard 会误判；
  不选。

## Change map

- change_count: 1
- changes: `2026-11-04-install-proof-once`
- carried_by: none
- why_this_many: guard + gate list + spec-trace + test removal 是同一证明所有权；
  无产品行为 delta，走 skip_specs。
- not_split_because: 只加 gate proof 不删测试没有收益；只删测试 guard 会红。
- landing_order: none

## 验收标准

- `GATE_LIST` 导出且 `runAllGates` 复用它；
- spec-trace 接受 `gate: pack-install`，拒绝未注册 gate；
- `the removed install-gate test` 删除，`pnpm test` 不再跑真实 install；
- `pnpm verify` 仍有 `pack-install` PASS；`pnpm test`/`test:coverage` 全绿；
- 文档不再说 install test 重跑；D109 记录决策。

## 落地关联

- change: `2026-11-04-install-proof-once` (archived 2026-11-04)
