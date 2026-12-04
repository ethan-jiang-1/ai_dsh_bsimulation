# Tasks

## 1. Shell Fence Hardening

- [x] 1.1 Add red P0 regression test in `tests/hitl/egress.spec.mjs` for newline/CR/redirection/process-substitution/`&` bypasses and verify RED before fixing.
- [x] 1.2 Harden `SHELL_CHAIN` and `SHELL_ALLOW` in `packages/bizsim-pack/src/hitl/egress.mjs`.
- [x] 1.3 Run `tests/hitl/egress.spec.mjs`, `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red`, and independent subagent review.

## 2. Sighting

- [x] 2.1 Real entry: `shellEgressDecision(runDir, 'bash', { command })` blocks all bypass vectors while allowing `./bin/bsim status .` and `bsim advance . --to framed`.
- [x] 2.2 Falsifier: revert `SHELL_CHAIN` / `SHELL_ALLOW`; `tests/hitl/egress.spec.mjs` and `backlog:prove-red` fail red.

## Delivery Record

- 外部行为: `shellEgressDecision` denies newlines (`\n`/`\r`), redirections (`>`/`<`), process substitutions (`<(`/`>(`), and `&` chaining on restricted/secret runs.
- 影响面: `packages/bizsim-pack/src/hitl/egress.mjs`, `tests/hitl/egress.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / restricted-run shell egress bypass
- 选层理由: `tests/hitl/egress.spec.mjs` exercises `shellEgressDecision` directly against real restricted-Basis run directories.
- 台阶: 2
- 实际跑了什么: `node --test tests/hitl/egress.spec.mjs` (10/10 pass), `pnpm verify:fast` (pass)
- 证据坐标: `tests/hitl/egress.spec.mjs`
- 先红检查: `shellEgressDecision denies newlines, redirections, and process substitution on restricted runs` confirmed RED (`undefined !== 'deny'`) before `egress.mjs` edit
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: scoped strictly to `hitl/egress.mjs`.
