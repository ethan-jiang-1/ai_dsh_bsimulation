# Tasks

## 1. Resolve superseded check failures in cockpit process projection

- [x] 1.1 Add failing regression test in `tests/lib/cockpit/cockpit-process.spec.mjs` (`BUG-311`)
- [x] 1.2 Resolve covered `check:<g>` failures on `advance:<phase> PASS`, derive `done` stage for published `closed`, and add `check:brief` to `PHASE_LOG_GATES.reviewed`
- [x] 1.3 Run `pnpm backlog:prove-red BUG-311-cockpit-closed-phase-blocked-by-past-check-fail` and update `docs/reference/spec-trace.md`

## 2. Sighting

- [x] 2.1 Real entry: Process projection on a closed published run with an earlier `check:brief FAIL` shows `closed.stage === 'done'` and `closed.exception === null`
- [x] 2.2 Falsifier: remove superseded-gate resolution in `process.mjs`; `tests/lib/cockpit/cockpit-process.spec.mjs` and `prove-red` fail red

## Delivery Record

- 外部行为: 已完成 `advance:closed` 并 `publish`（`accepted_working_view`）的案例，即使历史上曾有 `check:brief` 等门禁失败并被后续 `advance` 覆盖通过，Process 视图不再将 `closed` 误报为 `blocked` / `{ key: 'gate' }`；晚于最后一次覆盖 `advance` 的新失败仍保持 `blocked`。
- 影响面: `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/lib/check.mjs`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `docs/reference/spec-trace.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/gates/gates.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/lib/cockpit/cockpit.e2e.mjs && pnpm typecheck`
- 证据坐标: `tests/lib/cockpit/cockpit-process.spec.mjs :: closed published run with earlier check:brief FAIL does not render blocked`
- 先红检查: `node --test --test-name-pattern="closed published run with earlier check:brief FAIL does not render blocked" tests/lib/cockpit/cockpit-process.spec.mjs` failed before fix (`AssertionError: 'blocked' !== 'done'`)
- 未执行的检查: 无

## Deviation Register

- none: scoped process projection fix | no deviation
