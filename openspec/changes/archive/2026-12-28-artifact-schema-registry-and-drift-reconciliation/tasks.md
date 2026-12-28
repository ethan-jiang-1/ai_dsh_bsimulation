# Tasks

## 1. Unified artifact schema registry and drift reconciliation

- [x] 1.1 Add RED contract suite `tests/contracts/artifact-schema-registry.spec.ts` covering 27-entry registry integrity, read-side version rejection (`manifest.json`, `_run-settings.json`, `research/{plan,results}.json`, `webEgressDecision`), `what_would_resolve` readiness, strict boolean `not_computed`, `studio.ts` `must_answer_questions`, `checkWhatIfScenario` `drivers[]`, and `cafe-payback` `active_decision`
- [x] 1.2 Add `src/shared/artifact-schemas.ts`, wire into `checks/gates/pack.ts`, add read-side version guards, fix brief/studio/pack/what-if drifts, and update `cafe-payback`, `PEV-C/VALIDATE.template.md`, `journal.md`, `multi-period-cashflow/SKILL.md`, and `openspec/rejected/run.md`
- [x] 1.3 Run targeted tests, falsifier, `pnpm build:pack`, `pnpm lint`, `pnpm typecheck`, `pnpm openspec:check`, and `pnpm verify:closeout`

## 2. Sighting

- [x] 2.1 Real entry: verify `checks/gates/pack.ts` checks all 27 registered artifact schemas and specimen invariants
- [x] 2.2 Falsifier: temporarily remove `manifest.schema !== 1` in `ingest-contract.ts`; `artifact-schema-registry.spec.ts` exits non-zero; restored

## Delivery Record

- 外部行为: Unified 27-entry `ARTIFACT_SCHEMA_REGISTRY` wired into `checks/gates/pack.ts` (zero new gate); read-side version checks added for `manifest.json`, `_run-settings.json`, `research/{plan,results}.json`, and `webEgressDecision`; `what_would_resolve` reaches `ready`; `not_computed` strictly boolean; `studio.ts` reads `must_answer_questions`; `checkWhatIfScenario` validates `drivers[]`; `cafe-payback` `active_decision` cleared; `PEV-C/VALIDATE.template.md`, `journal.md`, `multi-period-cashflow/SKILL.md`, and `openspec/rejected/run.md` aligned.
- 影响面: `_backlog/issues/2026-12-28-artifact-schema-registry-and-drift-reconciliation.md`, `_backlog/research/2026-12-28-output-schema-compat-and-legacy-audit/README.md`, `checks/gates/pack.ts`, `openspec/rejected/run.md`, `packages/bizsim-pack/presets/lead/skills/multi-period-cashflow/SKILL.md`, `packages/bizsim-pack/scaffold/templates/run/candidates/PEV-C/VALIDATE.template.md`, `packages/bizsim-pack/scaffold/templates/run/journal.md`, `packages/bizsim-pack/specimens/cafe-payback/CURRENT.md`, `packages/bizsim-pack/specimens/cafe-payback/state.json`, `packages/bizsim-pack/src/cockpit/studio.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/brief-readiness.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/run-settings.ts`, `packages/bizsim-pack/src/README.md`, `packages/bizsim-pack/src/shared/artifact-schemas.ts`, `packages/bizsim-pack/src/shared/ingest-contract.ts`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/candidates/PEV-C/VALIDATE.template.md`, `snapshots/session/lead-bsim-init/workspace.expected/runs/case-auth-test/journal.md`, `snapshots/surface/assembled.json`, `tests/contracts/artifact-schema-registry.spec.ts`, `tests/contracts/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: schema / gate drift / template-skill mismatch
- 选层理由: contract tests cover registry totality, version rejection, readiness, studio projection, and scenario drivers directly
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, `profile-smoke --record-surface` (PASS), `tests/contracts/artifact-schema-registry.spec.ts` (4/4 PASS), falsifier on `ingest-contract.ts` (`FALSIFIER_EXIT=1`), `verify --strict-warnings` 32/32 (`runtime/reports/verify/2026-12-28T04-42-52-596Z.json`), `test:spec` 198/199 + rerun `preset-instruction-truth.spec.ts` 10/10 = 199/199, `test:e2e` 76/77 + rerun `snapshot-scenarios.e2e.ts` 4/4 = 77/77, `test:evidence` 8/8 (25 cases), `test:checks` 126/126 (1087 cases), `test:client:whole` 7/7, `test:page` PASS (`runtime/e2e/dom/report.json`).
- 证据坐标: `tests/contracts/artifact-schema-registry.spec.ts`
- 先红检查: RED confirmed (`Cannot find module artifact-schemas.ts`); falsifier removing `manifest.schema !== 1` in `ingest-contract.ts` exits non-zero.
- 未执行的检查: none
- 删除项: removed unguarded version fallbacks, string-truthy `not_computed` detection, `resolved_by`-only readiness trap, and stale template/spec prose

## Deviation Register

- none: all edits follow the Wave 3 plan.
