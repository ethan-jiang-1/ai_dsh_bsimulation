# Tasks

## 1. Write-fence L1 redesign

- [x] 1.1 Add failing regression samples (`A40`–`A47`, `B14`–`B15`, and cross-platform test) to `tests/hitl/bash-differential.e2e.ts` and flip inline-interpreter allow assertions in `tests/hitl/write-fence-matrix.spec.ts`
- [x] 1.2 Export shared `dashOOutputTargets`, `uniqOutputTargets`, `lessOutputTargets` in `packages/bizsim-pack/src/lib/shell.ts`, wire them into `appendReadonlyOutputTargets`, tighten `pythonModuleWriteInfo` and `INTERPRETER_PRELOAD_FLAGS.perl`, and block piped stdin into `INTERPRETER_HEADS` (including wrapped `sh -c`/`bash -c` and compound `{ ...; }`, except read-only `json.tool`)
- [x] 1.3 In `packages/bizsim-pack/src/hitl/egress.ts`, unify `perl`/`ruby` under `INTERPRETER_HEADS`, delete `SCRIPT_WRITE_PRIMITIVE`, refuse inline/heredoc/stdin/preload/discovery interpreter invocations as a class (preserving governed `bsim` CLI, read-only Python modules, and `human-owned` operand messages), wire `base64`/`uniq`/`less`/`more` into `outputTargetsOf`, and hoist `outputTargetsOf` in `resolvedStatementMatch`
- [x] 1.4 Update `packages/bizsim-pack/README.md` (`Agent write boundary`)

## 2. Sighting

- [x] 2.1 Real entry: `answersWriteDecision` and `evaluateHostToolGuard` exercised via `tests/hitl/bash-differential.e2e.ts` with real `/bin/bash -c` SHA-256 oracle
- [x] 2.2 Falsifier: `pnpm backlog:prove-red BUG-1215-write-fence-inline-interpreters-and-readonly-outputs` reverts the fix and confirms RED -> GREEN

## Delivery Record

- 外部行为: Bound cases refuse arbitrary inline/stdin/heredoc/pipe/preload/discovery interpreter calls and `base64`/`uniq`/`less`/`more` writes targeting protected or role-owned case paths.
- 影响面: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/README.md`, `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/write-fence-matrix.spec.ts`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: shell write-fence bypass (static regex miss / missing read-only command output flags)
- 选层理由: `tests/hitl/bash-differential.e2e.ts` runs real `/bin/bash -c` SHA-256 mutations alongside `answersWriteDecision` and `evaluateHostToolGuard`, the lowest seam that catches both parser and policy misses.
- 台阶: 3
- 实际跑了什么: `source tools/dev/env.sh && pnpm verify --strict-warnings` (32/32 PASS, report `runtime/reports/verify/2026-12-27T13-02-39-371Z.json`), `pnpm exec vitest run --config vitest.config.ts tests/hitl/bash-differential.e2e.ts tests/hitl/egress.spec.ts` (2/2 files, 50/50 passed; prior 4/4 files 66/66 passed; prior full `pnpm verify:closeout` on `6680759a` ran `pnpm test`: 396 files / 3758 tests PASS), `pnpm build:pack`
- 证据坐标: `tests/hitl/bash-differential.e2e.ts` (`A40`–`A47`, `B14`–`B15`, `inline interpreters and readonly output flags fail closed across platforms`), `tests/hitl/write-fence-matrix.spec.ts`
- 先红检查: `task-225`: `base64 -D -o state.json` and `python3 -c "print(1+1)"` returned `undefined` instead of `'deny'`
- 未执行的检查: none
- 删除项: Deleted `SCRIPT_WRITE_PRIMITIVE_SOURCE` / `SCRIPT_WRITE_PRIMITIVE` regex band-aid and duplicate `perl`/`ruby` `editorVerdict` branches in `egress.ts`.
- 归属文件: `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/README.md`, `tests/hitl/bash-differential.e2e.ts`, `tests/hitl/write-fence-matrix.spec.ts`

## Deviation Register

- none: scoped directly to `BUG-1215` and `platform/host-runtime`
