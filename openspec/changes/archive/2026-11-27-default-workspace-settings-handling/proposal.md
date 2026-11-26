# Proposal: default-workspace-settings-handling

## Why

- `BUG-285`: On fresh or isolated DSH boot, the default session workspace points to DSH's internal default workspace (`$DSH_HOME/workspaces/default`). The Composer `SettingsEntry` requests `GET /bizsim/run-settings?workspace=...`, which hits `assertWorkspace` (`workspace ... is inside the DSH home`) and answers `HTTP 400`. The client treats `400` as a read error and renders `设置 · 未读取` (`Settings · Unavailable`) on first boot even though no external project workspace is selected and no `_run-settings.json` read failed.

## 可观察断言

- 入口: 在隔离或全新 `$DSH_HOME` 启动 Web GUI，默认工作区为 `$DSH_HOME/workspaces/default` 时观察 Composer 左侧 `SettingsEntry` 与右侧 `SettingsTab`
- 看到: `GET /bizsim/run-settings?workspace=$DSH_HOME/workspaces/default` 返回 `200 { settings: null, code: 'dsh-default-workspace' }`（`POST` 仍 400 拒绝写入）；`SettingsEntry` 显示中性 `设置` / `Settings` 而非 `设置 · 未读取`；`SettingsTab` 提示先选择项目工作区
- 反例: 若去掉 `dsh-default-workspace` 分支，恢复对 `$DSH_HOME/workspaces/default` 返回 HTTP 400 并设置 `view.error`，`tests/contracts/cockpit-settings-client.spec.mjs :: default DSH internal workspace does not trigger unreadable run-settings error badge` 与 `tests/lib/cockpit/cockpit-cases.e2e.mjs` 立即变红

## What Changes

- Recognize `$DSH_HOME/workspaces/...` on `GET /bizsim/run-settings` (`packages/bizsim-pack/src/cockpit/routes.mjs`) as a read-only non-project internal workspace (`200 { settings: null, code: 'dsh-default-workspace' }`), while keeping `POST` and protected roots (`profiles/`, `sessions/`, `packRoot`, `runs/`) strictly rejected with `400`, and keeping corrupt `_run-settings.json` returning `500 settings-unreadable`.
- Record `unavailable` state (`'dsh-default-workspace'`) in `packages/bizsim-pack/src/client/settings.mjs` instead of `error`, so `SettingsEntry` renders the neutral base label (`设置` / `Settings`) with zero `POST` writes and `SettingsTab` renders the polite `settings.noWorkspace` prompt.
- 明确不做：不放宽 `assertWorkspace` 对 `$DSH_HOME` 的写保护，不在 `$DSH_HOME/workspaces/default` 内创建 `runs/_run-settings.json`，不修改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: `GET /bizsim/run-settings` and the client settings store handle DSH's internal default workspace without raising a read-error badge

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/client.js`
- Compatibility: External workspaces and corrupt `_run-settings.json` behavior are unchanged; `POST /bizsim/run-settings` on `$DSH_HOME` continues returning `400`.
- Acceptance: `tests/contracts/cockpit-settings-client.spec.mjs` + `tests/lib/cockpit/cockpit-cases.e2e.mjs`

## Decomposition

- source_issue: `BUG-285-default-workspace-run-settings-http-400`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract: DSH internal default workspace must be treated as an unconfigured workspace rather than an unreadable run-settings error.
- not_split_because: host GET classification and client `unavailable` state handling are one request/response contract.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`
- seam: ui
- bounded question: Does querying `/bizsim/run-settings` for `$DSH_HOME/workspaces/default` keep `SettingsEntry` free of the unreadable error badge while preserving `400` write protection and `500` corrupt-file errors?
- adjacent contracts: `cockpit` `Run settings persist as one workspace file`, `The composer settings entry names the current pace`, `deployment` DSH home confinement
- evidence seam: `tests/contracts/cockpit-settings-client.spec.mjs` + `tests/lib/cockpit/cockpit-cases.e2e.mjs`
- not in scope: DSH `defaultWorkspaceDirectory` (`Documents/deepseek-harness/default-workspace`), `bsim setup` workspace validation
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.mjs`
- discovery entry: `docs/spec-trace.md` (`cockpit`)
- earliest capture layer: `tests/contracts/cockpit-settings-client.spec.mjs`
