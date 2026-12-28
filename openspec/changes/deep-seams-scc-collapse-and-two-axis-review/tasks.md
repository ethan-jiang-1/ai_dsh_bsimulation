# Tasks

## 1. Collapse SCC, remove reverse edges, and align facade

- [x] 1.1 Extract `packages/bizsim-pack/src/lib/state-core.ts`, keep orchestrators in `state.ts` with `export * from './state-core.ts'`, rewire 42 `src/lib/` importers, break `gates/read-state.ts -> gates/record.ts`, rewire 8 read-only `ledger.ts` callers to `decisions.ts`, extract `trace-read.ts` (re-exported from `trace.ts`), and update `checks/gates/openspec.ts` + `checks/mutants/run.ts` (`M76`/`M77`)
- [x] 1.2 Extract `packages/bizsim-pack/src/lib/tool-trace-rules.ts`, re-export from `host/trace-log.ts`, rewire `tamper-audit.ts` & `trajectory-diagnose.ts`, drop static `cockpit/{process,studio}` imports in `trajectory-diagnose.ts`, and inject projectors in `probes/analyze/trajectory.ts` & `tests/lib/evidence/trajectory-diagnose.spec.ts`
- [x] 1.3 Re-export `ReadinessMissingItem`, `ReadinessSummary`, and `adoptionGuardsRejection` from `src/lib/brief.ts`; rewire `cockpit/projection.ts` & `hitl/egress.ts`; register `state-core.ts`, `tool-trace-rules.ts`, and `trace-read.ts` in `packages/bizsim-pack/src/README.md`
- [x] 1.4 Add AST Tarjan SCC (0 value cycles) and 0 reverse-edge assertions to `tests/contracts/module-surface.spec.ts`

## 2. Dual-axis review & lesson internalization

- [x] 2.1 Upgrade `tools/openspec/closeout.ts#renderReviewPacket` to Dual-Axis Fresh-Context Review (`<= 400 words` per axis) and update `tests/checks/openspec/closeout.test.ts`
- [x] 2.2 Internalize durable lessons in `openspec/methods/issues-to-openspec.md`, `docs/engineering/code-discipline.md`, `docs/engineering/evaluation.md`, and root `AGENTS.md`

## 3. Sighting

- [x] 3.1 Real entry: `pnpm build:pack`, `module-surface.spec.ts`, `trajectory-diagnose.spec.ts`, `closeout.test.ts`, `state.e2e.ts`, `doc-structure.spec.ts`, `doc-contract.spec.ts` (`6/6` files, `100/100` tests)
- [x] 3.2 Falsifier: `M76`, `M77`, `M78` (plus `M50`) killed on committed HEAD (`dae6b782`); AST cycle/reverse-edge guard rejects synthetic cycles/edges

## Delivery Record

- 外部行为: internal `src/lib/` zero-cycle and zero-reverse-edge layering refactor + Dual-Axis Fresh-Context Review packet + internalized engineering/eval method rules (no external product behavior change)
- 影响面: `packages/bizsim-pack/src/lib/{state-core,state,tool-trace-rules,trace-read,trace,tamper-audit,trajectory-diagnose,brief,run-question,research}.ts`, 42 rewired `src/lib/` state importers, `src/lib/gates/{read-state,structure,frame,review,authorize,final,assessment,pev,trace}.ts`, `src/host/trace-log.ts`, `src/cockpit/projection.ts`, `src/hitl/egress.ts`, `src/README.md`, `probes/analyze/trajectory.ts`, `checks/gates/openspec.ts`, `checks/mutants/run.ts`, `tools/openspec/closeout.ts`, `tests/contracts/module-surface.spec.ts`, `tests/checks/openspec/closeout.test.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`, `openspec/methods/issues-to-openspec.md`, `docs/engineering/{code-discipline,evaluation}.md`, `AGENTS.md`
- 验收面: L0, L3
- 证据等级: deterministic test
- 失败类: module cycle / reverse layering / facade drift / mutant path drift / review checklist drift
- 选层理由: AST import-graph invariants and export surface pinning run deterministically in `module-surface.spec.ts`; mutant kills verify `state-core.ts` / `state.ts` split; `closeout.test.ts` locks review packet contract
- 台阶: 2
- 实际跑了什么: `pnpm build:pack`, 6 vitest suites (`100/100` tests), `pnpm verify --strict-warnings` (`32/32`), `checks/mutants/run.ts --only M50/M76/M77/M78` (`4/4` KILLED on `dae6b782`), fresh-context Dual-Axis Review (`VERDICT: APPROVED`)
- 证据坐标: `tests/contracts/module-surface.spec.ts`, `tests/checks/openspec/closeout.test.ts`, `tests/lib/evidence/trajectory-diagnose.spec.ts`
- 先红检查: AST Tarjan SCC test caught the remaining 15-file cycle (`check.ts`, `gates/*`, `ledger.ts`, `navigation.ts`, `run-question.ts`, `state.ts`, `trace.ts`) after `state-core.ts` extraction; resolved cleanly by rewiring 8 read-only `ledger.ts` callers to `decisions.ts` and extracting `trace-read.ts`
- 未执行的检查: full `pnpm test:mutants` (deferred to Wave 4 after mutant suite rewires)
- 删除项: removed static `state.ts -> navigation.ts` back-edge from pure state helpers, removed `gates/read-state.ts -> gates/record.ts` cycle, removed 8 unnecessary `ledger.ts` read edges, removed 4 `src/lib/ -> ../host|cockpit/` reverse edges, replaced flat review checklist with Dual-Axis Fresh-Context Review

## Deviation Register

- none: all scope matches Wave 3 issue card (`AC1`–`AC5`) with zero new gates (`GATE_LIST <= 32`)
