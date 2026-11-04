---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: 11 mechanical tmp replacements; test 983/983; no product behavior.
---

# Issue: 测试清理：11 个 tmp() 收进 tempDir

## 问题与期望结果

11 个测试文件各自写了一份 `tmp()`：`mkdtempSync(os.tmpdir(), '<prefix>')` +
`test.after(rm)`。`tests/helpers/paths.mjs` 已有 `tempRoot`，但缺一个“注册清理”
的入口。期望：加 `tempDir(prefix)`，11 处改为一行调用；测试行为不变。

## 当前情况

- `tempRoot` 只创建，不注册清理；
- 11 份 `tmp()` 的前缀不同，语义相同（`case-tar` 没有清理，新 helper 会补上）；
- 没有产品代码变化。

## 未决问题

- `tempDir` 是否导入 `node:test`？——是；`test.after` 在测试上下文注册清理；
- `case-tar` 原本不清理，是否改变？——新 helper 会清理，是测试卫生改进；
- `bsim()` 的 4 个本地包装是否合并？——默认 env 不同（`DSH_HOME:''` 等），
  本轮不动；另卡。

## 下一步

1. `paths.mjs` 加 `tempDir`；
2. 11 个文件改 import + 一行 `tmp()`；
3. 全量 `pnpm test`；0-change 关闭。

## 方案与取舍

- **tempDir（选中）**：一处创建 + 清理，前缀仍由调用方给。
- **保留 11 份**：重复且容易忘清理；不选。
- **强合并 `bsim()`/`read()`/`write()`**：语义差异需逐个核对；不在本轮。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 测试-only 去重，无产品行为。
- not_split_because: 一个 helper + 机械替换。
- landing_order: none

## 验收标准

- 11 个 `tmp()` 都调用 `tempDir`，无重复 mkdtemp/after 块；
- `pnpm test` 全绿；
- 无产品代码/schema 变化。

## 落地关联

- change: none (direct: 测试-only 去重，无产品行为。)
