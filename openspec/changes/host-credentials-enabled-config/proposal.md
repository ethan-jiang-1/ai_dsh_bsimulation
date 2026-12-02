# Proposal: host-credentials-enabled-config

## Why

`openspec/specs/platform/host-boundary/spec.md` §The host entry satisfies Cordis Loader contract and config validation requires `credentials.enabled` to reach its runtime consumer under the real Cordis Loader, and `packages/bizsim-pack/src/index.js::Config` validates `credentials: { enabled: 'boolean', home: 'string' }` while rejecting unknown keys such as `inherit`. However, `packages/bizsim-pack/src/host/credentials.mjs::installCredentialInheritance` read only `config?.inherit` and ignored `config?.enabled`, so setting `credentials: { enabled: false }` in `cordis.patch.yml` still copied credentials from the source home into `$DSH_HOME/.credentials.yaml` (`BUG-398`).

## 可观察断言

- 入口: 真实 Cordis `Loader` 加载 `dsh-bizsim-pack` 且 `cordis.yml` 配置 `credentials: { enabled: false, home: <currentHome> }`
- 看到: 即使源 home 存在 `.credentials.yaml`，`credentials.enabled=false` 也不复制任何凭据且不写入目标 `.credentials.yaml`；而 `credentials.enabled=true` 正常继承 `DEEPSEEK_API_KEY`
- 反例: 恢复 `packages/bizsim-pack/src/host/credentials.mjs::installCredentialInheritance` 只读 `config?.inherit`，`tests/contracts/dsh-loader-composition.spec.mjs :: real Loader honors credentials.enabled=false and skips credential inheritance` 立即因 `enabled=false` 下仍继承密钥变红

## What Changes

- Read `config?.enabled` first (with `config?.inherit` fallback when `enabled` is not a boolean for existing direct callers) in `packages/bizsim-pack/src/host/credentials.mjs::installCredentialInheritance`.
- Add a real Cordis `Loader` + `@deepseek-ai/dsh-credentials-local` regression test in `tests/contracts/dsh-loader-composition.spec.mjs` verifying both `credentials.enabled=false` (no copy) and `credentials.enabled=true` (inherits key).
- Refresh `checks/test/suite-census.json`.
- 明确不做：不改 `index.js::Config` schema（已正确允许 `enabled` 拒绝 `inherit`）；不改 `vendor/dsh`；不改 `inheritCredentials` 内部继承边界。

## Capabilities

### New Capabilities

- none: conforms to existing `platform/host-boundary::The host entry satisfies Cordis Loader contract and config validation`

### Modified Capabilities

- none: contract-conforming bug fix (`x-conforms-to: platform/host-boundary::The host entry satisfies Cordis Loader contract and config validation`)

## Impact

- Owner files: `packages/bizsim-pack/src/host/credentials.mjs`, `tests/contracts/dsh-loader-composition.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: fixes broken `credentials.enabled: false` opt-out under real Cordis Loader while keeping legacy `{ inherit }` direct-call compatibility
- Acceptance: `tests/contracts/dsh-loader-composition.spec.mjs`, `tests/lib/host/host-credentials.spec.mjs`, `pnpm backlog:prove-red BUG-398-credentials-enabled-config-ignored-by-host-inheritance`, `pnpm verify:fast`

## Decomposition

- source_issue: `BUG-398-credentials-enabled-config-ignored-by-host-inheritance`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: single contract violation (`credentials.enabled` ignored by `installCredentialInheritance`).
- not_split_because: one 4-line config key lookup fix and one real-Loader regression test.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/host/credentials.mjs`
- seam: config
- bounded question: Does `credentials.enabled` validated by `index.js::Config` reach `inheritCredentials` under the real Cordis Loader?
- adjacent contracts: `platform/host-boundary::Fresh homes inherit model credentials within strict boundaries`
- evidence seam: `tests/contracts/dsh-loader-composition.spec.mjs` (real Cordis `Loader` + `LocalCredentialProvider`)
- not in scope: changing `Config` schema keys, `BSIM_INHERIT_CREDENTIALS` precedence, or `vendor/dsh`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/credentials.mjs::installCredentialInheritance`
- discovery entry: `tests/contracts/dsh-loader-composition.spec.mjs`
- earliest capture layer: `tests/contracts/` (real Cordis Loader spec lane)
