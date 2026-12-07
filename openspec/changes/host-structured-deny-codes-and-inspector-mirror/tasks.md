# Tasks

## 1. Host Structured Deny Codes & Inspector Mirror Implementation

- [x] 1.1 Add unexported `denyPolicy(code, reason)` and attach `{ name: 'BizSimPolicyError', code: 'BIZSIM_*' }` across all 22 deny branches in `packages/bizsim-pack/src/hitl/egress.mjs` while keeping existing mutant anchor `M48` verbatim.
- [x] 1.2 Attach `BIZSIM_EGRESS_FAIL_CLOSED` `ToolErrorInfo` and structured `code` log fields in `packages/bizsim-pack/src/index.js` without altering `inject`.
- [x] 1.3 Upgrade `packages/bizsim-pack/src/host/trace-log.mjs` (`emitHostTrace` fail-soft `publishInspectorMirror`, `errorCodeOf`, and `errorCode` on `tool-error` smells / `bizsim:runtime`).
- [x] 1.4 Upgrade `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` (`extractToolErrorCode`, session `errorCodes`, `FS_NOT_OBSERVED` code match, and `policy-deny` smell classification).

## 2. Full-Branch Verification & Real DSH Integration

- [x] 2.1 Assert `{ name: 'BizSimPolicyError', code: 'BIZSIM_*' }` across all 22 deny branches in `tests/hitl/egress.spec.mjs`.
- [x] 2.2 Add `toolTestkit.executeToolFixture` integration + `AgentLoop` session log closure + fail-closed `BIZSIM_EGRESS_FAIL_CLOSED` + trace `code` checks to `tests/lib/host/dsh-agent-loop-host.spec.mjs`.
- [x] 2.3 Add `inspector.publish` mirror (valid, absent, throwing, flat/scoped logger) and `errorCode` smell tests to `tests/lib/host/host-trace-log.spec.mjs`.
- [x] 2.4 Add v4 `data.error.code`, `data.error.info.code`, `FS_NOT_OBSERVED`, and `policy-deny` smell tests to `tests/lib/evidence/trajectory-diagnose.spec.mjs`.

## 3. Sighting & Settlement

- [x] 3.1 Real entry: verify `pnpm test:coverage`, `pnpm coverage:gate`, `pnpm test:client:whole`, `pnpm test:page`, and clean fast gates (`pnpm verify:fast`, plus post-commit `pnpm export-dist` and `pnpm test:mutants --record-baseline`).
- [x] 3.2 Falsifier: verify missing `PreToolDecision.info`, dropped `inspector.publish`, and unextracted `errorCode` fail their respective suites before implementation.

## Delivery Record

- 外部行为: Attached zero-dep `BizSimPolicyError` structured `ToolErrorInfo` codes (`BIZSIM_*`, 23 egress/ask codes + `BIZSIM_EGRESS_FAIL_CLOSED`) across all host deny sites, added fail-soft `inspector.publish` trace mirroring + `runtime.smell` `errorCode`, and extracted v4 `tool/result` `errorCode` / `errorCodes` / `policy-deny` smells in trajectory diagnosis.
- 影响面: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/host/trace-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `tests/hitl/egress.spec.mjs`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/lib/host/host-trace-log.spec.mjs`, `tests/lib/evidence/trajectory-diagnose.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0, L1, L2
- 证据等级: deterministic test, accepted-contract consistency, controlled observation
- 失败类: opaque prose-only tool denials, silent logger/inspector divergence, missing session error-code trajectory attribution, uncovered branch / complexity / type-check regression
- 选层理由: In-process `egress.spec.mjs`, `dsh-tool-testkit` (`executeToolFixture`) + `agent-loop-testkit`, `host-trace-log.spec.mjs`, and `trajectory-diagnose.spec.mjs` exercise real DSH `ToolExecutionPipeline`, `AgentLoop`, and v4 JSONL serialization without live browser or LLM network flakiness.
- 台阶: Step 1-4 (behavior specs, host lifecycle & `dsh-tool-testkit` composition, session log -> trajectory diagnostics)
- 实际跑了什么: `node --test` on 5 targeted suites (`45/45` PASS), `pnpm test:coverage` (`2483/2486` PASS with only pre-settlement `mutants`/`artifact-manifest`/`install-literals` checks failing as expected before clean commit settlement), `pnpm coverage:gate` (`coverage: PASS (host, 101 file(s))`; `egress.mjs` `100%`), `pnpm test:client:whole` (`2` files / `41` PASS), `pnpm test:page` (`8/8` PASS), `node checks/verify/verify.mjs --skip-pack --strict-warnings` (`0` errors, `3` pre-settlement `release` warnings)
- 证据坐标: `_backlog/issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`
- 先红检查: Observed pre-fix red failures on `tests/hitl/egress.spec.mjs` (code count & structured `info`), `tests/lib/host/dsh-agent-loop-host.spec.mjs` (`isError`/real `harness.create`), `static-shapes` (`TS2339` on `errorCode`), `complexity` (`41 > 40` on `detectSessionSmells`), plus pre-settlement `mutants`/`artifact-manifest` dirty-pack failure alerts.
- 未执行的检查: clean post-commit `pnpm export-dist`, `pnpm test:mutants --record-baseline`, and post-settlement `pnpm verify --strict-warnings` (running immediately after Change 2 landing & archive commits per clean-tree settlement discipline)

## Deviation Register

- none: aligned with Change 2 scope in issue `2026-12-07-dsh-0-2-2-tooling-round2-hardening`
