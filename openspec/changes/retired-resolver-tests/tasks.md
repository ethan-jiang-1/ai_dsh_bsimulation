# Tasks

## 1. Red

- [ ] 1.1 `pnpm test` names the two failures (they fail today, asserting the retired behavior)

## 2. Implementation

- [ ] 2.1 `tests/cli/env.spec.mjs`: the `.ts` case asserts the refusal and its message
- [ ] 2.2 `tests/lib/case/portability.e2e.mjs`: the repo-shaped case asserts exit 127 + guidance from both resolvers

## 3. Sighting

- [ ] 3.1 Real entry: `pnpm test` green (174 files)
- [ ] 3.2 Falsifier: restore the old assertions; the two named tests go red

## 4. Landing

- [ ] 4.1 `pnpm test:census` if the suite count changes
- [ ] 4.2 `pnpm backlog:prove-red BUG-119-retired-resolver-tests`; record RED then GREEN
- [ ] 4.3 `pnpm test`, `pnpm verify:fast`

## Delivery Record

- 外部行为: two tests assert the current resolver contract instead of the retired branches; no product change.
- 影响面: `tests/cli/env.spec.mjs`, `tests/lib/case/portability.e2e.mjs`, `checks/test/suite-census.json`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm test` before the edit named both failures; after the edit the two files run green and the full lane (174 files) passes; `pnpm backlog:prove-red BUG-119-retired-resolver-tests`.
- 证据坐标: `tests/cli/env.spec.mjs :: dshInvocation distinguishes ts, mjs, and a bare command`; `tests/lib/case/portability.e2e.mjs :: a repository-shaped pack above the workspace is not a resolver branch`
- 先红检查: `pnpm test` red at both files — `dshInvocation` threw where the test expected a tsx invocation, and the repo-shaped resolver exited 127 where the test expected status 0.
- 未执行的检查: no L1-L4 face (test assertions only).

## Deviation Register

- none: test lag from a landed contract; no product behavior changes.
