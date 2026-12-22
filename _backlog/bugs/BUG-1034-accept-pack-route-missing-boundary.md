---
status: 修就绪
opened: 2026-12-23
severity: P0
source: contract
fix: round6-cockpit-and-client-truth
family: round6-cockpit-route-boundary
---

# BUG-1034: `POST /bizsim/case/accept-pack` lacks workspace/protected-root boundary checks and leaks host paths

## 症状

`POST /bizsim/case/accept-pack` accepts an arbitrary absolute `run` path outside user project workspaces — including a run bundle inside `DSH_HOME` (`<DSH_HOME>/runs/case-in-home`) — and mutates `state.json`, appends `logs/checks.md`, and refreshes `bin/bsim*` with HTTP `200`. On a non-run directory it echoes the full host path (`{"error":"run /var/folders/.../plain-dir-secret is not a run bundle","code":"not-a-run"}`).

Contrasts with the boundary rules enforced by `POST /bizsim/cases/new`, `POST /bizsim/run-settings`, and `POST /bizsim/intake/import` (`assertWorkspace` / `assertWorkspaceBoundary`, refusing `DSH_HOME`, `packRoot`, `profiles`, `sessions`, and DSH-owned roots) and with portable coded error responses in `openspec/specs/cockpit/projection/spec.md`.

## 根因

`acceptPackRoute` in `packages/bizsim-pack/src/cockpit/routes.ts` validates only `path.isAbsolute`, NUL bytes, `symlinkedRunRefusal`, and `isRunDir` before delegating to `acceptPackForRun`. It never resolves the owning workspace or calls `assertWorkspaceBoundary`, so any run bundle residing inside `DSH_HOME` or other protected roots is mutated directly. On failure, `acceptPackRoute` interpolates `${target}` directly into the `not-a-run` response and forwards raw `errorMessageOf(error)` for `accept-pack-refused`.

Boundary: legitimate same-schema pack acceptance for a run bundle strictly inside a valid user project workspace's `runs/` directory must continue returning HTTP `200 { accepted: true, status }`; symlinked runs, non-run dirs, and unauthenticated callers must remain refused.

## 复现

动态复现脚本（`pnpm exec tsx` 调真实 `registerCockpitRoutes`，`admitConnection: () => ({ peer: { id: 'test-peer' } })`，隔离临时 `DSH_HOME`）：

1. 在 `<DSH_HOME>/runs/case-in-home` 用 `initRun` 创建合法 run 并写入不匹配的 `agent_pack`（`version: "0.0.1"`, 64×`0` digest）。
2. 发送 `POST /bizsim/case/accept-pack`，body：`{"run":"<DSH_HOME>/runs/case-in-home"}`。
3. 对非 run 目录 `<tmp>/plain-dir-secret` 发送 `POST /bizsim/case/accept-pack`，body：`{"run":"<tmp>/plain-dir-secret"}`。

**Observed**:
- Case 1 (inside `DSH_HOME`): HTTP `200` `{"accepted":true,"status":{"run_id":"case-in-home","phase":"intake","revision":1,"pack_accept":{"version":"0.7.3","schema":12,"previous_version":"0.0.1",...}}}`
- Case 2 (non-run): HTTP `400` `{"error":"run /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE-qoWt0f/plain-dir-secret is not a run bundle","code":"not-a-run"}`

**Expected**:
- Case 1: Refused with HTTP `400` and coded protected-root/workspace refusal without modifying `state.json`, `logs/checks.md`, or `bin/bsim*`.
- Case 2: HTTP `400` `{"error":"run bundle not found","code":"not-a-run"}` (no absolute host path echoed).

## 本该红的检查

**缺失检查面：空间/边界 + 断言**。现有 `accept-pack` 路由测试仅覆盖合法工作区 case、符号链接逃逸和未认证拒绝，未测试位于 `DSH_HOME`/`packRoot` 内的 run 目标，也未断言错误响应不包含宿主绝对路径。

## 修复编组

- 编组: cluster
- 共同契约: 所有 cockpit HTTP 路由必须执行完整工作区/受保护根目录边界与符号链接序检查，并对外部返回可移植、无宿主绝对路径与非 500 的编码拒绝。
- 同组: BUG-1034, BUG-1035, BUG-1036, BUG-1046, BUG-1047

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `POST /bizsim/case/accept-pack refuses runs inside DSH_HOME and omits host paths`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`acceptPackRoute`)
- `packages/bizsim-pack/src/lib/workspace.ts` (`assertWorkspaceBoundary`)
- `packages/bizsim-pack/src/lib/pack-accept.ts` (`acceptPackForRun`)
- `openspec/specs/cockpit/projection/spec.md`
