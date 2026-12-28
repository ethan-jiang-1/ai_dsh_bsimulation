# Proposal: test-replace-dont-layer-retirement

## Why

20,000+ LOC of legacy cockpit contract tests (18 files, `21,007` LOC) rely on retired `client-hooks.ts` (monkey-patching React 19 private `__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE`) and retired `cockpit-client-fixture.ts`, layered beside real-React suites (`tests/contracts/dsh-whole-client-*.vitest.ts`, `dsh-slot-runtime.vitest.ts`, `cockpit-surface-parity.spec.ts`). Additionally, 32 `round<N>-*` test files accumulate by historical fix round instead of stable domain contracts.

## 可观察断言

- 入口: `tests/contracts/dsh-whole-client-*.vitest.ts`, surviving `tests/contracts/` & `tests/lib/cockpit/` suites, `checks/gates/hygiene.ts`, `docs/engineering/testing.md`, and `openspec/rejected/repo.md` (`R-063`)
- 看到: retired `client-hooks.ts` and `cockpit-client-fixture.ts` are deleted; `rg -l "client-hooks|cockpit-client-fixture|__CLIENT_INTERNALS" tests/` returns 0 hits; `round[0-9]*` count drops from 32 to `<= 31` with a ratchet rejecting any new `round<N>-*` test file; `spec-trace.md`, `checks/mutants/run.ts`, `defect-families.json`, and `tests/*/README.md` are fully aligned; `pnpm test:client:whole`, `pnpm test:mutants` (100% killed), and `pnpm verify --strict-warnings` (32/32) pass; net test LOC drops substantially.
- 反例: Adding a synthetic `round99-layer.spec.ts` under `tests/lib/cockpit/` fails `hygieneViolations` (`repo-gates.test.ts`); reviving `client-hooks.ts` or `__CLIENT_INTERNALS` fails `client-harness.spec.ts`; any lost assertion fails its mutant or `spec-trace.spec.ts`.

## What Changes

- Migrate every unique assertion from superseded `client-hooks.ts` suites into real-React `dsh-whole-client-*.vitest.ts` or pure unit/server suites (zero assertion loss), delete superseded suites (including `cases-current-run.spec.ts` and `round1-cockpit-truth-boundaries.spec.ts`), and strip `client-hooks.ts` / `cockpit-client-fixture.ts` from surviving suites.
- Delete retired `client-hooks.ts` and `cockpit-client-fixture.ts`; inline `flushMicro()` in `cockpit-wire-narrowing.spec.ts`.
- Atomically update `docs/reference/spec-trace.md`, `checks/mutants/run.ts`, `tests/contracts/client-harness.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `probes/analyze/defect-families.json`, and `tests/{README,helpers/README,contracts/README,lib/README}.md`.
- Add `ROUND_TEST_ALLOWLIST` ratchet (`<= 31`) in `checks/gates/hygiene.ts` + fault-injection test in `tests/checks/gates/repo-gates.test.ts` (zero 33rd gate).
- Internalize `Replace, Don't Layer` in `docs/engineering/testing.md` and promote `R-063` in `openspec/rejected/repo.md`.
- 明确不做：不修改 `vendor/dsh/` 或产品运行时行为；不弱化任何断言或 mutant；不放宽覆盖率基线；不新增第 33 个 gate。

## Capabilities

### New Capabilities

- none: skip_specs + x-conforms-to

### Modified Capabilities

- none: skip_specs + x-conforms-to

## Impact

- Owner files: `tests/helpers/{client-hooks,cockpit-client-fixture}.ts` (deleted), `tests/helpers/real-react.ts`, 18 migrated/stripped cockpit test files, `tests/contracts/dsh-whole-client-*.vitest.ts`, `tests/contracts/{client-harness,dsh-client-contracts,cockpit-wire-narrowing}.spec.ts`, `packages/bizsim-pack/src/client/contract/settings.ts` (real-React locale retry-loop fix), `packages/bizsim-pack/presets/lead/preset.patch.yml` + `snapshots/session/lead-short/system-prompt.expected.md` (Wave 2 `executive-language.spec.ts` phrase restoration), `docs/reference/spec-trace.md`, `checks/mutants/run.ts`, `checks/gates/hygiene.ts`, `tests/checks/gates/repo-gates.test.ts`, `probes/analyze/defect-families.json`, `docs/engineering/testing.md`, `openspec/rejected/repo.md`, `tests/*/README.md`
- Compatibility: two surgical conformance fixes only (`settings.ts` retry-loop guard and `lead` preset language phrases); `pnpm test:bilingual` green across both node and client lanes
- Acceptance: `pnpm test:client:whole`, targeted `vitest` + `pnpm test:bilingual`, `pnpm verify --strict-warnings` (32/32), full `BSIM_TEST_WORKERS=6 pnpm test:mutants` (100% killed)

## Decomposition

- source_issue: `2026-12-28-test-replace-dont-layer-retirement`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Migrating unique assertions, updating `spec-trace.md`/`mutants`/`defect-families.json`/`README.md`, deleting `client-hooks.ts` + `cockpit-client-fixture.ts`, adding the `round<N>-*` ratchet, and promoting `R-063` must land atomically to prevent dangling references or dual-track layering.
- not_split_because: partial retirement would leave fake-React and real-React suites running side by side.
- landing_order: Wave 1 -> Wave 2 -> Wave 3 -> Wave 4

## Change Focus

- primary owner: `tests/` & `checks/gates/hygiene.ts` & `openspec/rejected/repo.md`
- seam: tooling
- bounded question: can all `client-hooks.ts` / `__CLIENT_INTERNALS` test debt be retired into real-React/pure suites with zero assertion loss, 100% mutant kills, and a `round<N>-*` ratchet?
- adjacent contracts: `docs/reference/spec-trace.md`, `checks/mutants/run.ts`, `tests/contracts/client-harness.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `probes/analyze/defect-families.json`
- evidence seam: `pnpm test:client:whole`, `pnpm test:mutants`, `tests/contracts/spec-trace.spec.ts`, `tests/checks/gates/repo-gates.test.ts`
- not in scope: `vendor/dsh/`, new 33rd gate, baseline relaxation
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/hygiene.ts` & `docs/engineering/testing.md` & `openspec/rejected/repo.md`
- discovery entry: `tests/contracts/client-harness.spec.ts` & `tests/checks/gates/repo-gates.test.ts`
- earliest capture layer: L0 / L3 contract tests
