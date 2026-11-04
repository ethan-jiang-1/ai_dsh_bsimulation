---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: three internal helpers unexported; symlink/containment still covered via enterSession; surface pin removed; test 981/981, verify 17 gates.
---

# Issue: 收掉 3 个内部 helper 的多余 export

## 问题与期望结果

`runInsideWorkspace`、`runsIn`、`validSessionId` 只在各自文件内部调用，
export 的唯一外部消费者是测试。期望：收成模块私有；测试走公共入口。

## 当前情况

- `runsIn` 被 `resolveRunForSession` 调用；
- `runInsideWorkspace` 被 `enterSession` 调用；
- `validSessionId` 被 `findSessionDir` 调用；
- `validSessionId` 还在 module-surface 被 pin；另外两个无 pin；
- host-workspace 测试直接 import 前两个，并直接测 containment/symlink。

## 未决问题

- 直接 containment 测试是否有价值？——有，安全回归；改走 `enterSession`，
  保留 symlink escape / symlink workspace 两个断言。
- `runsIn` 的 dot/underscore 跳过是否要测？——用 `resolveRunForSession`
  的单 run 解析覆盖（同一 helper）。
- `validSessionId` 测试？——仅 surface pin；内部 predicate，删除 pin 后不测。

## 下一步

1. 三个函数去 `export`；
2. host-workspace 测试改为 `enterSession` + `resolveRunForSession`；
3. module-surface 去掉 `validSessionId`；
4. `pnpm test`/`verify`；0-change 关闭。

## 方案与取舍

- **收 export（选中）**：surface 更小；内部行为保留。
- **保留 export 作测试 seam**：测试方便，但产品 API 多三个名字；不选。
- **删函数**：内部在用；不可。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯 export 收缩，无行为变化。
- not_split_because: 三个同类 internal seam。
- landing_order: none

## 验收标准

- 三函数不是 export；
- module-surface 不含 `validSessionId`；
- symlink containment 仍由 `enterSession` 覆盖；
- `pnpm test`/`verify` 绿；无行为变化。

## 落地关联

- change: none (direct: 纯 export 收缩，无行为变化。)
