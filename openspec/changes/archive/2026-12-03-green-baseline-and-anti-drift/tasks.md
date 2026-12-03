# Tasks

## 1. Anti-drift safeguards & engineering discipline

- [x] 1.1 Add failing regression tests for `verify --strict-warnings` (`tests/checks/verify/verify-entry.test.mjs`) and archive closeout structure checks (`tests/checks/openspec/archive-change.test.mjs`)
- [x] 1.2 Implement warning count summary + `--strict-warnings` in `checks/verify/verify.mjs`, `test:coverage` + `verify --strict-warnings` in `tools/dev/hooks/pre-push` & `.github/workflows/release-canary.yml`, and `structureFn` + pack-settlement notice in `tools/openspec/archive-change.mjs`
- [x] 1.3 Update `AGENTS.md`, `docs/engineering/dev-environment.md`, `tools/dev/README.md`, `docs/distribution/pack-conformance.md`, `docs/engineering/dev-loop.md`, and trim `docs/reference/decisions.md` under 15,360B

## 2. Baseline debt recovery & coverage closure

- [x] 2.1 Clear `hygiene` warning in `tests/checks/eval/eval-self-check.test.mjs`, harden lock hold windows in `tests/cli/concurrency.e2e.mjs`, and prune unregistered `runtime/` orphans
- [x] 2.2 Remove unreachable dead `emptyCase` in `packages/bizsim-pack/src/cockpit/cases.mjs` (`x-conforms-to`) and add unit tests covering all uncovered host/lib/CLI gaps (`calc`, `index`, `paths`, `write`, `state`, `session-log`, `trace`, `host/workspace`, `host/session-link`, `doctor`, `start`)
- [x] 2.3 Sync `checks/test/suite-census.json`, run `pnpm export-dist`, refresh `checks/mutants/baseline.json` via `pnpm test:mutants --record-baseline`, and pass `pnpm test:coverage && pnpm posttest:coverage`

## 3. Sighting

- [x] 3.1 Real entry: run `pnpm verify --strict-warnings`, `pnpm test:coverage && pnpm posttest:coverage`, `pnpm test:mutants`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm probe:eval -- --self-check`, `pnpm handoff --json`
- [x] 3.2 Falsifier: verify `--strict-warnings` fails on synthetic warning, `archive-change` rejects `structureFn` failure, and `coverage.mjs` passes strictly against untouched `checks/quality/coverage-baseline.json`

## Delivery Record

- 外部行为: `pnpm verify --strict-warnings` enforces 0 warnings, `tools/dev/hooks/pre-push` enforces `test:coverage` + `verify --strict-warnings` + `test:mutants`, `tools/openspec/archive-change.mjs` enforces `hygiene`/`terms`/`ledger-routing` at closeout with pack settlement notice, and 12 host coverage gaps + doc/warning drift are resolved.
- 影响面: `.github/workflows/release-canary.yml`, `AGENTS.md`, `_dist/安装手册.md`, `checks/mutants/baseline.json`, `checks/release/artifact-manifest.json`, `checks/test/suite-census.json`, `checks/verify/verify.mjs`, `docs/distribution/pack-conformance.md`, `docs/engineering/dev-environment.md`, `docs/engineering/dev-loop.md`, `docs/reference/decisions.md`, `packages/bizsim-pack/src/cockpit/cases.mjs`, `tests/checks/eval/eval-self-check.test.mjs`, `tests/checks/openspec/archive-change.test.mjs`, `tests/checks/verify/verify-entry.test.mjs`, `tests/cli/concurrency.e2e.mjs`, `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/start.e2e.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/lib/host/host-apply.spec.mjs`, `tests/lib/host/host-session-link.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/method/calc.spec.mjs`, `tests/lib/run/lock-internals.spec.mjs`, `tests/lib/run/paths.spec.mjs`, `tools/dev/README.md`, `tools/dev/hooks/pre-push`, `tools/openspec/archive-change.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: rule drift / coverage regression / release artifact lag / hook blind spots
- 选层理由: checks/verify, archive-change, unit specs (.spec.mjs), and CLI e2e (.e2e.mjs) directly exercise gates, coverage floors, and mutants without live-model cost.
- 台阶: 2
- 实际跑了什么: `pnpm verify --strict-warnings` (`PASS (23 gates)`, 0 warnings), `pnpm test:mutants --record-baseline` (`54/54 killed`), `pnpm export-dist`, `pnpm handoff --json` (`ok: true`), `pnpm test:coverage` + `pnpm posttest:coverage` (`PASS (host, 96 file(s))`, `PASS (client, 31 file(s))`), `pnpm test:client:whole` (`1 passed`), `pnpm test:page` (`ok: true`), `pnpm probe:eval -- --self-check` (`19 slices PASS`), `pnpm test:census`
- 证据坐标: `tests/checks/verify/verify-entry.test.mjs`, `tests/checks/openspec/archive-change.test.mjs`, `tests/lib/method/calc.spec.mjs`, `tests/lib/host/host-apply.spec.mjs`, `tests/lib/host/host-workspace.spec.mjs`, `tests/lib/host/host-session-link.spec.mjs`, `tests/lib/run/paths.spec.mjs`, `tests/lib/run/lock-internals.spec.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/cli/doctor-checks.e2e.mjs`, `tests/cli/start.e2e.mjs`, `tests/cli/concurrency.e2e.mjs`, `runtime/reports/verify/2026-12-03T05-10-16-748Z.json`
- 先红检查: `verify-entry.test.mjs` and `archive-change.test.mjs` failed before adding `evaluateVerifyOutcome` and `structureFn`; `coverage.mjs` failed on 12 host files (`uncovered > maxUncovered`) before adding tests & cleaning `cases.mjs::emptyCase`.
- 未执行的检查: `T-023` (L4 human walkthrough), `T-024` (npm publish/registry), `T-027` (live model re-record) remain human-gated.

## Deviation Register

- none: all changes follow the declared issue and change scope
