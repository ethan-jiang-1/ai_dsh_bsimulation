# Proposal: fix-host-config-and-credential-home

## Why

The host `Config` schema in `packages/bizsim-pack/src/index.js` rejected `credentials.inherit` / `credentials.sourceHome` (BUG-478) and mis-typed `defaultWorkspace.env` as `'string'` instead of a plain object (`Record<string, string>`) (BUG-503), while `inheritCredentials` in `packages/bizsim-pack/src/host/credentials.mjs` bypassed `BSIM_HOME` and tilde (`~`) home resolution already implemented in `resolveHostHomeAndProfile` / `expandHome` (BUG-489).

## 可观察断言

- 入口: `packages/bizsim-pack/src/index.js` (`Config['~standard'].validate`) 与 `packages/bizsim-pack/src/host/credentials.mjs` (`inheritCredentials`)
- 看到: `Config` 接受 `{ credentials: { enabled, inherit, home, sourceHome }, defaultWorkspace: { env: { ... } } }` 并拒绝 `defaultWorkspace.env` 的非对象值；`inheritCredentials` 与 `resolveHostHomeAndProfile` 一致解析 `BSIM_HOME`、`options.sourceHome`/`BSIM_CREDENTIALS_HOME` 与 `~` 路径。
- 反例: 若在 `Config['~standard'].validate` 移除 `credentials.inherit`/`sourceHome`、`object` 检查，或在 `inheritCredentials` 移除 `resolveHostHomeAndProfile`/`expandHome`，`tests/contracts/host-exports.spec.mjs` 与 `tests/lib/host/host-credentials.spec.mjs` 立即转红。

## What Changes

- Accept `credentials.inherit` (boolean), `credentials.sourceHome` (string), and plain-object `defaultWorkspace.env` in `Config['~standard'].validate` (`packages/bizsim-pack/src/index.js`).
- Parameterize `expandHome(value, homedir)` (`setup-record.mjs`) and reuse `resolveHostHomeAndProfile` + `expandHome` inside `inheritCredentials` (`credentials.mjs`) and `resolveHostHomeAndProfile` (`default-workspace.mjs`) so `BSIM_HOME` and `~` resolve consistently without duplicating home resolution logic.
- 明确不做：不改变 credentials 拷贝内容字段或 `.credentials.yaml` 写入格式；不修改 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none: existing capability `platform/host-boundary` owns host config validation and credential/home resolution.

### Modified Capabilities

- none: skip-specs bug-fix hardening existing `platform/host-boundary` contract without changing main spec structure.

## Impact

- Owner files: `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/credentials.mjs`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/lib/setup-record.mjs`
- Compatibility: backward-compatible for valid configs; previously-invalid `defaultWorkspace.env: "<string>"` now produces a structured Standard Schema issue instead of silently passing.
- Acceptance: `tests/contracts/host-exports.spec.mjs`, `tests/lib/host/host-credentials.spec.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `pnpm verify:fast`, and `pnpm backlog:prove-red` for BUG-478, BUG-503, BUG-489.

## Decomposition

- source_issue: `BUG-478-host-config-rejects-credentials-inherit-and-sourcehome`
- change_count: 1
- this_change: fix-host-config-and-credential-home
- carried_issues: `BUG-503-host-config-default-workspace-env-typed-string-instead-of-object`, `BUG-489-credentials-inherit-ignores-bsim-home-and-tilde`
- why_this_many: All three bugs share the `platform/host-boundary` config & home-resolution contract across `src/index.js` + `src/host/credentials.mjs`.
- not_split_because: Fixing `Config` credential options without fixing `inheritCredentials` home/tilde resolution leaves the same config fields inconsistent at runtime.
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/credentials.mjs`
- seam: config
- bounded question: Does host `Config` validation accept all documented `credentials` / `defaultWorkspace` shapes and does `inheritCredentials` resolve `BSIM_HOME` / `~` identically to `resolveHostHomeAndProfile`?
- adjacent contracts: `resolveHostHomeAndProfile` (`src/host/default-workspace.mjs`), `expandHome` (`src/lib/setup-record.mjs`)
- evidence seam: in-process Standard Schema validation + host composition unit tests (`tests/contracts/host-exports.spec.mjs`, `tests/lib/host/host-credentials.spec.mjs`)
- not in scope: credential file syntax parsing, `vendor/dsh/` plugin installer
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/platform/host-boundary/spec.md`
- discovery entry: `packages/bizsim-pack/src/index.js` (`Config`) and `packages/bizsim-pack/src/host/credentials.mjs` (`inheritCredentials`)
- earliest capture layer: `tests/contracts/host-exports.spec.mjs` & `tests/lib/host/host-credentials.spec.mjs`
