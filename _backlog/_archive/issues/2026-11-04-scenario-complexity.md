---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: pure per-row extraction; allowlist 7->6; scenario tests and full suite green.
---

# Issue: 还掉 checkDerivedV6 的复杂度债（42→<40）

## 问题与期望结果

`complexity-budget.json` 还有 7 条债，最小的是
`gates/scenario.mjs::checkDerivedV6` = 42（预算 40）。期望抽一条 per-row
校验 helper，把 allowlist 降到 6 条。

## 当前情况

- `checkDerivedV6` 把“读表/读 model/逐行校验/收尾”全放在一个函数；
- 循环体里每行的 unit/output/refs 校验占了大半决策点；
- 这段逻辑只被 `checkDerivedV6` 使用，没有第二个消费者。

## 未决问题

- helper 会不会自己超 40？——只承接单行校验，预计 ~20；verify 可验证。
- 行为是否变？——循环顺序、错误文本、continue 语义保持不变（顶层
  continue 改成 return，内层 continue 保留）。

## 下一步

1. 抽 `checkDerivedRow(row, columns, entries, values, seen, errors)`；
2. `checkDerivedV6` 循环只调用 helper；
3. 从 allowlist 删 `checkDerivedV6`；
4. `pnpm test`/`verify`；0-change 关闭。

## 方案与取舍

- **抽 per-row helper（选中）**：最小改动，allowlist 缩小。
- **重写整个 gate**：风险大；不选。
- **提高预算**：违反 allowlist 只缩小的规则；不选。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯局部重构 + 债表收缩。
- not_split_because: 一个函数的一刀。
- landing_order: none

## 验收标准

- `checkDerivedV6` 不在 allowlist；gate PASS；helper <40；
- `scenario` 测试与全量 `pnpm test` 绿；行为不变。

## 落地关联

- change: none (direct: 纯局部重构 + 债表收缩。)
