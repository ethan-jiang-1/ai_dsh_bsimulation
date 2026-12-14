# Tasks

## 1. Host re-anchor, non-mutating retry breaker, and Cockpit sessionQuery

- [x] 1.1 Write and run RED test `tests/lib/host/host-reanchor-and-breaker.spec.ts` covering Lead dynamic `[BizSim Case Anchor]` across `bsim advance` + compaction replacement, subagent/unbound isolation, 3x policy / 4x `bash` `[exit code: 2]` (`isError: false`) breaker trip (`BIZSIM_RETRY_CIRCUIT_BREAKER`) without mutating `tools/result`, `read` exemption, reset on success/`turn/start`/`state.json` change, and dispose cleanup
- [x] 1.2 Add `RETRY_CIRCUIT_BREAKER` to `packages/bizsim-pack/src/shared/contracts.ts`, export shared error helpers in `src/host/trace-log.ts`, implement `src/host/case-anchor.ts` and `src/host/retry-breaker.ts`, and wire both in `src/index.ts`
- [x] 1.3 Update `src/cockpit/process.ts` (`preloadedSubagents`) and `src/cockpit/routes.ts` (`ctx.sessionQuery.traceSession` with `1500ms` timeout and bounded fallback) + expand `tests/lib/cockpit/cockpit-process.spec.ts`
- [x] 1.4 Add 2 `/compact` eval slices (`probes/eval/cases/`, update `21 -> 23`), add `$0` `dsh-llm-mock-server` recovery test in `tests/evidence/reanchor-and-breaker-recovery.e2e.ts`, close `T-012` in `openspec/triggers.md`, and update `src/README.md`, `tests/lib/README.md`, and `docs/reference/spec-trace.md` (at archive)

## 2. Sighting

- [x] 2.1 Real entry: real DSH `AgentLoop`/`SystemPrompt`/`ToolsService` + `/bizsim/projection?detail=process` route + `$0` `dsh-llm-mock-server` host turn
- [x] 2.2 Falsifier: verified pre-implementation RED on `tests/lib/host/host-reanchor-and-breaker.spec.ts` (`bound Lead must receive bizsim:case-anchor context` and `BIZSIM_ERROR_CODES.RETRY_CIRCUIT_BREAKER === undefined`); confirmed `detectShellExitFailure` and `traceSession` fallback assertions fail when bypassed

## Delivery Record

- 外部行为: bound `lead` sees updated `<= 250 B` case anchor across `bsim advance` and compaction; retry loops block cleanly via `BIZSIM_RETRY_CIRCUIT_BREAKER` without mutating tool results and reset on recovery; online `detail=process` surfaces `sessionQuery` lineage
- 影响面: `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/host/trace-log.ts`, `packages/bizsim-pack/src/host/case-anchor.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/README.md`, `probes/eval/cases/compact-post-advance-reanchor-basis/case.json`, `probes/eval/cases/compact-post-h2-reanchor-deliver/case.json`, `probes/eval/run.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/README.md`, `tests/evidence/reanchor-and-breaker-recovery.e2e.ts`, `openspec/triggers.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: prompt runtime-context drift / KV-cache static section mutation / tool-result mutation (`R-006`) / false-positive deadlock / Cockpit route async drop / sessionQuery fallback
- 选层理由: real in-process Cordis `SystemPrompt` + `RuntimeContextProjection` + `ToolsService` + `AgentLoop` + `$0` `dsh-llm-mock-server` exercise the exact DSH lifecycle deterministically at lowest cost
- 台阶: 3/4/5
- 实际跑了什么: `npx tsc --noEmit -p tsconfig.scripts.json`, `pnpm lint`, `pnpm openspec:check`, `pnpm build:pack`, `pnpm verify --strict-warnings` (32 gates PASS), `pnpm test:spec` (146 files / 1504 tests PASS), `pnpm test:e2e` (61 files / 584 tests PASS), `pnpm test:evidence` (8 files / 25 tests PASS), `pnpm test:checks` (102 files / 837 tests PASS), `pnpm test:client:whole` (6 files / 43 tests PASS), `pnpm probe:eval -- --self-check` (23 slices across 7 categories + `dsh-web-replay` PASS)
- 证据坐标: `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/evidence/reanchor-and-breaker-recovery.e2e.ts`, `probes/eval/cases/compact-post-advance-reanchor-basis/case.json`, `probes/eval/cases/compact-post-h2-reanchor-deliver/case.json`
- 先红检查: pre-edit run of `npx vitest run tests/lib/host/host-reanchor-and-breaker.spec.ts` failed 2/2 (`AssertionError: bound Lead must receive bizsim:case-anchor context`; `RETRY_CIRCUIT_BREAKER` undefined)
- 未执行的检查: none

## Deviation Register

- none: aligns 1:1 with issue 2026-12-14-dsh-native-reanchor-breaker-and-session-query
