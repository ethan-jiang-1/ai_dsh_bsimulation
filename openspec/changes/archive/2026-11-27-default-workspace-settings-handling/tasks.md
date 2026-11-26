# Tasks

## 1. DSH internal default workspace run-settings handling

- [x] 1.1 Write red test `default DSH internal workspace does not trigger unreadable run-settings error badge` in `tests/contracts/cockpit-settings-client.spec.mjs` and route test in `tests/lib/cockpit/cockpit-cases.e2e.mjs`
- [x] 1.2 Handle `$DSH_HOME/workspaces/...` cleanly in `runSettingsRoute` (`packages/bizsim-pack/src/cockpit/routes.mjs`), `settings.mjs`, `surfaces/settings.mjs`, and rebuild `client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`); add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: `GET /bizsim/run-settings?workspace=$DSH_HOME/workspaces/default` returns `200 { settings: null, code: 'dsh-default-workspace' }`, `POST` still returns `400`, and `SettingsEntry` renders `设置` / `Settings` without `未读取`
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-285-default-workspace-run-settings-http-400` and verify RED then GREEN

## Delivery Record

- 外部行为: `$DSH_HOME/workspaces/...` 上 `GET /bizsim/run-settings` 返回 `200 { settings: null, code: 'dsh-default-workspace' }`，`POST` 仍 400 拒绝；Composer 入口渲染中性基础文案、`SettingsTab` 提示先选择项目工作区，不再报错“未读取”。
- 影响面: `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/lib/cockpit/cockpit-cases.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-settings-client.spec.mjs tests/lib/cockpit/cockpit-cases.e2e.mjs tests/lib/cockpit/reachability.spec.mjs tests/contracts/client-modules.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-settings-client.spec.mjs` (`default DSH internal workspace does not trigger unreadable run-settings error badge`), `tests/lib/cockpit/cockpit-cases.e2e.mjs` (`the settings route treats DSH internal default workspace as unconfigured on GET while refusing POST`)
- 先红检查: RED observed pre-fix (`Settings · Unavailable` & `400` in both tests); re-verified via `pnpm backlog:prove-red BUG-285-default-workspace-run-settings-http-400`
- 未执行的检查: none (standalone L0 route/client scope; end-to-end live GUI verified separately after full batch)

## Deviation Register

- none: handled at the GET route + client settings store boundary while keeping `assertWorkspace` write confinement intact.
