# Tasks

## 1. Registry identity

- [ ] 1.1 Red: `tests/cli/env.spec.mjs` :: `a setup registry keeps a record for a prototype-key profile name`
- [ ] 1.2 Build the schema-2 profile map on `Object.create(null)` in `readSetupRegistry` and `writeSetup`
- [ ] 1.3 Remove a prototype-key record by own key in `removeSetup`

## 2. Doctor

- [ ] 2.1 Red: `tests/cli/setup.e2e.mjs` :: `doctor fails an empty setup registry instead of passing`
- [ ] 2.2 Fail `setup-record` when the registry file exists with zero profiles

## 3. Sighting

- [ ] 3.1 Real entry: run `bsim setup --profile __proto__` and `bsim doctor` against a fake profile; record the registry and doctor line
- [ ] 3.2 Falsifier: restore the plain-object assignment and the truthiness-only doctor check; both named tests must go red; restore the fix

## 4. Landing

- [ ] 4.1 `pnpm backlog:prove-red BUG-076-setup-proto-profile-loses-record`; record RED/GREEN
- [ ] 4.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim setup` keeps a `__proto__` profile record and doctor fails an empty registry (implementation pending).
- 影响面: `packages/bizsim-pack/src/lib/setup-record.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `tests/cli/env.spec.mjs`, `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: not yet run: the red tests and landing suite are pending in tasks 1.1, 2.1, 4.2.
- 证据坐标: `tests/cli/env.spec.mjs` :: `a setup registry keeps a record for a prototype-key profile name` (planned)
- 先红检查: not yet run: the red tests are pending.
- 未执行的检查: full `pnpm verify` (pack-install); all landing checks are pending.

## Deviation Register

- none: no deviation
