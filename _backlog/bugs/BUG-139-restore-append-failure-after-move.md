---
status: 修就绪
opened: 2026-11-18
severity: P2
fix: case-move-atomicity
---

# BUG-139: restore moves the case before the audit append and leaves it restored on failure

## 症状

`restoreCase` 先 `renameSync(source, target)`，再
`appendCheckLog(target, 'restore', ...)`。如果 restored case 的
`logs/checks.md` 不可写（例如它是目录，EISDIR），命令报
`G19: append failed`，但 case 已经在 `runs/<name>` 里，sidecar 也还在
`.archive/`。用户看到失败，实际 restore 已经完成；再次 restore 会
“archived case not found”。

## 根因

[case-archive.mjs](../../packages/bizsim-pack/src/lib/case-archive.mjs) 的
`restoreCase` 在 move 之后写 audit log，没有 catch/rollback；sidecar 只在
append 成功后删除。owner：`packages/bizsim-pack/src/lib/case-archive.mjs`。
boundary：成功路径的 `runs/<leaf>`、sidecar 删除、audit 行不变；失败要回滚或
明确报告“已恢复”。证伪：append 失败后 source 仍在或 target 不在，这个观察就
不成立。

## 复现

`node runtime/tmp/explore/low-confidence-2/probe-round38c.mjs` 的
`restore-append-failure-after-move`：error `G19 ... EISDIR`，
`sourceExists:false`，`targetExists:true`，`sidecarExists:true`。

## 本该红的检查

`restoreCase` 的事务性。move + audit + sidecar 删除是一个动作；失败要回滚或
不改调用者看到的“失败”语义。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-131（move + audit append is one action）
- 同组: BUG-131-archive-append-failure-after-move（primary）

## 修好判据

- 永久回归: `tests/lib/case/case-archive.spec.mjs` :: `restore rolls back the move when the audit append fails`
  同时保持成功路径的 target/sidecar/audit 行为。

## 红绿证据

- 先红: 待修复后补
- 后绿: 待修复后补
- 变异: 待修复后补

## 修复关联

待修复；owner `packages/bizsim-pack/src/lib/case-archive.mjs`。同类位置：
[BUG-131](BUG-131-archive-append-failure-after-move.md) 的 archive 是同一
move-then-append 顺序；修复者应把 audit append 放在 move 前，或统一成
“moved, audit pending”的可恢复状态。
