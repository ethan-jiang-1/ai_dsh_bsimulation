# Tasks

## 1. Scope blocked phase exception in buildProcessDetail

- [x] 1.1 Add failing regression test in `tests/lib/cockpit/cockpit-process.spec.mjs` (`BUG-309`)
- [x] 1.2 Guard `exceptionOf` with `phase.state === 'blocked'` in `packages/bizsim-pack/src/cockpit/process.mjs`
- [x] 1.3 Prove red->green via `pnpm backlog:prove-red` and update `docs/reference/spec-trace.md` on archive

## 2. Sighting

- [x] 2.1 Real entry: Process tab on a `status: 'blocked'` run shows the blocked notice only on the active blocked phase
- [x] 2.2 Falsifier: remove `&& phase.state === 'blocked'` in `process.mjs`; `tests/lib/cockpit/cockpit-process.spec.mjs` and `prove-red` fail red

## Delivery Record

- 外部行为: `status: 'blocked'` 案件的 `Process` 详情中，只有当前处于 `blocked` 状态的阶段携带 `{ key: 'blocked' }` 异常，已完成或未到达的阶段不再群发红色告警。
- 影响面: `packages/bizsim-pack/src/cockpit/process.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`
- 验收面: L0, L1
- 证据等级: deterministic test, accepted-contract consistency
- 实际跑了什么: `node --test tests/lib/cockpit/cockpit-process.spec.mjs tests/contracts/cockpit-documents.spec.mjs && pnpm typecheck`
- 证据坐标: `tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail attaches blocked exception only to the active blocked phase`
- 先红检查: `node --test tests/lib/cockpit/cockpit-process.spec.mjs` failed before fix (`non-blocked phase intake (done) must not carry blocked exception`)
- 未执行的检查: 无

## Deviation Register

- none: scoped `exceptionOf` fix | no deviation
