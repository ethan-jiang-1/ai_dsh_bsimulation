---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: only the pin referenced the export; hasDecisionTypeAt remains used; test 987/987, verify 17 gates.
---

# Issue: 收掉 zero-hit 的 hasDecisionType 导出

## 问题与期望结果

`hasDecisionType` 在 lcov 里 `FNDA:0`，全仓只有定义/re-export/module-surface
pin；`hasDecisionTypeAt` 才有产品调用。module-surface 的注释说每个 export 都
是导航成本；没有消费者的 export 应收掉。

期望：删 `hasDecisionType` 的定义、ledger re-export 和 module-surface pin；
`hasDecisionTypeAt` 不动。

## 当前情况

- `decisions.mjs` 定义 `hasDecisionType` 与 `hasDecisionTypeAt`；
- `ledger.mjs` 两个都 import/re-export；
- `structure`/`final` gates 只用 `hasDecisionTypeAt`；
- `module-surface` 把 `hasDecisionType` pin 成公开 API；这是唯一“消费者”。

## 未决问题

- 是否可能是外部 API？——pack 的 lib 不是发布 API，module-surface 是仓内 guard；
  全仓无调用，删除是 surface 减法。
- `hasDecisionTypeAt` 是否也死？——不，两个 gate 在用。

## 下一步

1. 删 `hasDecisionType` 定义/导入/re-export/pin；
2. `module-surface` 与相关 gate 测试；全量 test/verify；
3. 0-change 关闭。

## 方案与取舍

- **删除（选中）**：零消费者；surface 更小。
- **保留并标注**：没有理由；增加导航成本。
- **删 `hasDecisionTypeAt`**：产品在用；不选。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯未用 export 删除。
- not_split_because: 一处 surface + 一个 pin。
- landing_order: none

## 验收标准

- `hasDecisionType` 不在树里；
- module-surface 测试绿；`pnpm test`/`verify` 绿；无产品行为变化。

## 落地关联

- change: none (direct: 纯未用 export 删除。)
