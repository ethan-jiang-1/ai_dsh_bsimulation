# Tasks

## 1. PEV Coverage & Anti-Tamper Fixes

- [x] 1.1 Add red regressions in `tests/lib/gates/comparison-round.e2e.mjs` (BUG-510) and `tests/lib/gates/pev-contract.e2e.mjs` (BUG-518) and confirm both fail RED before implementation.
- [x] 1.2 Fix `inspectedMembers` placement and `mutatingValidateToolCall` (`str_replace_editor`, `pwsh`, `HOST_WRITE_TOOLS`/`HOST_SHELL_TOOLS`) in `packages/bizsim-pack/src/lib/gates/pev.mjs`.
- [x] 1.3 Run `comparison-round.e2e.mjs`, `pev-contract.e2e.mjs`, `artifact-gates.spec.mjs`, `gates.spec.mjs`, `defensive-coverage.spec.mjs` (78/78 pass), update `suite-census.json`, commit, run `verify:fast`, and `prove-red` x2.

## 2. Sighting

- [x] 2.1 Real entry: `bsim check --gate pev` / `checkPev(runDir)` inspects `candidates/*/pev/c` and Lead session log calls.
- [x] 2.2 Falsifier: Reverting either `BUG-510` or `BUG-518` hunk fails its E2E regression via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: `checkPev` rejects confirmed comparison members whose `pev/c/` directory lacks valid `iter-*` iterations, and flags Lead `str_replace_editor` (non-`view`) and `pwsh` mutations to `VALIDATE.md`.
- 影响面: `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/lib/gates/comparison-round.e2e.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / PEV completeness & anti-tamper
- 选层理由: `comparison-round.e2e.mjs` and `pev-contract.e2e.mjs` invoke `checkPev` and `bsim check --gate pev` end-to-end against real run bundles and session logs.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/lib/gates/comparison-round.e2e.mjs tests/lib/gates/pev-contract.e2e.mjs tests/lib/gates/artifact-gates.spec.mjs tests/lib/gates/gates.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (78/78 pass), `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x2.
- 证据坐标: `tests/lib/gates/comparison-round.e2e.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
- 先红检查: Observed both new regressions FAIL RED (`true !== false`) before modifying `pev.mjs`.
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped strictly to `packages/bizsim-pack/src/lib/gates/pev.mjs`.
