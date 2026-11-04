---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: noUnusedLocals scan 0 after removal; four functions had zero references/calls; sessionEnter left as untested live route. test 985/985.
---

# Issue: 死局部/死函数：8 个 unused + 4 个零调用

## 问题与期望结果

用 `tsc --noUnusedLocals --noUnusedParameters` 扫产品 `src` + `scripts`，得到 8
个未使用局部/导入；再用 lcov `FNDA:0` + 静态引用计数，得到 4 个零调用函数。
期望：删掉，产品代码无死名字。

## 当前情况

未使用：

- `commands/lifecycle.mjs` init 的 `positional`；
- `commands/start.mjs` 的 `path` import；
- `commands/profile-patch.mjs` 的 `topLevelEntryLines`；
- `cockpit/projection.mjs` `refusal(runDir, state)` 的 `state`；
- `host/session-link.mjs` 的 `effectiveCwd`、`caseDirForWorkspace`；
- `lib/session-log.mjs` 的 `findSessionLog`；
- `lib/setup-record.mjs` `validateSetupRecord(home, ...)` 的 `home`。

零调用函数：`topLevelEntryLines`、`effectiveCwd`、`caseDirForWorkspace`、
`findSessionLog`（`sessionEnter` 是未测试的 route handler，不是死代码）。

## 未决问题

- 是否把 `--noUnusedLocals` 加进 static-shapes gate？——本轮先不加；它是新 gate
  规则，另卡/决策。先用一次性扫描清债，避免为减法再加机制。
- `sessionEnter` 零覆盖？——route 未测试，不是死代码；属于测试缺口。

## 下一步

1. 删 4 个死函数和 4 个未使用局部/导入；
2. `tsc --noUnusedLocals` 复扫为 0；
3. 目标测试 + 全量 `pnpm test`；0-change 关闭。

## 方案与取舍

- **删除（选中）**：零引用、零行为。
- **保留并加注释**：没有消费者；增加导航成本。
- **加 noUnusedLocals gate**：好，但属于新规则；先清债，再单独决定。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯死代码删除，无行为变化。
- not_split_because: 一次扫描结果，一起清。
- landing_order: none

## 验收标准

- `tsc --noUnusedLocals --noUnusedParameters` 对产品文件 0 条未使用；
- 4 个零调用函数不在树里；
- `pnpm test`、`pnpm verify` 全绿；无产品行为变化。

## 落地关联

- change: none (direct: 纯死代码删除，无行为变化。)
