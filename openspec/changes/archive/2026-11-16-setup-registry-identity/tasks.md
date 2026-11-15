# Tasks

## 1. Registry identity

- [x] 1.1 Red: `tests/cli/env.spec.mjs` :: `a setup registry keeps a record for a prototype-key profile name`
- [x] 1.2 Build the schema-2 profile map on `Object.create(null)` in `readSetupRegistry` and `writeSetup`
- [x] 1.3 Remove a prototype-key record by own key in `removeSetup`

## 2. Doctor

- [x] 2.1 Red: `tests/cli/setup.e2e.mjs` :: `doctor fails an empty setup registry instead of passing`
- [x] 2.2 Fail `setup-record` when the registry file exists with zero profiles

## 3. Sighting

- [x] 3.1 Real entry: run `bsim setup --profile __proto__` and `bsim doctor` against a fake profile; record the registry and doctor line
- [x] 3.2 Falsifier: restore the plain-object assignment and the truthiness-only doctor check; both named tests must go red; restore the fix

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red BUG-076-setup-proto-profile-loses-record`; record RED/GREEN
- [x] 4.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim setup` keeps a `__proto__` profile record as an own registry key; doctor reads it and fails an existing schema-2 registry with zero profiles.
- 影响面: `packages/bizsim-pack/src/lib/setup-record.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `tests/cli/env.spec.mjs`, `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two red tests, then the same tests green; the new CLI e2e case re-ran red under the reverse patch and green after restore; `pnpm test:spec` (66 files), `pnpm test:checks` (53 files), `pnpm test:e2e` (48 files); `pnpm backlog:prove-red BUG-076-setup-proto-profile-loses-record` (RED then GREEN); `pnpm openspec:check`; `pnpm verify:fast` (18 gates, pack-artifact/pack-install skipped).
- 证据坐标: `tests/cli/env.spec.mjs` :: `a setup registry keeps a record for a prototype-key profile name`; `tests/cli/setup.e2e.mjs` :: `setup records a prototype-key profile and doctor reads it`; `tests/cli/setup.e2e.mjs` :: `doctor fails an empty setup registry instead of passing`; prove-red output.
- 先红检查: before the fix the registry roundtrip failed with `__proto__ is not an own key in the written registry`; the empty-registry doctor case failed with `0 !== 1` while doctor printed `doctor: PASS`; the CLI e2e case failed under the reverse patch with `the setup record was not written as an own key`.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
