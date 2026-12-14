# Tasks

## 1. Hardening quality gates, mutant blindspots, and coverage hotspots (zero shipped-pack edits)

- [x] 1.1 Add RED->GREEN tests in `tests/checks/gates/baseline-guard.test.ts` and implement monotonic `lint-ruleset.baseline.json` comparison + non-waivable retired `no-unknown-casts.baseline.json` check in `checks/quality/baseline-guard.ts`
- [x] 1.2 Add `GATE_LIST.length <= 32` freeze and `node-next-types`/`export-jsdoc` retention assertions in `tests/checks/verify/local-gates.test.ts`
- [x] 1.3 Add RED->GREEN unit tests in `tests/checks/quality/mutants.test.ts` and implement `--files`/`--changed-since` flags + 18 public-seam mutants (`M63..M80`) in `checks/mutants/run.ts`
- [x] 1.4 Add hotspot and Phase 1/3 coverage tests (`tests/hitl/`, `tests/lib/cockpit/`, `tests/lib/host/`, `tests/lib/method/`, `tests/lib/run/`), ratchet `checks/quality/coverage-baseline.json`, and update `docs/engineering/testing.md`

## 2. Sighting

- [x] 2.1 Real entry: `pnpm verify --strict-warnings` (32 gates PASS), `pnpm test:coverage` (`310/2935` + host `121` & client `46` PASS), `pnpm test:mutants -- --record-baseline` (`80/80 killed`), `pnpm test:checks`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:evidence`, `pnpm test:client:whole`, `pnpm probe:eval -- --self-check`, `pnpm probe:surface-audit`, and `pnpm openspec:check`
- [x] 2.2 Falsifier: verified RED on `tests/checks/gates/baseline-guard.test.ts` (3/12 failed RED) and `tests/checks/quality/mutants.test.ts` (1/12 failed RED) prior to implementation edits

## Delivery Record

- 外部行为: expanded curated mutants from 62 to 80 public-seam defects (`M63..M80`) with opt-in `--files`/`--changed-since`, added `lint-ruleset` severity/scope guard and retired `no-unknown-casts.baseline.json` check in `baseline-guard`, froze `GATE_LIST.length <= 32` while keeping `node-next-types` & `export-jsdoc`, lowered `coverage-baseline.json` uncovered budget (`806 -> 769`), and documented `makePluginCtx` freeze + guard updates in `docs/engineering/testing.md`
- 影响面: `checks/mutants/run.ts`, `checks/mutants/baseline.json`, `checks/quality/baseline-guard.ts`, `checks/quality/coverage-baseline.json`, `docs/engineering/testing.md`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/checks/verify/local-gates.test.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/method/research.e2e.ts`, `tests/lib/run/failure-rerun.e2e.ts`, `tests/lib/run/state.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: 0-mutant blindspots / silent lint-ruleset downgrade / retired zero-debt baseline resurrection / gate-count bloat / coverage debt relaxation
- 选层理由: `tests/checks/`, `checks/mutants/`, and `tests/hitl/` + `tests/lib/` exercise the gate modules, git-base fixtures, public CLI/host seams, and merged coverage directly
- 台阶: n/a
- 实际跑了什么: `pnpm verify --strict-warnings` (32 gates PASS); `pnpm test:mutants -- --files checks/release/boot-workspace.ts` (`1/1 killed`), `--changed-since HEAD` (`0 selected` exit 0), `--files ... --record-baseline` (exit 2); `pnpm test:mutants -- --record-baseline` (`80/80 killed` written at `7934db26`); `pnpm test:coverage` (`310 files / 2935 tests`, `checks=102 spec=146 e2e=61 entry=1`, host `121 file(s)` PASS, client `46 file(s)` PASS); `pnpm test:checks` (`102/842` PASS); `pnpm test:spec` (`146/1506` PASS); `pnpm test:e2e` (`61/586` PASS); `pnpm test:evidence` (`8/25` PASS); `pnpm test:client:whole` (`6/43` PASS); `pnpm probe:eval -- --self-check` (`23 slices` + `dsh-web-replay` PASS); `pnpm probe:surface-audit` (`status=clean, files=62, totalBytes=111686`)
- 证据坐标: `checks/mutants/baseline.json`, `checks/mutants/run.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/coverage-baseline.json`, `tests/checks/quality/mutants.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/verify/local-gates.test.ts`
- 先红检查: verified RED before edits on `tests/checks/gates/baseline-guard.test.ts` (3/12 failed RED) and `tests/checks/quality/mutants.test.ts` (1/12 failed RED); confirmed `M63..M80` + `M23` public-seam failures before reaching 80/80 killed
- 未执行的检查: none

## Deviation Register

- none: aligns 1:1 with issue `2026-12-14-mutant-blindspots-baseline-guard-and-gate-cap` and zero shipped-pack constraint
