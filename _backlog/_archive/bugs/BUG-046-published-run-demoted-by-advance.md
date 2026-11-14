---
status: 已修
opened: 2026-11-13
severity: P2
fix: direct
review: agent
reviewed: 2026-11-14
reviewer: agent
review_note: Fix and named regression reviewed at close; red-first evidence in 修复关联; pnpm test, pnpm test:coverage, pnpm verify:fast green.
---

# BUG-046: 重跑 advance --to closed 把已发布 run 降级

## 症状

对已 `bsim publish` 的 run 再跑一次 `bsim advance <run> --to closed`：

```text
publish: exit=0
after publish: accepted_working_view
re-advance closed exit=0
re-advance stdout status= closed_unpublished
state after re-advance: closed_unpublished
```

命令退出 0，把 `accepted_working_view` 静默改回 `closed_unpublished`，并追加一行 PASS
check。发布的 run 被“降级”，且没有 --force/拒绝。

## 根因

- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs:127`：same-phase
  re-advance 绕过 `isTransitionAllowed`，直接进入写入；
- `:169-171`：`draft.status = target === 'closed' ? 'closed_unpublished' : ...`
  无条件把 closed 目标写成 `closed_unpublished`，不看当前 status。

## 复现

```sh
node runtime/tmp/explore/audit-cli/repro-published-readvance.mjs
```

## 本该红的检查

`publish` 测试覆盖了重复 publish 失败与状态不变，但没有“publish 后重新 advance 到
closed”的断言；same-phase re-advance 也没有被 phase/status guard 覆盖。

## 修好判据

- 永久回归: `tests/cli/lifecycle.e2e.mjs` ::
  `re-advancing a published run keeps accepted_working_view`。
- `advance` 对 `accepted_working_view` 的 same-phase closed 请求拒绝（或 no-op），
  不写 state/check 行；要改发布状态的唯一入口仍是 `publish`。
- 保证重复 `publish` 仍失败且状态不变。

## 修复关联

- 期望 `fix: direct`（lifecycle 的 same-phase/published guard）。
- oracle：`openspec/specs/run-protocol/spec.md:661-664`（只有 publish 设置
  accepted_working_view）、`:679-682`（第二次 publish 失败不改状态）、`:685-687`
  （published closed run 不被重写）；D14。
- 证据（2026-11-14，direct）: `tests/cli/lifecycle.e2e.mjs` :: re-advancing a published run keeps accepted_working_view 先红后绿；`pnpm test` 全lane通过。
