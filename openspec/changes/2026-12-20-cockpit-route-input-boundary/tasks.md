# Tasks

## 1. Route input boundary red→green

- [x] 1.1 Add the two named route/input boundary regressions in `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`.
- [x] 1.2 Add NUL rejection to projection/final/accept-pack/cases routes, scope `runSetRefusal` to absolute paths, degrade EACCES per workspace in `readCases`, use relative artifact labels in `selectLatestPevLane`, validate questions before `ensureRunsDir`, and recognize default-workspace descendants.
- [x] 1.3 Keep the existing cockpit routes/cases suites green.

## 2. Sighting

- [x] 2.1 Real entry: HTTP harness for `/bizsim/projection`, `/bizsim/final`, `/bizsim/cases`, `/bizsim/case/accept-pack`; direct `createCase`/`isDshDefaultWorkspace`/`buildProjection` in isolated temp dirs.
- [x] 2.2 Falsifier: removing the NUL guards, the per-workspace catch, the relative label, pre-validation call or default-workspace ancestor scan makes the matching named regression red.

## Delivery Record

- 外部行为: hostile NUL paths get coded portable 400 responses, a single unreadable workspace degrades only its row, invalid create questions leave no writes, and projection errors stop leaking host absolute paths.
- 影响面: `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/view-model.ts`, `packages/bizsim-pack/src/client/decision/brief-not-ready.tsx`, `packages/bizsim-pack/src/client/decision/brief.tsx`, `packages/bizsim-pack/src/client/decision/decision-studio.tsx`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/cockpit/cases.ts`, `packages/bizsim-pack/src/cockpit/new-case.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/host/default-workspace.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/init.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: route path validation / error portability / batch degradation / partial-write
- 选层理由: the route harness invokes exact registered handlers and all lower-level assertions use isolated temp paths; no model turn is needed to see the failure.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` 7/7 passed; adjacent cockpit/view-model/situation/workspace/breaker 14 files 162 tests passed; `pnpm typecheck` PASS; `pnpm lint` PASS after the final edits; final `pnpm verify` 32 gates PASS (1 archive warning), after reviewer-requested fixes.
- 证据坐标: `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`, `tests/lib/cockpit/cases-current-run.spec.ts`, `tests/lib/cockpit/new-case.e2e.ts`
- 先红检查: before fixes the Round 1 probe observed all three NUL routes throwing `ERR_INVALID_ARG_VALUE`, cases batch 400 with raw Node error, leaked `.gitignore`, defaultSub false, EACCES batch 400, projection absolute path leak and relative run-set-as-workspace.
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and all-lanes `pnpm test` (this change claims no acceptance face).

## Deviation Register

- none: route input/refusal boundary is one family; projection truth and takeover transaction are separate.
