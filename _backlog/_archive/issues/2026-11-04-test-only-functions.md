---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: product grep zero callers; helper-only tests removed; tsc unused clean; test 983/983, verify 17 gates.
---

# Issue: 删 5 个 test-only 产品函数

## 问题与期望结果

静态扫描（产品引用为零、测试是唯一消费者）发现 5 个函数：

- `boundRunForUrl`（`cockpit/routes.mjs`）
- `candidateDraftingAuthorized`（`lib/decisions.mjs`）
- `finalBriefErrors`（`lib/gates/brief.mjs`）
- `hasPatchContent` / `appendRows`（`scripts/bsim/profile-patch.mjs`）

期望：删函数 + 只测这些 helper 的测试；无产品行为变化。

## 当前情况

- 产品 `rg` 只命中定义；测试 import 后直接断言；
- 不是 module-surface pin 的 API；
- `finalBriefErrors` 删后 `briefDigest` import 也失去消费者；
- `appendRows` 删后 `nonEmptyFlowArray` 仍被其他函数使用（tsc 只报 briefDigest）。

## 未决问题

- 删测试会不会丢行为？——测试只覆盖 helper 本身，没有公共入口；真实 gate/CLI
  行为由其他测试覆盖。
- 是否需要保留 API 兼容？——没有消费者，且不在 module-surface；删除。

## 下一步

1. 删 5 个函数；
2. 删/改对应测试（保留同文件其他行为测试）；
3. 清 `briefDigest` import；`tsc --noUnusedLocals` 复扫；
4. `pnpm test`/`verify`；0-change 关闭。

## 方案与取舍

- **删除（选中）**：产品零调用，测试只是自证；surface 更小。
- **保留并标 deprecated**：没有消费者，只增导航成本。
- **移到测试 helper**：函数是产品实现的一部分，不是 fixture；删除更干净。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯 test-only 死代码删除。
- not_split_because: 同一扫描结果。
- landing_order: none

## 验收标准

- 5 个函数不在树里；对应测试删除/收敛；
- `tsc --noUnusedLocals` 0；`pnpm test`/`verify` 绿；无行为变化。

## 落地关联

- change: none (direct: 纯 test-only 死代码删除。)
