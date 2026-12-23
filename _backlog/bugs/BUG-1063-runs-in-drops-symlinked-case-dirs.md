---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round7-host-parsegap-and-isolation
---

# BUG-1063: runsIn() silently drops symlinked case directories and fails open across fences

## 症状

A symlinked case directory (`<ws>/runs/case-link -> /victim-ws/runs/case-secret` with `sensitivity: "restricted"`) disappears from both `scope.cases` and `scope.unreadable`, disabling shell egress, web egress, and HITL write fences for that case.

## 根因

`packages/bizsim-pack/src/host/workspace.ts` (`runsIn`) calls `readdirSync(runsRoot, { withFileTypes: true })` and filters with `entry.isDirectory()`. For a symlink to a directory, `Dirent.isDirectory()` is `false` (`isSymbolicLink()` is `true`), so it is omitted from both `cases` and `damaged`. Boundary: non-symlink files and dot/`_*` entries under `runs/` stay ignored.

## 复现

Link `<ws>/runs/case-link -> <victim-ws>/runs/case-secret` (`sensitivity: "restricted"`):
- `fenceScopeOf(ctx, agent)` → `{ run: null, workspace: ".../ws", cases: [], unreadable: false }`
- `shellEgressDecision(scope, "bash", { command: "echo hi" }, { cwd: ws })` → `null`
- `webEgressDecision(scope, "web_fetch", { url: "https://example.com" })` → `null`
- `answersWriteDecision(scope, "write", { file_path: ".../ws/runs/case-link/human/ANSWERS.json" }, { cwd: ws })` → `null`

## 本该红的检查

围栏作用域测试未注入指向 restricted case 的软链目录 `runs/case-link`，未能验证 `unreadable: true` fail-closed。

## 修复编组

- 编组: cluster
- 共同契约: Host `apply_patch` path extraction and fence scope resolution must match `vendor/dsh` `parsePatch` parsing and enforce cross-workspace/symlink containment uniformly.
- 同组: BUG-1062, BUG-1063, BUG-1064, BUG-1065

## 修好判据

- 永久回归: tests/hitl/egress-fence.spec.ts（待修时落测） :: `fails closed when runs/ contains a symlinked case directory`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/host/workspace.ts` (`runsIn`)
- 来源：Round 7 Hunter #1（RE-31 `RES-REM` / 软链围栏审计）。
