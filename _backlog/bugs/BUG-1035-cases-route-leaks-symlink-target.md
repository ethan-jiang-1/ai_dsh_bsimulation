---
status: 调查中
opened: 2026-12-23
severity: P0
source: contract
fix: none
family: round6-cockpit-route-boundary
---

# BUG-1035: Anonymous `POST /bizsim/cases` leaks resolved host symlink target paths

## 症状

无认证读路由 `POST /bizsim/cases`（`auth: 'anonymous'`）在遇到 `runs` 为符号链接的工作区时，把工作区绝对路径以及**符号链接解析后的宿主真实目标路径**一并原样返回给调用方。

违反 `openspec/specs/cockpit/projection/spec.md` 中 "Read-route failures are coded, portable refusals"（读路由失败不得泄露宿主绝对路径）。

## 根因

`casesRoute`（`packages/bizsim-pack/src/cockpit/routes.ts`）捕获 `readCases` 抛出的 `symlink-runs` / `runs-not-directory` 拒绝后，直接把 `errorMessageOf(error)` 放进 HTTP `400` JSON 响应体；而底层 `runSetDir`（`packages/bizsim-pack/src/lib/workspace.ts`）构造的错误文案包含 `workspace ${dir} has a symlinked runs directory (${runs} -> ${canonical})`，导致匿名调用方可探测任意宿主符号链接目标。

Boundary: 符号链接或非目录 `runs` 仍须以 HTTP `400` 与 `code: 'symlink-runs'` / `'runs-not-directory'` 拒绝；普通可读工作区和不可读 `runs`（`EACCES`/`EPERM`/`EIO` 降级为行级 `runs directory is unreadable`）保持不变。

## 复现

动态复现脚本（`pnpm exec tsx` 调真实 `registerCockpitRoutes`）：

1. 创建 `<tmp>/ws-sym-runs`，令 `<tmp>/ws-sym-runs/runs` 为指向 `<tmp>/ws-bind-empty/runs` 的符号链接。
2. 无认证发送 `POST /bizsim/cases`，body：`{"paths":["<tmp>/ws-sym-runs"]}`。

**Observed**:
- HTTP `400`
- `{"error":"workspace /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE-qoWt0f/ws-sym-runs has a symlinked runs directory (/var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE-qoWt0f/ws-sym-runs/runs -> /private/var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE-qoWt0f/ws-bind-empty/runs); move the real run set into the workspace and pass the project directory","code":"symlink-runs"}`

**Expected**:
- HTTP `400` `{"error":"symlinked runs directory is refused","code":"symlink-runs"}`（不包含任何宿主路径或符号链接目标路径；诊断细节仅写入 host log）。

## 本该红的检查

**缺失检查面：断言**。现有 `cases` 路由符号链接测试只检查状态码 `400` 与 `code: 'symlink-runs'`，未断言响应正文不含工作区路径和解析后的 symlink target。

## 修复编组

- 编组: cluster
- 同组: BUG-1034
- 不并组: BUG-942（仅覆盖 `GET /bizsim/run-settings` 缺失 workspace 路径泄露，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `POST /bizsim/cases refuses symlinked runs without leaking host or target paths`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`casesRoute`)
- `packages/bizsim-pack/src/cockpit/cases.ts` (`readWorkspace`, `readCases`)
- `packages/bizsim-pack/src/lib/workspace.ts` (`runSetDir`)
- `openspec/specs/cockpit/projection/spec.md`
