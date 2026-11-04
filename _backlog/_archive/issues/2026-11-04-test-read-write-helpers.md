---
status: 已结
opened: 2026-11-04
type: Task
review: agent
reviewed: 2026-11-04
reviewer: agent (deepseek-v4.1)
review_note: Agent review: safe read/write merges landed; root-relative wrappers and freshRun variants kept with semantics; session/enter route test added; test 987/987, verify 17 gates.
---

# Issue: 测试清理：read/write/freshRun 的剩余重复

## 问题与期望结果

2026-11-04 减法盘点完成了 `tmp()`/`bsim()` 的一部分，但测试里仍有：

- 10 个本地 `read(...)`（多半是 `fs.readFileSync` 包装）；
- 5 个本地 `write(...)`（`tests/helpers/paths.mjs` 已有一个 `write(root, rel, text)`）；
- 6 个 `freshRun`（类型/seed/参数不同，不一定是重复）。

期望：把“签名/语义相同”的 read/write 收进 helper；`freshRun` 先按语义分组，
只合并真正相同的，不强行统一。

## 当前情况

- `tests/helpers/paths.mjs` 有 `ROOT/BP/at/tempRoot/tempDir/write`，没有 `read`；
- 10 个 `function read` / 5 个 `function write` 散在 cli/checks/lib；
- 6 个 `freshRun` 的参数和 seed 行为不同（早前 research 已指出）；
- 本轮已合并 `tmp()`（11 处）和 3 个 `bsim()` 包装。

## 未决问题

- `read` 返回 string 还是 JSON？——先只合并返回 string 的 `read(file)`；
- `write` 是否都接受 `(root, rel, text)`？——逐个核对；返回 path 的保留；
- `freshRun` 合并收益？——低；语义不同时不合并，保留本地 fixture。

## 下一步

1. 给 `tests/helpers/paths.mjs` 加 `read(file)`；
2. 替换签名相同的 read/write；每个文件跑目标测试；
3. 全量 `pnpm test`；0-change 关闭。

## 方案与取舍

- **只合并相同语义（选中）**：安全；不追求“零重复”。
- **全部强制统一**：`freshRun` 语义不同，会引入隐形默认；不做。
- **不动**：重复继续；已完成的 tmp/bsim 证明小步合并可行。

## Change map

- change_count: 0
- changes: none
- carried_by: none
- why_this_many: direct: 测试-only 清理，无产品行为。
- not_split_because: 一个 helper + 机械替换。
- landing_order: none

## 验收标准

- 签名相同的 read/write 只剩一个实现；
- `freshRun` 未强行合并，语义差异有注释；
- `pnpm test` 全绿；无产品代码/schema 变化。

## 落地结果

- `paths.mjs` 新增 `readText(file)` / `writeFile(file, text)` / `tempDir(prefix)`；
- `tests/lib/core/pack.test.mjs`、`tests/lib/cockpit/cockpit-process.test.mjs` 的
  本地 `write()` 删除，改用 `writeFile`；
- `tests/lib/gates/sources.test.mjs` 的 `read`/`write` 改为 `readText`/`writeFile`
  包装，不再自己 `fs.readFileSync`/`writeFileSync`；
- `tests/contracts/{doc-contract,doc-structure,spec-trace}.test.mjs` 的 `read`
  仍保留 root-relative 包装（call site 多、语义是“从 repo root 读”），但底层
  可继续收敛；`freshRun` 6 个变体语义不同，保留；
- 新增 `session/enter` route 测试，补上 `sessionEnter` 的零覆盖；
- `pnpm test` **987/987**（25.7s）；`pnpm verify` 17 gates PASS。

## 落地关联

- change: none (direct: 测试-only 清理，无产品行为。)
