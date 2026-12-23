---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round7-host-parsegap-and-isolation
---

# BUG-1064: resolveRunForSession and sessionDirectoryOf accept symlinked and cross-workspace workingDirectory

## 症状

Unlike `activeLeadCaseDirOf`, both `resolveRunForSession` and `sessionDirectoryOf` blindly trust any `isRunDir()` returned by `workingDirectory.get(session)`, leaking a foreign workspace case or symlinked run into headless HITL answering, runtime tool observer, `recordPresentEvent`, `retry-breaker`, and `fenceScopeOf.run`.

## 根因

`packages/bizsim-pack/src/host/workspace.ts` (`resolveRunForSession`, `sessionDirectoryOf`) omits both `lstatOrNull(resolved)?.isSymbolicLink()` and `runInsideWorkspace(resolved, header.cwd)`. Boundary: legitimate in-workspace non-symlink bindings stay allowed.

## 复现

Agent with `header.cwd = wsA`, `workingDirectory.get()` returning `wsB/runs/case-b` (or symlink `link-to-victim -> wsB/runs/case-b`):
- `activeLeadCaseDirOf(ctx, ag)` → `null` (refused)
- `resolveRunForSession(ag.session, { ctx, workingDirectory })` → `{ run: ".../wsB/runs/case-b", source: "binding" }`
- `sessionDirectoryOf(ctx, ag)` → `".../wsB/runs/case-b"` (and `".../link-to-victim"`)

## 本该红的检查

缺少跨 workspace 与软链 `workingDirectory.get()` 的 owner-pair 对拍测试（对比 `activeLeadCaseDirOf`）。

## 修复编组

- 编组: cluster
- 共同契约: Host `apply_patch` path extraction and fence scope resolution must match `vendor/dsh` `parsePatch` parsing and enforce cross-workspace/symlink containment uniformly.
- 同组: BUG-1062, BUG-1063, BUG-1064, BUG-1065

## 修好判据

- 永久回归: tests/lib/host/workspace-isolation.spec.ts（待修时落测） :: `rejects symlinked and cross-workspace workingDirectory bindings`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts` (`resolveRunForSession`, `sessionDirectoryOf`)
- 来源：Round 7 Hunter #1（RE-31 差分 & 隔离审计）。
