# Tasks

## 1. HITL Answer Write Guard & Strict Validation

- [x] 1.1 Add red regression tests in `tests/hitl/hitl.spec.mjs` for agent writes to `human/ANSWERS.json` and malformed `selected` / `question.options`; observed 2 RED failures before implementation.
- [x] 1.2 Implement `answersWriteDecision` (`src/hitl/egress.mjs`), strict `readOperatorAnswerBatch` validation (`src/hitl/answers.mjs`), export `argPathOf`/`argCommandOf` (`src/host/trace-log.mjs`), and wire `answersWriteDecision` in `tools/pre-execute` (`src/index.js`).
- [x] 1.3 Run HITL, AgentLoop, trace-log, and defensive suites (42/42 pass), update `suite-census.json`, run `verify:fast`, and run `prove-red` x2.

## 2. Sighting

- [x] 2.1 Real entry: `apply(ctx)` registers `tools/pre-execute` denying agent mutations to `human/ANSWERS.json`; `readOperatorAnswerBatch` fails closed on invalid selections/options.
- [x] 2.2 Falsifier: Reverting either guard in `BUG-514` / `BUG-488` fails `tests/hitl/hitl.spec.mjs`.

## Delivery Record

- 外部行为: Agent file/shell writes targeting `human/ANSWERS.json` are denied at `tools/pre-execute`, while reads (`view`) and operator-supplied `ANSWERS.json` remain valid; malformed `selected` arrays or `question.options` return `null`.
- 影响面: `packages/bizsim-pack/src/hitl/answers.mjs`, `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/trace-log.mjs`, `tests/hitl/hitl.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / HITL authenticity & malformed answer batch
- 选层理由: `tests/hitl/hitl.spec.mjs` exercises real `apply(ctx)` `tools/pre-execute` wiring and `readOperatorAnswerBatch` in-process without LLM network mocking.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/hitl/*.spec.mjs tests/lib/host/dsh-agent-loop-host.spec.mjs tests/lib/host/host-trace-log.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (42/42 pass), `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x2.
- 证据坐标: `tests/hitl/hitl.spec.mjs`
- 先红检查: Observed 2 RED failures in `tests/hitl/hitl.spec.mjs` before modifying `answers.mjs` and `index.js`.
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped strictly to HITL answer integrity across `src/hitl/answers.mjs` and `src/index.js`.
