# Tasks

## 1. Shared skill root

- [x] 1.1 Red: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack layer with no preset skills`
- [x] 1.2 Move `skillRootCheck` to `env.mjs`; doctor and setup import it
- [x] 1.3 Fail setup before writing with the helper's preset detail

## 2. Dependency

- [x] 2.1 Red: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack that is not a profile dependency`
- [x] 2.2 Check the profile manifest's `dependencies` for the pack in the preflight

## 3. Sighting

- [x] 3.1 Real entry: run setup against a profile with no presets and one with the bundle but no dependency; record the refusals and untouched records
- [x] 3.2 Falsifier: remove either check; its named test goes red; restore

## 4. Landing

- [x] 4.1 `pnpm backlog:prove-red` for BUG-085 and BUG-086; record each RED/GREEN
- [x] 4.2 `pnpm test:spec`, `pnpm test:checks`, `pnpm test:e2e`, `pnpm openspec:check`, `pnpm verify:fast`

## Delivery Record

- 外部行为: setup refuses a selected pack layer with no preset skill root or no profile dependency before writing, naming the missing fact; a normal install still writes and doctor keeps its read-only checks.
- 影响面: `packages/bizsim-pack/scripts/bsim/commands/setup.mjs`, `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`, `packages/bizsim-pack/scripts/bsim/env.mjs`, `tests/cli/setup.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the two new setup cases (RED before the preflight, GREEN after); each card's reverse patch re-ran its named test RED and the restored tree GREEN; the missing-presets case covers both a missing tree and an empty role; the doctor boundaries still report `FAIL skill-root` and `FAIL pack-dependency`; the setup/doctor batch passed 69/69; `pnpm test:spec` (66), `pnpm test:checks` (54), `pnpm test:e2e` (48), `pnpm backlog:prove-red` for BUG-085/086 (RED then GREEN), `pnpm openspec:check`, `pnpm verify:fast` (18 gates, pack skipped).
- 证据坐标: `tests/cli/setup.e2e.mjs` :: `setup refuses a pack layer with no preset skills` / `setup refuses a pack that is not a profile dependency`; prove-red outputs.
- 先红检查: before the fix setup exited 0 and wrote a record for both broken layers (`expected: 2, actual: 0`); the new cases failed on the exit code and record file. The reverse patches reproduce each and prove-red reports RED.
- 未执行的检查: full `pnpm verify` (pack-install); no L1-L4 face.

## Deviation Register

- none: no deviation
