# Tasks

## 1. State, decision-ledger and gate truth fixes

- [x] 1.1 Red tests landed in `tests/lib/gates/round8-state-gates-truth.spec.ts` (registered in `tests/lib/README.md`)
- [x] 1.2 Fixes landed in `write.ts`, `decisions.ts`, `state.ts`, `gates/{assessment,pev,final,panel}.ts`, `scripts/bsim/commands/brief.ts`
- [x] 1.3 Existing gate/state/CLI suites stay green

## 2. Sighting

- [x] 2.1 Real entry: append line-safe; gates use effective schema and header columns; draft rows do not count; spec panel field accepted; `--write --json` failure emits JSON; comparison_round validated
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1177 … BUG-1184` shows per-card RED→GREEN

## Delivery Record

- 外部行为: state writes, decision-ledger reads, gates and the brief CLI agree on the effective schema, header-named columns, confirmed row status, spec field names, structured JSON errors and optional state validation.
- 影响面: `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/gates/assessment.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `tests/lib/gates/round8-state-gates-truth.spec.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: state-precondition-omitted / column-index-hardcoded / gate-binding-omitted / duplicated-rule-owner / cli-flag-contract / loose-value-coercion
- 选层理由: the in-process gate/state suite drives the same `check*` and CLI command functions; a browser probe adds no predicate.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/gates/round8-state-gates-truth.spec.ts` (8 passed), gate/state/CLI suites, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:fast`, `pnpm backlog:prove-red --batch` (8/8)
- 证据坐标: `tests/lib/gates/round8-state-gates-truth.spec.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants`
- 删除项: the newline-free append concatenation, legacy `stateSchemaVersion(state)` calls, positional D-ID lookup, unconfirmed decision helpers, positional decision rows, positional must_answer requirement, empty-stdout brief --write --json failure
- 归属文件: `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/lib/gates/assessment.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/scripts/bsim/commands/brief.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `tests/lib/gates/round8-state-gates-truth.spec.ts`, `tests/lib/run/round1-untrusted-input-containment.e2e.ts`

## Deviation Register

- ~ rerun reset: the rerun command reset `comparison_round = 0`; the new validator requires ≥1, so rerun now deletes the optional field instead (the e2e test accepts `?? 0`).
- ~ zstd e2e bound: the containment test pinned the old 1 MiB decompression cap; with the header frame bound now at MAX_HEAD_BYTES (8 MiB), the bomb input was raised to 9 MiB so the bound is still asserted.
