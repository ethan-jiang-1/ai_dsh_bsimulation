# Tasks

## 1. Host Structured Deny Codes & Inspector Mirror Implementation

- [ ] 1.1 Add unexported `denyPolicy(code, reason)` and attach `{ name: 'BizSimPolicyError', code: 'BIZSIM_*' }` across all 22 deny branches in `packages/bizsim-pack/src/hitl/egress.mjs` while keeping existing mutant anchor `M48` verbatim.
- [ ] 1.2 Attach `BIZSIM_EGRESS_FAIL_CLOSED` `ToolErrorInfo` and structured `code` log fields in `packages/bizsim-pack/src/index.js` without altering `inject`.
- [ ] 1.3 Upgrade `packages/bizsim-pack/src/host/trace-log.mjs` (`emitHostTrace` fail-soft `publishInspectorMirror`, `errorCodeOf`, and `errorCode` on `tool-error` smells / `bizsim:runtime`).
- [ ] 1.4 Upgrade `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` (`extractToolErrorCode`, session `errorCodes`, `FS_NOT_OBSERVED` code match, and `policy-deny` smell classification).

## 2. Full-Branch Verification & Real DSH Integration

- [ ] 2.1 Assert `{ name: 'BizSimPolicyError', code: 'BIZSIM_*' }` across all 22 deny branches in `tests/hitl/egress.spec.mjs`.
- [ ] 2.2 Add `toolTestkit.executeToolFixture` integration + `AgentLoop` session log closure + fail-closed `BIZSIM_EGRESS_FAIL_CLOSED` + trace `code` checks to `tests/lib/host/dsh-agent-loop-host.spec.mjs`.
- [ ] 2.3 Add `inspector.publish` mirror (valid, absent, throwing, flat/scoped logger) and `errorCode` smell tests to `tests/lib/host/host-trace-log.spec.mjs`.
- [ ] 2.4 Add v4 `data.error.code`, `data.error.info.code`, `FS_NOT_OBSERVED`, and `policy-deny` smell tests to `tests/lib/evidence/trajectory-diagnose.spec.mjs`.

## 3. Sighting & Settlement

- [ ] 3.1 Real entry: verify `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:client:whole`, `pnpm test:page`, `pnpm export-dist`, and `pnpm test:mutants --record-baseline`.
- [ ] 3.2 Falsifier: verify missing `PreToolDecision.info`, dropped `inspector.publish`, and unextracted `errorCode` fail their respective suites before implementation.

## Delivery Record

- 外部行为: Change 2 opened (attaching zero-dep `BizSimPolicyError` codes on all 23 host deny paths, fail-soft `inspector.publish` mirror, and trajectory `errorCode` extraction)
- 影响面: - delivery: pack (`packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`)
  - delivery: tests (`tests/hitl/egress.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`)
- 验收面: L0, L1
- 证据等级: deterministic test, accepted-contract consistency
- 失败类: opaque prose-only tool denials, silent logger/inspector divergence, missing session error-code trajectory attribution, uncovered branch regression
- 选层理由: In-process `egress.spec.mjs`, `dsh-tool-testkit` + `agent-loop-testkit`, `host-trace-log.spec.mjs`, and `trajectory-diagnose.spec.mjs` exercise real DSH `ToolExecutionPipeline` and `AgentLoop` serialization without spawning external browsers or live models.
- 台阶: Step 1-4 (behavior specs, host lifecycle & `dsh-tool-testkit` composition, session log -> trajectory diagnostics)
- 实际跑了什么: `pnpm openspec:check` at change open (full verification runs on landing)
- 证据坐标: `_backlog/issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md`
- 先红检查: Planned at landing (asserting `BIZSIM_*` codes, `inspector.publish`, and `errorCodes` before editing `packages/bizsim-pack/src/`)
- 未执行的检查: `pnpm test:coverage`, `pnpm verify --strict-warnings`, `pnpm test:client:whole`, `pnpm test:page` (awaiting implementation landing)

## Deviation Register

- none: aligned with Change 2 scope in issue `2026-12-07-dsh-0-2-2-tooling-round2-hardening`
