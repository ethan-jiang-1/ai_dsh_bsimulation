---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: case-move-atomicity
---

# BUG-131: archive moves the case before the audit append and leaves it moved on failure

## 症状

`bsim archive --yes` 先 `renameSync(source, target)`，再
`appendCheckLog(target, 'archive', ...)`。如果归档后的 `logs/checks.md` 不可写
（例如它是目录，EISDIR），命令报 `G19: append failed`，但 case **已经在
`.archive/` 里**，sidecar 也在。用户看到失败，实际 case 已被移走；重试会
“case not found”，状态与命令结果相反。

## 根因

[case-archive.mjs](../../packages/bizsim-pack/src/lib/case-archive.mjs) 的
`archiveCase` 在 move 之后写 audit log，且 append 失败时没有回滚 move/sidecar。
owner：`packages/bizsim-pack/src/lib/case-archive.mjs`。boundary：成功路径的
target/sidecar/audit 不变；失败必须让 source 留在原位或明确报告“已移动”。
证伪：append 失败后 source 仍在，或命令返回成功并说明已归档，这个观察就不成立。

## 复现

`node runtime/tmp/explore/low-confidence-2/probe-case-lifecycle.mjs` 的
`archive-append-failure-after-move`：error `G19 ... EISDIR`，
`sourceExists:false`，`archived:[case-run__...]`，sidecar 也在。

## 本该红的检查

`archiveCase` 的事务性：move + sidecar + audit 是一个动作；失败要回滚或至少
不把“已移动”报告成“archive failed”。

## 修复编组

- 编组: cluster
- 共同契约: a case move and its audit row are one action: if the append fails, the move is rolled back (and a rollback failure names the moved path), so the command's result matches the tree.
- 同组: BUG-139-restore-append-failure-after-move
- 不并组: BUG-136 是 surface gate 的 redirect 目标（checks 层），owner 不同。

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `archive rolls back the move when the audit append fails`
  同时保持成功路径的 `.archive/<base>__<stamp>`、sidecar、audit 行。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/case-archive.mjs`。同类位置：
[BUG-139](BUG-139-restore-append-failure-after-move.md) 的 restore 是同一
move-then-append 顺序。
