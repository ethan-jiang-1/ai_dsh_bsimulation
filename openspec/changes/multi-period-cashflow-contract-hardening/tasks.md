# Tasks

## 1. Red Tests & Single-Owner Fixes

- [x] 1.1 Write 7 failing permanent regressions first (`tests/lib/method/multi-period-cashflow.spec.ts` x5 for BUG-724/725/727/728/729, `tests/contracts/carrier-consistency.spec.ts` x1 for BUG-730, `tests/contracts/cockpit-studio.spec.ts` x1 for BUG-731) and observe all 7 fail RED pre-fix.
- [x] 1.2 Harden `state.ts` (v12 required `simulation`, `deriveCurrent` line, zero new exports) and short-circuit `gates/scenario.ts` on invalid state (`BUG-729`).
- [x] 1.3 Fix compound scale / compact currency / adjective period parsing in `shared/what-if.ts` and cash anchor checks in `shared/methods/multi-period-cashflow.ts` (`BUG-725`).
- [x] 1.4 Harden `parseTimeseriesDocument`, full 11-column + integer `verifyStoredStrategy`, and `base`-preserving `buildCashflowStudioModel` in `lib/methods/multi-period-cashflow.ts` (`BUG-724`, `BUG-725`, `BUG-728`).
- [x] 1.5 Add `isRegisteredFormulaId` in `shared/methods/registry.ts` and enforce it + `decision_review` parity in `lib/brief-core.ts` (`BUG-727`).
- [x] 1.6 Update `bsim status` (`scripts/bsim/args.ts`), `CURRENT.md` (`navigation.ts`, `gates/structure.ts`), Lead carriers (`simulate`, `basis`, `reference/{PHASES,OWNERS,EVIDENCE,method-library}.md`), and `snapshots/session/lead-bsim-init/workspace.expected/` (`BUG-730`).
- [x] 1.7 Fix `CashflowLab` SVG axes/gutter, `zh`/`en` drafts (`dictionaries-{zh,en}-intake.ts`), `.bsim-cashflow-lab` CSS (`studio.css`), explicit `safety_buffer`, and add Chrome check in `probes/e2e/dom-replay.ts` (`BUG-731`).

## 2. Sighting & Prove-Red

- [x] 2.1 Real entry: `pnpm build:pack`, `pnpm verify:fast`, affected Vitest `.spec`/`.e2e` suites (including `snapshot-scenarios.e2e.ts`), and headless Chrome `probes/e2e/dom-replay.ts` (full `zh` matrix) + `probes/e2e/dom-replay.ts --only cashflowLab --locale en` all pass cleanly.
- [x] 2.2 Falsifier: `pnpm backlog:prove-red` proves RED -> GREEN independently for BUG-724, BUG-725, BUG-727, BUG-728, BUG-729, BUG-730, and BUG-731.

## Delivery Record

- 外部行为: `multi-period-cashflow` validates all computed series/types, compound/compact/period unit rules, registered crux `formula_ref`s across run types, v12 `simulation` declarations, `base` strategy retention under studio cap, Lead carrier/`bsim status`/`CURRENT.md` routing, and localized full-width `CashflowLab` rendering.
- 影响面: `packages/bizsim-pack/src/shared/what-if.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/shared/methods/registry.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `packages/bizsim-pack/src/lib/gates/scenario.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/scripts/bsim/args.ts`, `packages/bizsim-pack/presets/lead/skills/simulate/SKILL.md`, `packages/bizsim-pack/presets/lead/skills/basis/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md`, `packages/bizsim-pack/scaffold/templates/run/reference/OWNERS.md`, `packages/bizsim-pack/scaffold/templates/run/reference/EVIDENCE.md`, `packages/bizsim-pack/scaffold/templates/run/reference/method-library.md`, `packages/bizsim-pack/src/client/decision/cashflow-lab.tsx`, `packages/bizsim-pack/src/client/contract/dictionaries-zh-intake.ts`, `packages/bizsim-pack/src/client/contract/dictionaries-en-intake.ts`, `packages/bizsim-pack/src/client/contract/studio.css`, `snapshots/session/lead-bsim-init/workspace.expected/`, `snapshots/surface/assembled.json`, `probes/e2e/dom-replay.ts`, `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/lib/gates/brief.e2e.ts`
- 验收面: L0, L1, L2
- 证据等级: deterministic test
- 失败类: schema / unit-r033 / gate-fail-open / state-downgrade / carrier-routing / ui-i18n-geometry
- 选层理由: Node unit/gate tests, carrier consistency, recorded snapshot replay, and real headless Chrome DOM replay cover every boundary without live LLM calls.
- 台阶: 5
- 实际跑了什么: `pnpm build:pack`, `pnpm typecheck`, `pnpm lint`, `pnpm dup` (0 clones), `pnpm openspec:check`, `pnpm verify:fast` (30/30 gates), 15 Vitest files (177/177 tests across method/gates/run/contracts/snapshots/probes), `pnpm exec tsx probes/e2e/dom-replay.ts --out runtime/e2e/dom/replay.png`, `pnpm exec tsx probes/e2e/dom-replay.ts --only cashflowLab --locale en`, and `pnpm backlog:prove-red` x7 (BUG-724/725/727/728/729/730/731) RED -> GREEN -> all PASS
- 证据坐标: `tests/lib/method/multi-period-cashflow.spec.ts`, `tests/contracts/carrier-consistency.spec.ts`, `tests/contracts/cockpit-studio.spec.ts`, `tests/evidence/snapshot-scenarios.e2e.ts`, `probes/e2e/dom-replay.ts`, `runtime/e2e/dom/report.json`
- 先红检查: Observed all 7 regressions fail RED pre-fix AND verified `pnpm backlog:prove-red` RED -> GREEN independently on commit `a71838e2` for BUG-724, BUG-725, BUG-727, BUG-728, BUG-729, BUG-730, and BUG-731
- 未执行的检查: none

## Deviation Register

- none: implements approved 7-bug Change 2 cluster plan (`BUG-724, 725, 727, 728, 729, 730, 731`).
