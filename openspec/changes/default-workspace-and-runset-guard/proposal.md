# Proposal: default-workspace-and-runset-guard

## Why

On cold startup in an isolated `$DSH_HOME`, DSH's real default workspace is created at `<Documents>/deepseek-harness/default-workspace` (per `vendor/dsh/packages/api/workspace-controller/src/default-directory.ts`) and may also contain non-BizSim plugin state directories such as `.desk/state.json`. `isDshDefaultWorkspace` in `routes.mjs` only matched `<DSH_HOME>/workspaces/*`, and `qualifiesAsRunSet` in `workspace.mjs` misclassified any directory containing a hidden `.desk/state.json` subdirectory as a BizSim `run set`, causing `SettingsEntry` to display `设置 · 未读取` (`Settings · Unavailable`).

## 可观察断言

- 入口: 打开冷启动隔离 DSH Web GUI（停留在宿主默认工作区 `<Documents>/deepseek-harness/default-workspace` 且含 `.desk/state.json`），查看 Composer `SettingsEntry` 与右侧 `推演设置`。
- 看到: `SettingsEntry` 保持中性文案（不显示 `未读取`），`SettingsTab` 提示先选择项目目录而不是 `is a run set` 报错。
- 反例: 删去 `isDshDefaultWorkspace` 对 `deepseek-harness/default-workspace` 的匹配或 `qualifiesAsRunSet` 对点前缀隐藏目录的过滤，回归测试变红。

## What Changes

- Recognize `<Documents>/deepseek-harness/default-workspace` (in addition to `<DSH_HOME>/workspaces/...`) in `isDshDefaultWorkspace`.
- Ignore dot-prefixed hidden subdirectories (e.g. `.desk/state.json`) in `qualifiesAsRunSet`.
- 明确不做：不修改 `vendor/dsh`，不放宽对真实 BizSim `runs` 目录或损坏 `_run-settings.json`（HTTP 500）的保护。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: extend `DSH internal default workspace does not surface a run-settings read failure` to cover `<Documents>/deepseek-harness/default-workspace` and ignore hidden plugin state directories like `.desk/state.json` in `qualifiesAsRunSet`.

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`
- Compatibility: backward-compatible; existing `<DSH_HOME>/workspaces/` behavior and real `runs/<case>/state.json` detection remain unchanged.
- Acceptance: `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/cli/workspace-resolve.spec.mjs`, `pnpm backlog:prove-red BUG-293-real-default-workspace-still-errors-run-settings`

## Decomposition

- source_issue: `BUG-293-real-default-workspace-still-errors-run-settings`
- change_count: 1
- this_change: `default-workspace-and-runset-guard`
- carried_issues: none
- why_this_many: single cohesive backend contract (`routes.mjs` + `workspace.mjs`) for DSH default workspace classification
- not_split_because: both causes produce the exact same user-facing symptom on initial default workspace mount
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`
- seam: config
- bounded question: Does `GET /bizsim/run-settings` stay neutral on DSH's real `<Documents>/deepseek-harness/default-workspace` even when `.desk/state.json` exists?
- adjacent contracts: `assertWorkspace`, `resolveTarget`, `POST /bizsim/run-settings`
- evidence seam: `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/cli/workspace-resolve.spec.mjs`
- not in scope: modifying `vendor/dsh` or relaxing `POST /bizsim/run-settings` containment checks
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.mjs`
- discovery entry: Composer `SettingsEntry` / `GET /bizsim/run-settings`
- earliest capture layer: `tests/contracts/cockpit-settings-client.spec.mjs`
