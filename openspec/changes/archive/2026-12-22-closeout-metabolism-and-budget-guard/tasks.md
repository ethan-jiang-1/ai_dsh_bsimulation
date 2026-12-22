# Tasks

## 1. Telemetry probe and anti-regression guards

- [x] 1.1 Create `probes/analyze/closeout.ts` (`package.json#scripts.probe:closeout`) and `tests/checks/analyze/closeout-probe.test.ts` (incl. `known-bad` over-budget fixture)
- [x] 1.2 Add disclosure budgets (`bug-fix.md <= 260`, `issues-to-openspec.md <= 200`) to `checks/gates/process.ts` + negative tests in `tests/checks/gates/repo-gates.test.ts`
- [x] 1.3 Add single-truth `lane-router.ts` parity test in `tests/checks/verify/verify-entry.test.ts`

## 2. Doc slimming, counter retirement, and R-061

- [x] 2.1 Retire spelled-out English suite counter in `tests/contracts/doc-structure.spec.ts` and `tests/contracts/README.md`
- [x] 2.2 Slim `openspec/methods/bug-fix.md` (`<= 250` non-empty lines), `openspec/methods/issues-to-openspec.md` (`<= 190` non-empty lines), and `docs/engineering/testing.md`
- [x] 2.3 Promote `R-061` in `openspec/rejected/repo.md` and update `probes/analyze/README.md`, `tests/checks/README.md`, and `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`

## 3. Sighting and closeout

- [x] 3.1 Run `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm test:docs`, `pnpm openspec:rejected --domain repo`, and `pnpm probe:closeout`
- [x] 3.2 Complete independent `subagent:<id>` review via generated `--review-packet`
- [x] 3.3 Close via `pnpm closeout -- --apply`

## Delivery Record

- 外部行为: Added read-only `pnpm probe:closeout` (`probes/analyze/closeout.ts`), enforced disclosure budgets on `bug-fix.md` (`260`) and `issues-to-openspec.md` (`200`), locked single-truth `lane-router.ts` parity in `verify-entry.test.ts`, retired the spelled-out English suite counter in `doc-structure.spec.ts` / `tests/contracts/README.md`, slimmed method/testing docs, and promoted `R-061` in `openspec/rejected/repo.md`.
- 影响面: `_backlog/issues/2026-12-22-closeout-metabolism-and-budget-guard.md`, `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`, `checks/gates/process.ts`, `docs/engineering/testing.md`, `openspec/changes/archive/INDEX.md`, `openspec/methods/bug-fix.md`, `openspec/methods/issues-to-openspec.md`, `openspec/rejected/repo.md`, `package.json`, `probes/analyze/closeout.ts`, `probes/analyze/README.md`, `tests/checks/analyze/closeout-probe.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/README.md`, `tests/checks/verify/verify-entry.test.ts`, `tests/contracts/doc-structure.spec.ts`, `tests/contracts/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: closeout latency drift / governance doc bloat / brittle prose counts / router divergence
- 选层理由: `closeout-probe.test.ts` validates healthy/empty/`known-bad` telemetry fixtures directly; `repo-gates.test.ts` proves `checkProcess` budget enforcement; `verify-entry.test.ts` proves single-truth `lane-router.ts` parity.
- 台阶: n/a
- 实际跑了什么: `pnpm verify:fast` (PASS); `pnpm test` (PASS)
- 证据坐标: `tests/checks/analyze/closeout-probe.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `openspec/rejected/repo.md#r-061`
- 先红检查: `closeout-probe.test.ts` includes `known-bad` over-budget fixture (`verify` 32.5s, `bloated.spec.ts` 18.4s); `repo-gates.test.ts` asserts `bug-fix.md` 261 non-empty and `issues-to-openspec.md` 201 non-empty fail `checkProcess`.
- 未执行的检查: none
- 归属文件: `_backlog/issues/2026-12-22-closeout-metabolism-and-budget-guard.md`, `_backlog/research/2026-12-22-closeout-tail-anatomy/README.md`, `checks/gates/process.ts`, `docs/engineering/testing.md`, `openspec/changes/archive/INDEX.md`, `openspec/methods/bug-fix.md`, `openspec/methods/issues-to-openspec.md`, `openspec/rejected/repo.md`, `package.json`, `probes/analyze/closeout.ts`, `probes/analyze/README.md`, `tests/checks/analyze/closeout-probe.test.ts`, `tests/checks/gates/repo-gates.test.ts`, `tests/checks/README.md`, `tests/checks/verify/verify-entry.test.ts`, `tests/contracts/doc-structure.spec.ts`, `tests/contracts/README.md`

## Deviation Register

- none: all budgets and guards match AC1–AC4 cleanly (`openspec/rejected/repo.md` stays well under 35 KB).
