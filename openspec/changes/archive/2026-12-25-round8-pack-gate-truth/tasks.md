# Tasks

## 1. Pack gate YAML truth fixes

- [x] 1.1 Red tests landed in `tests/checks/gates/round8-pack-gate-truth.test.ts` (registered in `tests/checks/README.md`)
- [x] 1.2 Fixes landed in `checks/gates/pack.ts` and `checks/gates/zero-approval.ts`
- [x] 1.3 Existing pack/framework/zero-approval suites stay green (83 passed)

## 2. Sighting

- [x] 2.1 Real entry: `pnpm verify:fast` (pack gate) rejects the clobber shapes and accepts the valid overrides
- [x] 2.2 Falsifier: `pnpm backlog:prove-red --batch BUG-1173 … BUG-1198` shows per-card RED→GREEN

## Delivery Record

- 外部行为: the pack config-clobber gate reads block, flow, quoted, list-valued and block-scalar YAML shapes with last-row-wins semantics and entry-level row detection; zero-approval catches quoted `approval: never`.
- 影响面: `checks/gates/pack.ts`, `checks/gates/zero-approval.ts`, `tests/checks/gates/round8-pack-gate-truth.test.ts`, `tests/checks/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: packet gate false-pass / false-fail from hand-written YAML heuristics; approval scan quote gap
- 选层理由: the in-process gate suite exercises `checkPack`/`checkZeroApproval` directly against the same temp fixture shape the existing framework suite uses; spawning a CLI adds no new assertion face.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/checks/gates/round8-pack-gate-truth.test.ts` (7 passed), `pnpm exec vitest run … tests/checks/gates/framework.test.ts tests/checks/gates/zero-approval.test.ts tests/checks/gates/repo-gates.test.ts` (83 passed), `pnpm typecheck`, `pnpm verify:fast`, `pnpm backlog:prove-red --batch` (7/7)
- 证据坐标: `tests/checks/gates/round8-pack-gate-truth.test.ts`
- 先红检查: `pnpm backlog:prove-red --batch` after the checkpoint commit (RED on every card's own named test; GREEN on clean HEAD)
- 未执行的检查: `test:spec`, `test:e2e`, `test:checks`, `test:entry`, `pack-artifact`, `pack-install`, `test:coverage`, `test:mutants` (no shipped pack source moved)
- 删除项: the list-clears-keys branch and the union-by-id duplicate semantics are deleted from `collectRowConfigKeys`; the unquoted-only approval regex is deleted.
- 归属文件: `checks/gates/pack.ts`, `checks/gates/zero-approval.ts`, `tests/checks/gates/round8-pack-gate-truth.test.ts`, `tests/checks/README.md`

## Deviation Register

- none: all seven cards land inside their planned owner files without expanding scope.
