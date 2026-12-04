# Tasks

## 1. Egress Fence Containment Hardening

- [x] 1.1 Add red regression tests in `tests/hitl/egress.spec.mjs` (updating synthetic `/opt/pack/...` to `packRoot()`) and observe 4 RED failures before implementation.
- [x] 1.2 Export `SHELL_TOOLS` from `packages/bizsim-pack/src/host/trace-log.mjs` and harden `shellEgressDecision` (`SHELL_TOOLS`, `args.workdir`, canonicalized `cli.mjs`) and `webEgressDecision` (pre-v2 `restricted`/`secret`/corrupt ledger check) in `packages/bizsim-pack/src/hitl/egress.mjs`.
- [x] 1.3 Run `egress.spec.mjs`, `hitl.spec.mjs`, `dsh-agent-loop-host.spec.mjs`, `host-trace-log.spec.mjs`, `defensive-coverage.spec.mjs`, update `suite-census.json`, run `verify:fast`, and run `prove-red` x4.

## 2. Sighting

- [x] 2.1 Real entry: `tools/pre-execute` invokes `shellEgressDecision` / `webEgressDecision`; verified across 40/40 HITL + AgentLoop + defensive tests.
- [x] 2.2 Falsifier: Reverting each minimal hunk in BUG-479/480/486/487 triggers RED in `tests/hitl/egress.spec.mjs`.

## Delivery Record

- 外部行为: Restricted/secret (including v1/unversioned) runs deny Web tools, enforce shell containment on `pwsh` alongside `bash`, deny escaping `workdir`, and permit only the real installed `packRoot()/scripts/bsim/cli.mjs`.
- 影响面: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/host/trace-log.mjs`, `tests/hitl/egress.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / containment bypass
- 选层理由: `tests/hitl/egress.spec.mjs` and `tests/lib/host/dsh-agent-loop-host.spec.mjs` directly exercise `shellEgressDecision`, `webEgressDecision`, and real DSH `tools/pre-execute` hook dispatch in-process.
- 台阶: 2
- 实际跑了什么: `node --import ./checks/test/preload.mjs --test tests/hitl/*.spec.mjs tests/lib/host/dsh-agent-loop-host.spec.mjs tests/lib/host/host-trace-log.spec.mjs tests/contracts/defensive-coverage.spec.mjs` (40/40 pass), `pnpm test:census -- --update`, `pnpm verify:fast`, `pnpm backlog:prove-red` x4.
- 证据坐标: `tests/hitl/egress.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`
- 先红检查: Observed all 4 new tests in `tests/hitl/egress.spec.mjs` FAIL (`actual: undefined !== 'deny'`) prior to modifying `egress.mjs`.
- 未执行的检查: `pnpm test`, `pnpm test:coverage`, `pnpm test:mutants` (deferred to final settlement)

## Deviation Register

- none: all 4 bugs belong to `egress.mjs` restricted containment contract and share `tests/hitl/egress.spec.mjs`.
