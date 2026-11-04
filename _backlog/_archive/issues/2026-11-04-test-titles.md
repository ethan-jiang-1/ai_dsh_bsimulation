---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: titles only; both layers kept; targeted tests green.
---

# Issue: 区分 CLI/installer 两层同名测试

## 问题与期望结果

两个测试标题在 CLI 与 installation 两层重复：

- `a schema-1 record is read and upgraded on the next setup`
- `setup refuses before writing when the pack is not a profile layer`

行为不同（CLI vs installer 入口），但同名让 JUnit/失败列表无法区分。期望：
保留两者，标题加层名前缀。

## 当前情况

- CLI: `tests/cli/setup-data.test.mjs`、`tests/cli/setup.test.mjs`
- installer: `tests/installation/setup-doctor-boundaries.test.mjs`
- 同名不是重复测试，而是同一契约的两个入口。

## 未决问题

- 是否删一个？——不；两层入口不同，删除会丢覆盖。
- 前缀用 `CLI` / `installer`？——是，简短且与目录一致。

## 下一步

1. 改 4 个标题加层名前缀；
2. 目标测试；0-change 关闭。

## 方案与取舍

- **改名（选中）**：保留覆盖，失败可定位。
- **删除一个**：丢入口层覆盖；不选。
- **不动**：JUnit 无法区分；不选。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯测试标题。
- not_split_because: 4 个字符串。
- landing_order: none

## 验收标准

- 4 个标题带 `CLI`/`installer` 前缀；
- 目标测试绿；无产品变化。

## 落地关联

- change: none (direct: 纯测试标题。)
