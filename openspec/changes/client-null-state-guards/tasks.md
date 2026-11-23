# Tasks

## 1. Regression test and fix

- [x] 1.1 Write failing regression `SettingsTab and ProcessTab render without throwing when settings or readiness is null` in `tests/lib/cockpit/reachability.spec.mjs` and observe RED
- [x] 1.2 Guard null `settings` in `SettingsTab` (`settings.mjs`) and null `p.readiness` in `ProcessTab` (`process.mjs`), then rebuild `packages/bizsim-pack/src/client/client.js` via `pnpm build:client`
- [x] 1.3 Update `checks/test/suite-census.json`, run `pnpm backlog:prove-red BUG-243-client-surfaces-crash-on-null-settings-or-readiness`, and re-cut `0.5.6`

## 2. Sighting

- [x] 2.1 Real entry: render `SettingsTab` with `settings: null` and `ProcessTab` with `readiness: null`
- [x] 2.2 Falsifier: reverse patch in `BUG-243` causes `tests/lib/cockpit/reachability.spec.mjs` regression to fail

## Delivery Record

- 外部行为: `SettingsTab` 遇 `settings: null` 且无 `error`/`loading` 时渲染不可用错误态，`ProcessTab` 遇 `p.readiness: null` 时安全渲染后续状态，均不再抛出 `TypeError`
- 影响面: `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/reachability.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client`, `node --test tests/lib/cockpit/*.spec.mjs tests/contracts/cockpit-client.spec.mjs`, `pnpm test:census`, `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red BUG-243-client-surfaces-crash-on-null-settings-or-readiness`
- 证据坐标: `tests/lib/cockpit/reachability.spec.mjs` :: `SettingsTab and ProcessTab render without throwing when settings or readiness is null`
- 先红检查: `node --test --test-name-pattern="SettingsTab and ProcessTab render without throwing when settings or readiness is null" tests/lib/cockpit/reachability.spec.mjs` -> FAIL (`TypeError: Cannot read properties of null (reading 'pace')`)
- 未执行的检查: none

## Deviation Register

- none: scoped to `BUG-243` in `settings.mjs`, `process.mjs`, and compiled `client.js`
