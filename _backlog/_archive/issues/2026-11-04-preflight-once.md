---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: default coverage, skip-coverage fallback to test; docs updated; verify 17 gates.
---

# Issue: release:preflight 只跑一次 test/coverage

## 问题与期望结果

`checks/release/preflight.mjs` 的 steps 同时包含 `test` 和 `test:coverage`；后者
运行同一套 tests 并加覆盖率与 floor。同一次 preflight 付两遍。

期望：默认只跑 `test:coverage`；只有 `--skip-coverage` 时才跑 `test`，保留无覆盖
路径的行为。

## 当前情况

- `steps` 无条件含 `['test', ['test']]`，再按 `--skip-coverage` 追加 coverage；
- CI keyless 已做过同样的减法（只留 coverage）；
- preflight 的 help/README 把两个都列出来。

## 未决问题

- `--skip-coverage` 时是否仍要 test？——要；否则没有测试。
- coverage 失败是否仍算 preflight 失败？——是。

## 下一步

1. 改 steps：默认 `test:coverage`，skip 时 `test`；
2. 更新 help 文案与 `docs/guides/65-release.md` 的步骤说明；
3. 语法/单测；0-change 关闭。

## 方案与取舍

- **条件二选一（选中）**：一次 suite，保留 skip 路径。
- **删 test**：`--skip-coverage` 会失去测试；不选。
- **不合并**：重复跑一遍；不选。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 工具脚本去重，无产品行为。
- not_split_because: 一个 steps 数组。
- landing_order: none

## 验收标准

- 默认 preflight 只有 `test:coverage`，不再有独立 `test`；
- `--skip-coverage` 仍有 `test`；
- `pnpm openspec:check`/`verify` 绿；不发版。

## 落地关联

- change: none (direct: 工具脚本去重，无产品行为。)
