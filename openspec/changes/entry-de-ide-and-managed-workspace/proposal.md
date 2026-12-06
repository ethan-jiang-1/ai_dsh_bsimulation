# Proposal: entry-de-ide-and-managed-workspace

## Why

面向没有「工作区 / 权限模式 / 代码工作视图」概念的普通商业用户，当前 BizSim 默认入口仍暴露三个工程化摩擦点：① 左下角挂载开发者权限预设弹窗 `@deepseek-ai/dsh-client-ui-permission-presets`（`ui-permission`）；② 开发者代码 Diff 与脚本 HTML 预览开关 `@deepseek-ai/dsh-client-ui-settings` 默认启用（`enabled: true`），容易让商业用户误入代码工作视图；③ 默认托管目录创建时未设置人类友好标题，导致首页芯片与侧栏直接显示技术路径叶名 `default-bsim-workspace`。

## 可观察断言

- 入口: 用户安装 `dsh-bizsim-pack` 并以 `dsh --profile bizsim` 初始化空白 home 打开首屏
- 看到: `ui-permission` 默认禁用（`disabled: true`），`ui-settings` 默认 `config.enabled: false`（隐藏代码工作视图同时保留 `ui-open-in-app` 与 `FINAL.md` 交付卡），且默认托管工作区通过公开 API `setTitle('BizSim')` 在界面显示为 `BizSim`（磁盘目录名 `default-bsim-workspace` 及自定义 `directoryName` 契约不变）
- 反例: 删除 `packages/bizsim-pack/cordis.patch.yml` 的 `ui-permission` / `ui-settings` 行或移除 `default-workspace.mjs` 的 `setTitle('BizSim')` 调用；对应契约与宿主单测立即红灯

## What Changes

- Disable `@deepseek-ai/dsh-client-ui-permission-presets` (`ui-permission: disabled: true`) in `packages/bizsim-pack/cordis.patch.yml` (user profile patches can re-enable).
- Configure `@deepseek-ai/dsh-client-ui-settings` (`ui-settings: config: { enabled: false }`) in `packages/bizsim-pack/cordis.patch.yml` while explicitly keeping `@deepseek-ai/dsh-client-ui-open-in-app` enabled and mirroring peer dependencies cleanly.
- Call `entity.setTitle('BizSim')` with duplicate-title guard when creating/bootstrapping the dedicated default BizSim workspace in `packages/bizsim-pack/src/host/default-workspace.mjs`, while preserving disk directory leaf `default-bsim-workspace` and `directoryName` config override.
- 明确不做：不修改 `vendor/dsh/`（守 `R-001`），不用 CSS / `MutationObserver` 强删 `WorkspaceChip`（守 `R-040`），不接管或篡改通用 `default-workspace`（守 `R-009`），也不在此变更改动前端首屏微卡或 `Cases` 空态（留给 `2/2` `entry-concierge-polish`）。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `platform/host-boundary`: add overridable bundle default `ui-settings.config.enabled: false` while retaining `ui-open-in-app`; set `BizSim` display title with duplicate-title guard on the default managed workspace while preserving the `default-bsim-workspace` disk leaf and config override contract.
- `platform/deployment`: extend host-only UI chrome suppression in `cordis.patch.yml` to disable `ui-permission` (`disabled: true`) by default while preserving user profile-patch re-enablement and keeping `ui-open-in-app` enabled.

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/` (`code-view-default`), `tests/lib/host/host-default-workspace.spec.mjs`, `checks/release/profile-smoke.mjs`, `docs/reference/spec-trace.md`, `docs/distribution/pack-conformance.md`, `packages/bizsim-pack/README.md`
- Compatibility: backward-compatible; user profile patches overriding `ui-permission` or `ui-settings` continue to win cleanly; disk paths (`default-bsim-workspace` / `config.defaultWorkspace.directoryName`) remain identical; `setTitle` failures degrade via `ctx.logger.warn` without failing workspace creation.
- Acceptance: `tests/contracts/` (`code-view-default`), `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/lib/host/host-default-workspace.spec.mjs`, `checks/release/profile-smoke.mjs`, `pnpm openspec:check`, `pnpm test`, `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-06-entry-ux-and-zero-workspace-friction`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: 平台组合与托管空间宿主行为（`platform/host-boundary` + `platform/deployment`）与首屏客户端体验打磨（`cockpit/ui`）分属独立能力域边界，拆分后遵守 `R-049`（每变更 <= 2 能力域）且可独立验证与回滚。
- not_split_because: `ui-permission` 禁用、`ui-settings.enabled: false` 组合声明与托管空间标题命名同属平台/宿主入场基线，原子落地后才能支撑下一变更的无工作区黑话引导。
- landing_order: 1. entry-de-ide-and-managed-workspace -> 2. entry-concierge-polish

## Change Focus

- primary owner: `packages/bizsim-pack/cordis.patch.yml`
- seam: config
- bounded question: How does `dsh-bizsim-pack` suppress developer permission/code-diff chrome and give the managed default workspace a human-friendly `BizSim` title without touching `vendor/dsh` or breaking disk path / override invariants?
- adjacent contracts: `platform/deployment` (host chrome suppression & pack peers), `cockpit/ui` (`2/2` `entry-concierge-polish` builds on clean workspace titles)
- evidence seam: real `applyEntryPatches` bundle composition + real `vendor/dsh/packages/client/ui-settings/lib/index.js` `Config` schema import + `default-workspace.mjs` host unit/fault tests
- not in scope: client slot UX v7 micro-cards, `SettingsEntry` hiding, headless locale sync, `Cases` empty-state rewrite (`2/2`)
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/cordis.patch.yml`
- discovery entry: `vendor/dsh/packages/client/ui-settings/src/index.ts`
- earliest capture layer: `tests/contracts/dsh-bundle-composition.spec.mjs` + `tests/lib/host/host-default-workspace.spec.mjs`
