# Tasks

## 1. Wave 0.4 State Transaction Precondition Order

- [x] 1.1 Add RED regression test in `tests/lib/run/lock-internals.spec.ts` proving `options.expect` runs before `mutate` and `validateState` for both `mutateStateWithAudit` and `mutateState`
- [x] 1.2 Move `options.expect` before `mutate`/`validateState` in `mutateStateWithAudit` and delegate `mutateState` to `mutateStateWithAudit` (`packages/bizsim-pack/src/lib/state.ts`)
- [x] 1.3 Verify `pnpm build:pack && pnpm test:spec && pnpm test:e2e`, commit together, run `pnpm backlog:prove-red`, complete subagent review, and close out

## 2. Sighting

- [x] 2.1 Real entry: `mutateStateWithAudit` and `mutateState` reject a failing `options.expect` with 0 `mutate` invocations and stale error message, leaving `state.json` untouched
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-1209-mutate-state-with-audit-validates-before-expect --write-cards` reverts `state.ts` in a detached worktree, observes the regression fail RED, then pass GREEN on HEAD

## Delivery Record

- 外部行为: `mutateStateWithAudit` 与 `mutateState` 共享单一事务实现并在 `assertAgentPackCompat` 后、执行 `mutate`/`validateState` 之前校验 `options.expect`，陈旧写入不再触发回调或被校验报错掩盖
- 影响面: `packages/bizsim-pack/src/lib/state.ts`, `tests/lib/run/lock-internals.spec.ts`, `checks/mutants/run.ts`
- 验收面: L0, L1
- 证据等级: deterministic test
- 失败类: state-precondition-omitted (`options.expect` evaluated after `mutate` and `validateState`, duplicated transaction loop)
- 选层理由: `tests/lib/run/lock-internals.spec.ts` invokes real `mutateStateWithAudit`/`mutateState` against a real `initRun` bundle on disk
- 台阶: n/a
- 实际跑了什么: `pnpm build:pack`, `pnpm test:spec` (147s PASS), `pnpm test:e2e` (162s PASS), `pnpm exec tsx checks/mutants/run.ts --files packages/bizsim-pack/src/lib/state.ts` (M76/M77/M78 KILLED), `pnpm backlog:prove-red BUG-1209-mutate-state-with-audit-validates-before-expect --write-cards`
- 证据坐标: `runtime/logs/wave04-test-spec.log`, `runtime/logs/wave04-test-e2e.log`, `_backlog/bugs/BUG-1209-mutate-state-with-audit-validates-before-expect.md`
- 先红检查: `mutateStateWithAudit checks options.expect before running mutate or validateState` failed RED (`/stale-audit-marker/` did not match `'Error: invalid phase: nonexistent-phase'`)
- 未执行的检查: live browser/model eval not run because Wave 0.4 changes only `state.ts` transaction precondition ordering
- 删除项: 删除 `mutateState` 中重复的 `withLock`/`readState`/`assertAgentPackCompat`/`expect`/`mutate`/`validateState`/`deriveCompass`/`writeTransaction` 事务循环，改为直接委托 `mutateStateWithAudit`
- 归属文件: `packages/bizsim-pack/src/lib/state.ts`, `tests/lib/run/lock-internals.spec.ts`, `checks/mutants/run.ts`

## Deviation Register

- `checks/mutants/run.ts`: aligned `M78` mutation site to the collapsed single-owner transaction in `state.ts` (`deriveCompass(runDir, next, options.pending ?? null)`); caught by independent reviewer `a77862cf-3e04-43ed-af98-b960304814c7`
