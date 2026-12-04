# Tasks

## 1. Harden tools/pre-execute containment and egress guards

- [x] 1.1 Add 5 red regression tests (`BUG-519`, `BUG-520`, `BUG-521`, `BUG-538`, `BUG-540`) in `tests/hitl/egress.spec.mjs` and `tests/hitl/hitl.spec.mjs` and observe 5 RED failures before implementation
- [x] 1.2 Implement fixes in `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/src/hitl/egress.mjs`, and `packages/bizsim-pack/src/index.js`
- [x] 1.3 Run `tests/hitl/*.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/contracts/defensive-coverage.spec.mjs`, `tests/cli/cross-consumer-dirty-home.e2e.mjs`, `tests/contracts/host-exports.spec.mjs`, `pnpm test:census -- --update`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `tools/pre-execute` hook dispatch in `packages/bizsim-pack/src/index.js` and `egress.mjs` predicates (`answersWriteDecision`, `shellEgressDecision`, `webEgressDecision`)
- [x] 2.2 Falsifier: applying each card's reverse diff fails its named regression test (`pnpm backlog:prove-red`)

## Delivery Record

- 外部行为: `tools/pre-execute` fails closed without throwing on malformed `research/plan.json` `urls` or hook errors, resolves relative write paths and omitted restricted shell `workdir` against DSH's actual session `workingDirectory`, blocks shell path-variant/symlink/script mutations on `human/ANSWERS.json` and `bin/bsim*`, and rejects tampered case CLI wrappers on restricted runs.
- 影响面: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/lib/init.mjs`, `tests/hitl/egress.spec.mjs`, `tests/hitl/hitl.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: pre-execute tool containment / egress bypass / uncaught TypeError
- 选层理由: `tests/hitl/*.spec.mjs` and `tests/lib/host/dsh-agent-loop-host.spec.mjs` exercise `tools/pre-execute` and `egress.mjs` decisions directly in-process over real DSH `AgentLoop`; spawning `bsim` subprocesses would not see the Cordis host hook.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/hitl/*.spec.mjs tests/lib/host/dsh-agent-loop-host.spec.mjs tests/contracts/defensive-coverage.spec.mjs tests/cli/cross-consumer-dirty-home.e2e.mjs tests/contracts/host-exports.spec.mjs` (50/50 pass), `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm openspec:check`
- 证据坐标: `tests/hitl/egress.spec.mjs`, `tests/hitl/hitl.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`
- 先红检查: Observed all 5 new tests FAIL RED before modifying `src/` (`TypeError: Cannot read properties of null (reading 'url')`, `undefined !== 'deny'` across BUG-520/521/538/540).
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants`, `pnpm verify --strict-warnings` (deferred to final batch settlement)

## Deviation Register

- none: all five bugs belong to `tools/pre-execute` containment in `index.js` + `egress.mjs`
