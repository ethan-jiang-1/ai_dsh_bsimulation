---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-route-boundary
---

# BUG-1047: `projection`/`final` check `isRunDir` before `symlinkedRunRefusal` (symlink-target oracle) and `validateEnterTarget` allows same-`runs/` symlinks

## 症状

1. 在 `GET /bizsim/projection` 和 `GET /bizsim/final` 上，若传入的 `run` 是一个符号链接：当它指向合法 run 目录时返回 `400 { code: 'symlink-run' }`，当它指向普通非 run 目录时返回 `404 { code: 'not-a-run' }`——构成可探测宿主符号链接目标是否为 run bundle 的 oracle（而 `acceptPackRoute` 已正确先查 `symlinkedRunRefusal`）。
2. 在 `POST /bizsim/session/enter`（`mode: 'bind'`）上，若 `run` 是 `<ws>/runs/` 内指向**同一工作区**另一合法 case 的符号链接（`<ws>/runs/case-symlink -> <ws>/runs/case-enter-real`），路由返回 HTTP `200` 并直接把会话工作目录绑定到该符号链接路径。

违反 `openspec/specs/cockpit/projection/spec.md` 中符号链接拒绝一致性要求。

## 根因

1. `projectionRoute` 与 `finalRoute`（`packages/bizsim-pack/src/cockpit/routes.ts`）先调用会跟随符号链接的 `isRunDir(run)`，再调用 `symlinkedRunRefusal(run)`。
2. `validateEnterTarget`（`packages/bizsim-pack/src/host/workspace.ts`）只校验 `runInsideWorkspace(run, workspace)`（比较 `canonicalPath`），未检查 `lstatOrNull(run)?.isSymbolicLink()`（而同文件的 `rehydrateLegacySessionDirectory` 和 `resolveCaseEntryRun` 均有此检查）。

Boundary: 正常非符号链接 run 目录及合法 macOS `/var -> /private/var` 父路径解析不受影响；符号链接本身及其指向目标的探测必须统一拒绝。

## 复现

动态复现脚本（`pnpm exec tsx` 调真实 `registerCockpitRoutes`）：

1. 创建 `symToRun -> <validRun>` 与 `symToNonRun -> <plainDir>`，分别请求 `GET /bizsim/projection?run=<sym>` 与 `GET /bizsim/final?run=<sym>`。
2. 在 `<ws>/runs/` 下创建 `case-symlink -> <ws>/runs/case-enter-real`，发送 `POST /bizsim/session/enter`，body：`{"sessionId":"session-enter-1","run":"<ws>/runs/case-symlink","mode":"bind"}`。

**Observed**:
- (1) `projection` 与 `final` 均为：`symToRun` → `400 {"error":"symlinked run directory is refused","code":"symlink-run"}`；`symToNonRun` → `404 {"error":"run bundle not found","code":"not-a-run"}`
- (2) `POST /bizsim/session/enter` → HTTP `200` `{"run":".../ws-enter-real/runs/case-symlink","retired":[]}`

**Expected**:
- (1) 无论目标是否为 run 目录，符号链接均先返回 `400 { code: 'symlink-run' }`（与 `acceptPackRoute` 一致）。
- (2) `validateEnterTarget` 拒绝符号链接 `run` 目录。

## 本该红的检查

**缺失检查面：负控变体**。读路由符号链接测试仅用指向合法 run 的链接；`session/enter` 符号链接测试仅用逃逸到工作区外的链接，未覆盖同工作区内的符号链接别名。

## 修复编组

- 编组: cluster
- 同组: BUG-1034

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `read routes reject symlink runs before isRunDir and session enter rejects same-workspace symlink runs`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`projectionRoute`, `finalRoute`, `symlinkedRunRefusal`)
- `packages/bizsim-pack/src/host/workspace.ts` (`validateEnterTarget`)
- `openspec/specs/cockpit/projection/spec.md`
