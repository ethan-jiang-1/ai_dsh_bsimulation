# Tasks

## 1. Write-fence completeness & regression suite

- [x] 1.1 Add six red regression tests in `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/egress.spec.ts`, and `tests/lib/host/host-role-guards.spec.ts` covering BUG-796, BUG-797, BUG-800, BUG-801, BUG-807, BUG-808.
- [x] 1.2 Implement unified fixes in `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, and `packages/bizsim-pack/src/hitl/role-guard.ts`.

## 2. Sighting

- [x] 2.1 Real entry: `evaluateHostToolGuard` / `answersWriteDecision` verified against real `/bin/bash -c` differential (`tests/hitl/bash-differential.e2e.ts`) and Vitest HITL + host role-guard suites.
- [x] 2.2 Falsifier: each card carries its minimal `git diff -R` reverse patch and passes `pnpm backlog:prove-red <card>` RED then GREEN.

## Delivery Record

- 外部行为: Host `ctx.tools.guard()` enforces read-only view sessions, protected filenames outside cases, archive/patch mutations, read-only text commands, shell substitutions/control blocks, and obfuscated shell/interpreter writes consistently.
- 影响面: `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate / host write-fence bypass and false-positive misclassification
- 选层理由: `tests/hitl/*.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, and `tests/lib/host/host-role-guards.spec.ts` directly invoke `answersWriteDecision` and `evaluateHostToolGuard` at the lowest real seam with zero LLM latency.
- 台阶: 2
- 实际跑了什么: `npx vitest run tests/hitl/ tests/lib/host/host-role-guards.spec.ts` (60/60 passed), `pnpm build && pnpm typecheck && pnpm lint`, `pnpm verify:fast`, `pnpm backlog:prove-red` on all 6 cards.
- 证据坐标: `tests/hitl/write-fence-matrix.spec.ts`, `tests/hitl/egress.spec.ts`, `tests/lib/host/host-role-guards.spec.ts`, `tests/hitl/bash-differential.e2e.ts`
- 先红检查: BUG-796/797/800/801/807/808 all observed RED on unpatched tree and RED→GREEN via `pnpm backlog:prove-red`.
- 未执行的检查: `pnpm test:mutants`, `pack-artifact`, `pack-install` (scheduled at final full verification after all bug clusters land)

## Deviation Register

- none: all 6 bugs share the single `ctx.tools.guard()` write-fence contract and landed together.
