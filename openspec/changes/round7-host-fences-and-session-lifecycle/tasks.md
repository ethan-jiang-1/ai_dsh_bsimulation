# Tasks

## 1. Host fences and session lifecycle

- [x] 1.1 Implement all 13 surgical fixes in `src/host/`, `src/hitl/`, `src/index.ts`
- [x] 1.2 Add `tests/lib/host/round7-host-fences.spec.ts` covering `BUG-1062..1074`
- [x] 1.3 Run `tests/lib/host/`, `tests/hitl/`, `pnpm typecheck`, and `pnpm verify:fast`

## 2. Sighting

- [x] 2.1 Real entry: `tests/lib/host/round7-host-fences.spec.ts` + `pnpm test:spec`
- [x] 2.2 Falsifier: per-card reverse patches via `pnpm backlog:prove-red --batch`

## Delivery Record

- 外部行为: Host fences, receipts, HITL answerers, role-guard rollback, session lifecycle transitions, and retry-breaker canonicalization all fail closed and enforce cross-workspace/symlink isolation.
- 影响面: `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/host/receipts.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/hitl/answers.ts`, `packages/bizsim-pack/src/index.ts`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: ParseGap / symlink containment / cross-workspace isolation / session lifecycle race / fail-open guard
- 选层理由: `tests/lib/host/` and `tests/hitl/` exercise every host guard, receipt, and session transition in-process in milliseconds without spawning Chrome or the CLI tarball.
- 台阶: 2
- 实际跑了什么: `pnpm test:spec` (178/178 after registering `round7-host-fences` in `tests/lib/README.md`; 1803/1803 incl. `doc-structure.spec.ts`), `pnpm test:e2e` (68/68, 649/649 passed), `pnpm verify:fast`
- 证据坐标: `tests/lib/host/round7-host-fences.spec.ts`, `tests/contracts/doc-structure.spec.ts`
- 先红检查: per-card `pnpm backlog:prove-red --batch` executed after checkpoint commit
- 未执行的检查: `test:entry` (tarball install runs in final Round 7 closeout sweep)

## Deviation Register

- none: all 13 host-boundary defects fixed directly at their owning modules.
