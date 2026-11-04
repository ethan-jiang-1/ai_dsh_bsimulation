---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: five hash copies/two legacy/two candidate setups extracted; test 981/981, verify 17 gates.
---

# Issue: 抽 hashes/makeLegacy/candidate 重复 fixture

## 问题与期望结果

12 行窗口扫描发现测试 fixture 重复：

- `hashes()`/`fileHashes()` 在 5 个 cockpit/core 测试中各一份，逻辑相同；
- `makeLegacy()` 在 `runs.test` 与 `run-record.test` 重复；
- `cockpit-process`/`cockpit` 的“已耗尽 candidate” setup 重复。

期望：抽到共享 helper；测试行为不变。

## 当前情况

- 5 份 hash 函数逐字相同；3 处调用；
- 2 份 makeLegacy 逐字相同；
- 13 行 candidate setup 逐字相同；
- 都是测试 fixture，无产品代码。

## 未决问题

- hash helper 放哪？——`tests/helpers/hash.mjs`（与 paths/run 同级）；
- makeLegacy 依赖 4 个 bundle writer，放 `tests/helpers/legacy.mjs`；
- candidate setup 是 cockpit 专属，放 `tests/lib/cockpit/fixtures.mjs`。

## 下一步

1. 新增 3 个 helper；
2. 5 个 hash 调用改 import；2 个 makeLegacy 改 import；2 个 candidate 改 helper；
3. 更新 helpers README；全量 test/verify。

## 方案与取舍

- **抽 helper（选中）**：每份 fixture 一个实现。
- **保留本地副本**：重复；不选。
- **把 candidate 放全局 helpers**：只 cockpit 用；不选。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 测试-only fixture 去重。
- not_split_because: 三个同类重复。
- landing_order: none

## 验收标准

- hash/makeLegacy/candidate 各只剩一个实现；
- `pnpm test`/`verify` 绿；无产品代码变化。

## 落地关联

- change: none (direct: 测试-only fixture 去重。)
