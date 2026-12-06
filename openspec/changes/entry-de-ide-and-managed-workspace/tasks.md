# Tasks: entry-de-ide-and-managed-workspace

## 1. De-IDE bundle chrome & human-friendly managed workspace title

- [x] 1.1 Add red tests in `tests/contracts/` (`code-view-default`) and `tests/lib/host/host-default-workspace.spec.mjs` covering `ui-permission: disabled: true`, `ui-settings.config.enabled: false` (with `ui-open-in-app` preserved), upstream `ui-settings` Config schema, `entity.setTitle('BizSim')`, duplicate-title guard, and `setTitle` throw fault injection
- [x] 1.2 Mount `ui-permission` (`disabled: true`) and `ui-settings` (`config.enabled: false`) in `packages/bizsim-pack/cordis.patch.yml`, mirror peers in `packages/bizsim-pack/package.json` + root `package.json`, and implement `DEFAULT_BSIM_WORKSPACE_TITLE` + `applyDefaultWorkspaceTitle` in `packages/bizsim-pack/src/host/default-workspace.mjs`
- [x] 1.3 Update `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/README.md`, `checks/release/profile-smoke.mjs`, `snapshots/surface/assembled.json`, `docs/distribution/pack-conformance.md`, and `packages/bizsim-pack/README.md`

## 2. Sighting

- [x] 2.1 Real entry: `dsh --profile bizsim` bundle composition composes base + web-app + bizsim-pack over real `applyEntryPatches` and `bootstrapDefaultWorkspace` registers the default workspace via `workspaceRegistry`
- [x] 2.2 Falsifier: remove `ui-settings` / `ui-permission` rows or `applyDefaultWorkspaceTitle` call; tests immediately turn RED; restore

## Delivery Record

- 外部行为: `dsh --profile bizsim` 默认禁用 `ui-permission`、将 `ui-settings` 默认 `config.enabled: false`（隐藏代码工作视图并保留 `ui-open-in-app` 与 `FINAL.md` 交付卡），并在创建/引导默认托管工作区 `default-bsim-workspace` 时通过 `entity.setTitle('BizSim')` 设置人类可读标题 `'BizSim'`（含重名检查与 `ctx.logger.warn` 故障退让）
- 影响面: `_backlog/issues/2026-12-06-entry-ux-and-zero-workspace-friction.md`, `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/package.json`, `package.json`, `pnpm-lock.yaml`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/README.md`, `docs/distribution/pack-conformance.md`, `checks/release/profile-smoke.mjs`, `checks/test/suite-census.json`, `tests/contracts/code-view-default.spec.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/README.md`, `tests/lib/host/host-default-workspace.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / loader / composition / host workspace naming drift
- 选层理由: Real `applyEntryPatches` + upstream `ui-settings` `Config` schema import + `profile-smoke` + `TestClient` whole-client mount + in-process `workspaceRegistry` tests isolate bundle drift, duplicate-title guards, and fault degradation without launching a live model
- 台阶: 2
- 实际跑了什么: `node checks/release/profile-smoke.mjs --record-surface` (PASS); `node --test tests/contracts/code-view-default.spec.mjs tests/contracts/dsh-bundle-composition.spec.mjs tests/lib/host/host-default-workspace.spec.mjs tests/contracts/doc-structure.spec.mjs` (30/30 PASS); `pnpm test:client:whole` (6/6 PASS); `pnpm openspec:check && pnpm verify:fast` (PASS)
- 证据坐标: `tests/contracts/code-view-default.spec.mjs`, `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/lib/host/host-default-workspace.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `tests/contracts/dsh-whole-client.vitest.ts`, `checks/release/profile-smoke.mjs`
- 先红检查: `node --test tests/contracts/code-view-default.spec.mjs tests/lib/host/host-default-workspace.spec.mjs` 改动前实测红灯（2 fail / 1 pass：`cordis.patch.yml` 缺 `ui-settings`、`default-workspace.mjs` 缺 `DEFAULT_BSIM_WORKSPACE_TITLE`），改动后 12/12 转绿
- 未执行的检查: none（归档与 settle 后补齐 `pnpm verify --strict-warnings`、`pnpm test:coverage`、`pnpm test:client:whole`）

## Deviation Register

- none: scoped strictly to platform bundle chrome defaults and default-workspace naming (`1/2`)
