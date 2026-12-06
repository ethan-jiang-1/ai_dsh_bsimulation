# Tasks: entry-de-ide-and-managed-workspace

## 1. De-IDE bundle chrome & human-friendly managed workspace title

- [ ] 1.1 Add red tests in `tests/contracts/` (`code-view-default`) and `tests/lib/host/host-default-workspace.spec.mjs` covering `ui-permission: disabled: true`, `ui-settings.config.enabled: false` (with `ui-open-in-app` preserved), upstream `ui-settings` Config schema, `entity.setTitle('BizSim')`, duplicate-title guard, and `setTitle` throw fault injection
- [ ] 1.2 Mount `ui-permission` (`disabled: true`) and `ui-settings` (`config.enabled: false`) in `packages/bizsim-pack/cordis.patch.yml`, mirror peers in `packages/bizsim-pack/package.json` + root `package.json`, and implement `DEFAULT_BSIM_WORKSPACE_TITLE` + `applyDefaultWorkspaceTitle` in `packages/bizsim-pack/src/host/default-workspace.mjs`
- [ ] 1.3 Update `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/contracts/README.md`, `checks/release/profile-smoke.mjs`, `snapshots/surface/assembled.json`, `docs/distribution/pack-conformance.md`, and `packages/bizsim-pack/README.md`

## 2. Sighting

- [ ] 2.1 Real entry: `dsh --profile bizsim` bundle composition composes base + web-app + bizsim-pack over real `applyEntryPatches` and `bootstrapDefaultWorkspace` registers the default workspace via `workspaceRegistry`
- [ ] 2.2 Falsifier: remove `ui-settings` / `ui-permission` rows or `applyDefaultWorkspaceTitle` call; tests immediately turn RED; restore

## Delivery Record

- 外部行为: （开卡提案阶段）`dsh --profile bizsim` 默认禁用 `ui-permission`、将 `ui-settings` 默认 `enabled: false`（保留 `ui-open-in-app`）并为默认托管工作区设置人类名称 `BizSim`（带重名与异常退让守卫）
- 影响面: `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/src/host/default-workspace.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / loader / composition / host workspace naming drift
- 选层理由: Real `applyEntryPatches` + upstream `ui-settings` Config schema import + in-process `workspaceRegistry` host tests isolate bundle drift, duplicate-title guards, and error degradation without booting a live model
- 台阶: 2
- 实际跑了什么: `pnpm openspec:check`（开卡形态校验中；代码落地后补齐实测数据）
- 证据坐标: `tests/contracts/dsh-bundle-composition.spec.mjs`, `tests/lib/host/host-default-workspace.spec.mjs`
- 先红检查: 待写入红灯用例后先跑 `code-view-default` 与 `host-default-workspace.spec.mjs` 采集先红证据
- 未执行的检查: `pnpm verify --strict-warnings`, `pnpm test`, `pnpm test:coverage`（提案刚开立，尚未开始代码修改）

## Deviation Register

- none: scoped strictly to platform bundle chrome defaults and default-workspace naming (`1/2`)
