# Tasks

## 1. Shell, egress, role-guard, PEV, workspace, write, and retry-breaker fixes

- [x] 1.1 Add regression tests for all 16 carried bugs across `tests/hitl/egress-edge-paths.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/lib/host/host-workspace.spec.ts`, `tests/lib/host/retry-breaker-edge-paths.spec.ts`, `tests/lib/run/transaction-matrix.spec.ts`, and `tests/lib/gates/pev-contract.e2e.ts`
- [x] 1.2 Implement fail-closed fixes in `pev.ts`, `shell.ts`, `egress.ts`, `role-guard.ts`, `workspace.ts`, `write.ts`, and `retry-breaker.ts`; close `BUG-996` as `不修` (`artifact-gates.spec.ts:924`)
- [ ] 1.3 Run `pnpm openspec:check`, `pnpm lint`, `pnpm typecheck`, commit checkpoint, generate per-card reverse patches, run `prove-red`, complete independent review, and archive

## 2. Sighting

- [x] 2.1 Real entry: `answersWriteDecision` / `evaluateHostToolGuard` / `runGate(runDir, 'pev')` / `enterSession` / `writeTransaction` / `readRetryBreakerSnapshot` exercised directly in unit & e2e suites including `bash-differential.e2e.ts`
- [ ] 2.2 Falsifier: per-card fix-only reverse patches verified RED→GREEN via `pnpm backlog:prove-red`

## Delivery Record

- 外部行为: 16 条 Round 6 shell/host/egress/role-guard/PEV/workspace/write/retry-breaker 缺陷已修复并受永久回归覆盖；`BUG-996` 因与既有 `O_NOFOLLOW` 安全契约冲突关闭 `不修`。
- 影响面: `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate bypass / host isolation leak / silent data drop / state desync
- 选层理由: 直接覆盖 `answersWriteDecision`、`evaluateHostToolGuard`、`installHostToolGuards`、`runGate('pev')`、`enterSession`、`writeTransaction`、`readRetryBreakerSnapshot` 与真实 `/bin/bash -c` 差分测试
- 台阶: 2
- 实际跑了什么: pending final checkpoint run (`tests/hitl/*.spec.ts`, `bash-differential.e2e.ts`, `tests/lib/host/*.spec.ts`, `transaction-matrix.spec.ts`, `artifact-gates.spec.ts`, `pev-contract.e2e.ts` — 188/188 passed)
- 证据坐标: pending `prove-red` + reviewer ID
- 先红检查: pending `pnpm backlog:prove-red`
- 未执行的检查: `pnpm verify --strict-warnings`, `pnpm test`, `pnpm test:mutants` (deferred to final Round 6 sweep after Changes 3–5)

## Deviation Register

- `BUG-996-appendcontained-rejectsymlinks-false-eloop`: closed `不修` instead of relaxing `appendContained` `O_NOFOLLOW`, because `tests/lib/gates/artifact-gates.spec.ts:924` explicitly requires refusing symlinked leaves even when `{ rejectSymlinks: false }`.
