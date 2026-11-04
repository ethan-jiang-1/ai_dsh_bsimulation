---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: three pure extractions; smoke helper runs profile-smoke via verify, gate/cockpit tests unchanged; test 983/983.
---

# Issue: 去重：smoke runner、gate readState、cockpit basis counts

## 问题与期望结果

审计的 8 行重复窗口里，有三处是纯代码重复：

- `checks/release/{profile,tag,upgrade,home-canary}-smoke.mjs` 各有一份完全相同的
  `run(file,args,env,cwd)`（`execFileSync` + 300s timeout + `NODE_V8_COVERAGE=''`）；
- `src/lib/gates/{authorize,record,review,sources}.mjs` 各有一份
  `try { state = readState(runDir) } catch { return state: ... }`；
- `src/cockpit/process.mjs` 的 `basisSummary` 与 `projection.mjs` 的 `basisStats`
  各写一遍 `count(status)` 和 total/usable/conditional/missing/conflicting。

期望：三个 helper 各收一处；行为不变。

## 当前情况

- 4 份 `run()` 完全相同；
- 4 份 gate readState 包装相同，错误字符串都是 `state: ${error.message}`；
- 2 份 basis 汇总相同，只是读文件方式不同（`fs.readFileSync` vs `read`）；
- 这些文件都有现有测试；改动是搬运，不是行为。

## 未决问题

- smoke helper 的签名？——`makeRunner(root)` 返回原 `run` 兼容函数；
- gate helper 返回什么？——`{ state }` 或 `{ error }`，错误已带 `state: ` 前缀；
- cockpit helper 放哪？——`src/cockpit/basis-counts.mjs` 只导出纯函数；
- 测试 helper 的 6 个 `freshRun`/5 个 `bsim`/11 个 `tmp` 本轮不动：语义不同，
  合并风险大于收益；另卡。

## 下一步

1. 新增 `checks/release/smoke-run.mjs`，四个 smoke 改 import；
2. 新增 `src/lib/gates/read-state.mjs`，四个 gate 改用；
3. 新增 `src/cockpit/basis-counts.mjs`，两个 cockpit 模块改用；
4. `pnpm test` / `verify` 全绿；0-change 关闭。

## 方案与取舍

- **三个 helper（选中）**：每处只保留一个实现，测试覆盖现有路径。
- **测试 helper 大合并**：暂不做；`freshRun` 语义不同，`bsim`/`tmp` 需要逐文件
  核对默认 env/前缀，收益小、回归面大。
- **合并 gate 文件/拆分 openspec gate**：不是去重；不做。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 纯实现去重，无行为变化。
- not_split_because: 三个 helper 同属一轮低风险搬运。
- landing_order: none

## 验收标准

- 三个重复块各只剩一个实现；
- 相关单测与全量 `pnpm test` 绿；`pnpm verify` 17 gates PASS；
- 无产品行为、schema、vendor 变化。

## 落地关联

- change: none (direct: 纯实现去重，无行为变化。)
