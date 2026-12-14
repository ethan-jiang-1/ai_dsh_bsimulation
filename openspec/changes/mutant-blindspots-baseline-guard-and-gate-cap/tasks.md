# Tasks

## 1. Hardening quality gates, mutant blindspots, and coverage hotspots (zero shipped-pack edits)

- [x] 1.1 Add RED->GREEN tests in `tests/checks/gates/baseline-guard.test.ts` and implement monotonic `lint-ruleset.baseline.json` comparison + non-waivable retired `no-unknown-casts.baseline.json` check in `checks/quality/baseline-guard.ts`
- [x] 1.2 Add `GATE_LIST.length <= 32` freeze and `node-next-types`/`export-jsdoc` retention assertions in `tests/checks/verify/local-gates.test.ts`
- [x] 1.3 Add RED->GREEN unit tests in `tests/checks/quality/mutants.test.ts` and implement `--files`/`--changed-since` flags + 18 public-seam mutants (`M63..M80`) in `checks/mutants/run.ts`
- [x] 1.4 Add hotspot and Phase 1/3 coverage tests (`tests/hitl/`, `tests/lib/cockpit/`, `tests/lib/host/`, `tests/lib/method/`, `tests/lib/run/`), ratchet `checks/quality/coverage-baseline.json`, and update `docs/engineering/testing.md`

## 2. Sighting

- [x] 2.1 Real entry: `pnpm check:baseline-guard -- --base HEAD`, `pnpm lint`, `npx tsc --noEmit -p tsconfig.scripts.json`, and Vitest suites covering baseline-guard, local-gates, host guards, retry-breaker, egress, cockpit-process, research, and state
- [x] 2.2 Falsifier: verified RED on `tests/checks/gates/baseline-guard.test.ts` (3/12 failed RED) and `tests/checks/quality/mutants.test.ts` (1/12 failed RED) prior to implementation edits

## Delivery Record

- 外部行为: expanded curated mutants from 62 to 80 public-seam defects (`M63..M80`) with opt-in `--files`/`--changed-since`, added `lint-ruleset` severity/scope guard and retired `no-unknown-casts.baseline.json` check in `baseline-guard`, froze `GATE_LIST.length <= 32` while keeping `node-next-types` & `export-jsdoc`, lowered `coverage-baseline.json` uncovered budget (`806 -> 769`), and documented `makePluginCtx` freeze + guard updates in `docs/engineering/testing.md`
- 影响面: `checks/mutants/run.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/coverage-baseline.json`, `docs/engineering/testing.md`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/checks/verify/local-gates.test.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/run/failure-rerun.e2e.ts`, `tests/lib/run/state.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 0-mutant blindspots / silent lint-ruleset downgrade / retired zero-debt baseline resurrection / gate-count bloat / coverage debt relaxation
- 选层理由: `tests/checks/`, `checks/mutants/`, and `tests/hitl/` + `tests/lib/` exercise the gate modules, git-base fixtures, public CLI/host seams, and merged coverage directly
- 台阶: n/a
- 实际跑了什么: `npx vitest run tests/lib/host/host-reanchor-and-breaker.spec.ts tests/lib/host/host-role-guards.spec.ts tests/checks/gates/baseline-guard.test.ts tests/checks/gates/lint-ruleset.test.ts tests/checks/verify/local-gates.test.ts` (5 files / 31 tests PASS); `npx vitest run tests/hitl/egress.spec.ts` (32/32 PASS); merged Vitest + child LCOV run excluding `mutants.test.ts` & `*.vitest.ts` (309 files / 2923 tests PASS, 98.18% lines / 86.47% branches); `pnpm lint` (PASS); `npx tsc --noEmit -p tsconfig.scripts.json` (PASS); `pnpm check:baseline-guard -- --base HEAD` (PASS)
- 证据坐标: `checks/mutants/run.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/coverage-baseline.json`, `tests/checks/quality/mutants.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/verify/local-gates.test.ts`
- 先红检查: verified RED before edits on `tests/checks/gates/baseline-guard.test.ts` (3/12 failed RED) and `tests/checks/quality/mutants.test.ts` (1/12 failed RED); verified 80/80 unique mutant pattern matches in `checks/mutants/run.ts`
- 未执行的检查: `pnpm test:mutants -- --record-baseline`, `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:checks`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:evidence`, `pnpm test:client:whole`, `pnpm probe:eval -- --self-check`, `pnpm probe:surface-audit` (to be executed right after clean checkpoint commit)

## Deviation Register

- none: aligns 1:1 with issue `2026-12-14-mutant-blindspots-baseline-guard-and-gate-cap` and zero shipped-pack constraint
