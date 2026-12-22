---
status: 调查中
opened: 2026-12-23
severity: P1
source: contract
fix: none
family: round6-cockpit-route-boundary
---

# BUG-1036: `POST /bizsim/run-settings` returns HTTP 500 + canonical absolute path on symlink and leaks path on missing workspace

## 症状

`POST /bizsim/run-settings` 在遇到符号链接 `_run-settings.json` 时返回 HTTP `500` 并泄露解析后的宿主绝对路径；在遇到不存在的 `workspace` 时返回 HTTP `400` 无 `code` 且泄露原始宿主绝对路径。同路由的 `GET` 分支在 Round 4 `BUG-942` 修复后已返回可移植 `400` + `code: 'invalid-workspace'`，但 `POST` 分支仍未收口。

（注：同类 `errorMessageOf(error)` 泄露也存在于 `POST /bizsim/intake/import` 和 `POST /bizsim/cases/new` 的无效 workspace / 已存在 slug 响应中，已一并复现。）

## 根因

`runSettingsRoute`（`packages/bizsim-pack/src/cockpit/routes.ts`）的 `POST` catch 直接发送 `errorMessageOf(error)`，并硬编码 `code === 'settings-unreadable' ? 500 : 400`。`writeRunSettings` 对 symlink/非普通文件抛出的 `RunSettingsError` 文案携带 `${file}` 绝对路径，`assertWorkspace` 抛出的错误携带 `${workspace}` 绝对路径。

Boundary: 合法工作区设置写入与未知枚举/空 custom 的 `400` + `code` + `field` 校验语义必须保持不变；损坏/symlinked `_run-settings.json` 仍不得被覆盖写入。

## 复现

动态复现脚本（`pnpm exec tsx` 调真实 `registerCockpitRoutes`，已认证 caller）：

1. 在 `<ws>/runs/_run-settings.json` 创建指向外部文件的符号链接，发送 `POST /bizsim/run-settings`，body：`{"workspace":"<ws>","settings":{"pace":"fast"}}`。
2. 对不存在的 `<tmp>/does-not-exist-ws` 发送 `POST /bizsim/run-settings`，body：`{"workspace":"<tmp>/does-not-exist-ws","settings":{"pace":"fast"}}`。
3. 对照：`GET /bizsim/run-settings?workspace=<tmp>/does-not-exist-ws`。
4. 同类复现：`POST /bizsim/intake/import`（缺失 workspace）与 `POST /bizsim/cases/new`（已存在 slug）。

**Observed**:
- (1) HTTP `500` `{"error":"settings file /private/var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE-qoWt0f/ws-sym-settings/runs/_run-settings.json is a symlink","code":"settings-unreadable"}`
- (2) HTTP `400` `{"error":"workspace /var/folders/0_/42sp51652_79fdjkf6s2xj3w0000gp/T/laneE-qoWt0f/does-not-exist-ws does not exist; create it first or pass an existing directory"}`
- (3) 对照 GET：HTTP `400` `{"error":"workspace is unavailable; create it first or pass an existing directory","code":"invalid-workspace"}`
- (4) `intake/import`: HTTP `400` `{"error":"workspace /var/folders/.../does-not-exist-ws does not exist; create it first or pass an existing directory","code":"invalid-workspace"}`; `cases/new`: HTTP `400` `{"error":"case already exists: /private/var/folders/.../ws-dup-case/runs/case-dup-case"}`

**Expected**:
- (1) HTTP `400` `code: 'settings-unreadable'`，可移植 artifact 文案且无宿主绝对路径。
- (2) HTTP `400` `code: 'invalid-workspace'`，可移植文案且无宿主绝对路径（与 GET 对齐）。
- (4) `intake/import` 与 `cases/new` 同样返回可移植 `code` + 无宿主绝对路径的错误文案。

## 本该红的检查

**缺失检查面：断言**。Round 4 `BUG-942` 回归仅覆盖 `GET /bizsim/run-settings`，未对 `POST /bizsim/run-settings`（及 `intake/import`、`cases/new`）断言可移植无路径与非 `500` 状态码。

## 修复编组

- 编组: cluster
- 同组: BUG-1034
- 不并组: BUG-942（仅覆盖 GET 分支，已归档）

## 修好判据

- 永久回归: `tests/lib/cockpit/routes-adversarial.spec.ts` :: `POST /bizsim/run-settings returns portable 400 on symlinked settings and missing workspace`

## 红绿证据

- 待修（当前状态 `调查中`）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/routes.ts` (`runSettingsRoute`, `intakeImportRoute`, `newCaseRoute`)
- `packages/bizsim-pack/src/lib/run-settings.ts` (`writeRunSettings`)
- `openspec/specs/cockpit/projection/spec.md`
