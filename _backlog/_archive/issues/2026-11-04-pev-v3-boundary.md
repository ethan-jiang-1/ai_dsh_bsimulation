---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-06
reviewer: agent (deepseek-v4.1)
review_note: test-only: v3 PEV boundary pinned; M11 killed; 984/984 pass
---

# Issue: PEV v4 边界在 v3 run 上无测试

## 问题与期望结果

变异审计 M11 把 `checkPev` 的 `run_schema_version >= 4` 改成 `>= 3`，现有
`tests/lib/gates/comparison-round.test.mjs` 全部通过：v4 PEV 规则被提前应用
到 v3 run 时，没有测试能发现。期望：有一个 v3 run 的测试钉住 v4 边界的
“不适用”行为。

## 当前情况

- 变异点：`packages/bizsim-pack/src/lib/gates/pev.mjs:37`；
- 现有 comparison-round 测试都跑当前 schema；legacy-runs 测试覆盖 v7..v10 的
  兼容，但没有覆盖 v3/v4 的 PEV 分支；
- M11 在第二轮审计中仍是 survivor（10/12 killed）。

## 未决问题

- v3 run 的 PEV 应该“不适用”还是“legacy skip”？——按 `legacy-runs` 的
  兼容规则确定，不猜。
- 测试放在 `comparison-round.test.mjs` 还是 `legacy-runs` 相关 suite？——按
  被测行为归组。

## 下一步

1. 读 `legacy-runs` 的 v3/v4 PEV 规则，写一个 v3 run 的断言；
2. 重新跑 M11，确认 killed；
3. 0-change 关闭（测试-only）。

## 方案与取舍

- **只加一个 v3 测试（选中）**：最小、直接针对 survivor；不改产品代码。
- **改 `checkPev` 的边界**：先证明现状是错的；没有证据前不动产品。
- **忽略**：v3 是 legacy 边缘，但边界漂移会静默改变 legacy 判定，不选。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 测试-only，无行为变化。
- not_split_because: 一个边界断言，不拆。
- landing_order: none

## 验收标准

- 新增测试在 `>= 4` 被改成 `>= 3` 时失败（M11 killed）；
- 正常树全绿；
- 不改产品代码，无 spec delta。

## 落地关联

- change: none (direct: 测试-only，无行为变化。)
