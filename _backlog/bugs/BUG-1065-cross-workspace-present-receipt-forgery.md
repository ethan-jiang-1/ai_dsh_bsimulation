---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round7-host-parsegap-and-isolation
---

# BUG-1065: recordPresentEvent stamps logs/present.jsonl into foreign-workspace cases

## 症状

Any session (including a read-only viewer or foreign-workspace session) emitting `deliverables/presented` with an absolute path inside another workspace case writes a present receipt into that foreign case `logs/present.jsonl`.

## 根因

`packages/bizsim-pack/src/host/receipts.ts` (`resolvePresentedCaseTarget`, `recordPresentEvent`) calls `findCaseRootForFile(rawPath)` for absolute paths without checking `runInsideWorkspace(caseDir, session.header.cwd)`, `isHostViewSession`, or `origin !== "subagent"`. Boundary: bound writable Lead sessions presenting files inside their own workspace continue stamping receipts.

## 复现

Session on `ws` emits `deliverables/presented` with `files: [{ path: ".../ws2/runs/case-b/deliverables/FINAL.md" }]`:
- `recordPresentEvent(...)` returns `[".../ws2/runs/case-b/logs/present.jsonl"]` and writes the receipt in `ws2`.

## 本该红的检查

`host-receipt.spec.ts` 未覆盖跨 workspace 绝对路径、只读 view session 与 subagent 触发 `deliverables/presented` 的隔离用例。

## 修复编组

- 编组: cluster
- 共同契约: Host `apply_patch` path extraction and fence scope resolution must match `vendor/dsh` `parsePatch` parsing and enforce cross-workspace/symlink containment uniformly.
- 同组: BUG-1062, BUG-1063, BUG-1064, BUG-1065

## 修好判据

- 永久回归: `tests/lib/host/host-receipt.spec.ts` :: `ignores deliverables/presented outside session workspace or from view/subagent sessions`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/receipts.ts` (`resolvePresentedCaseTarget`, `recordPresentEvent`)
- 来源：Round 7 Hunter #1（RE-31 `ToFu` 语义越界写副作用审计）。
