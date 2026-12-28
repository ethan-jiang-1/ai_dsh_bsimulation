# Tasks

## 1. Migrate unique assertions & retire fake-React suites

- [ ] 1.1 Inline `flushMicro()` in `tests/contracts/cockpit-wire-narrowing.spec.ts`; migrate & delete `cases-current-run.spec.ts` and `round1-cockpit-truth-boundaries.spec.ts`
- [ ] 1.2 Strip `client-hooks.ts` / `cockpit-client-fixture.ts` from the 9 `STRIP_IN_PLACE` suites while preserving all unique assertions, `spec-trace.md` titles, `test:bilingual`, and mutant kills (`M20`, `M35`, `M43`, `M44`, `M52`, `M57`)
- [ ] 1.3 Audit & migrate unique assertions from the 7 heavy `DELETE_AFTER_MIGRATE` suites into `dsh-whole-client-*.vitest.ts` / pure unit suites, then delete them plus retired `client-hooks.ts` and `cockpit-client-fixture.ts`
- [ ] 1.4 Atomically update `docs/reference/spec-trace.md`, `checks/mutants/run.ts`, `tests/contracts/client-harness.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `probes/analyze/defect-families.json`, and `tests/*/README.md`

## 2. Ratchet & lesson internalization

- [ ] 2.1 Add `ROUND_TEST_ALLOWLIST` (`<= 31`) ratchet to `checks/gates/hygiene.ts` and fault-injection test in `tests/checks/gates/repo-gates.test.ts`
- [ ] 2.2 Update `docs/engineering/testing.md` (`Replace, Don't Layer`) and promote `R-063` in `openspec/rejected/repo.md`

## 3. Sighting

- [ ] 3.1 Real entry: `pnpm test:client:whole`, targeted vitest suites + `pnpm test:bilingual`, `pnpm verify --strict-warnings` (32/32)
- [ ] 3.2 Falsifier: `BSIM_TEST_WORKERS=6 pnpm test:mutants` (100% killed, 0 escaped); `repo-gates.test.ts` rejects synthetic `round99-layer.spec.ts` under `tests/lib/cockpit/`; `client-harness.spec.ts` rejects `client-hooks.ts` / `__CLIENT_INTERNALS`

## Delivery Record

- 外部行为: test-suite replacement retiring fake-React `client-hooks.ts` (`__CLIENT_INTERNALS`) and `cockpit-client-fixture.ts` into real-React/pure suites, plus `round<N>-*` ratchet in `hygiene.ts`, `testing.md` rule, and `R-063` (zero product runtime changes)
- 影响面: pending
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: assertion loss / mutant escape / spec-trace drift / fake-React internals coupling / roundN test sprawl
- 选层理由: real-React `jsdom` + `whole-client` + `test:mutants` directly prove behavioral parity; `hygiene.ts` ratchet blocks new `round<N>-*` files with zero 33rd gate
- 台阶: 2
- 实际跑了什么: pending
- 证据坐标: pending
- 先红检查: pending
- 未执行的检查: pending
- 删除项: retired `client-hooks.ts`, `cockpit-client-fixture.ts`, `cases-current-run.spec.ts`, `round1-cockpit-truth-boundaries.spec.ts`, and 17 `COVERED` duplicate tests across migrated cockpit suites (exact list synced on closeout)

## Deviation Register

- Option A (approved after 3 read-only per-test audits): 151/168 tests across the 7 heavy domain files (`cockpit-cases-client`, `cockpit-settings-client`, `cockpit-expert-onboarding`, `cockpit-intake-concierge`, `cockpit-client-store`, `cockpit-client-interactions`, `cockpit-client-surfaces`) are unique with 0 runtime blockers. Rather than collapsing them into 4,000-line `dsh-whole-client-*.vitest.ts` monoliths, all 151 unique tests were converted in-place to real React 19 (`jsdom` + `tests/helpers/real-react.ts`, zero `__CLIENT_INTERNALS`), while deleting all 17 `COVERED` duplicate tests, `cases-current-run.spec.ts`, `round1-cockpit-truth-boundaries.spec.ts`, retired `client-hooks.ts`, and retired `cockpit-client-fixture.ts`.
- Conformance fix 1 (`packages/bizsim-pack/src/client/contract/settings.ts`): Migrating `cockpit-settings-client.spec.ts` to real React 19 exposed a genuine infinite `POST bizsim/run-settings` retry loop (`useRunSettings` re-fired `syncSettingsLocale` immediately after a failed POST rolled back `view.settings`, bypassing the 500ms backoff and retry cap). Fixed minimally with `{ fromRetry?: boolean }` from `scheduleLocaleRetry` and tightened the pre-retry assertions in `cockpit-settings-client.spec.ts` to `posts.length === 1`.
- Conformance fix 2 (`packages/bizsim-pack/presets/lead/preset.patch.yml` + `snapshots/session/lead-short/system-prompt.expected.md`): Running `pnpm test:bilingual` surfaced a pre-existing Wave 2 regression in `tests/contracts/executive-language.spec.ts` (5 exact required language phrases compressed out of the `语言：` line). Restored all 5 phrases verbatim inside the existing byte ceiling (`leadPatchBytes <= 6200`, `totalPatchBytes <= 16500`).
