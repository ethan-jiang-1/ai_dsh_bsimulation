# Tasks

## 1. DSH v4 Turn-End Classification & Child Subagent Trace Enforcement

- [x] 1.1 Add red regression test for `BUG-376` (`tests/lib/evidence/trace.spec.mjs :: DSH v4 turn/end with error, aborted, max-tokens, or interrupted reason fails trace and records aborted in diagnosis`).
- [x] 1.2 Add red regression test for `BUG-378` (`tests/lib/evidence/trace.spec.mjs :: trace gate rejects crashed, stalled, and zero-output child subagents instead of satisfying required roles`).
- [x] 1.3 Implement single-owner `classifyTurnEnd(type, data)` and `retryDetail` in `packages/bizsim-pack/src/lib/session-log.mjs`, reuse it in `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, and pin the export in `tests/contracts/module-surface.spec.mjs`.
- [x] 1.4 Propagate child turn-completion fields in `packages/bizsim-pack/src/lib/trace.mjs::childSessionsForRun` (and `traceRun`) and enforce completed child turns + visible output in `packages/bizsim-pack/src/lib/gates/trace.mjs::checkTrace`.
- [x] 1.5 Refresh `checks/test/suite-census.json` and verify all trace/evidence/surface/contract suites and `pnpm verify:fast`.

## 2. Sighting

- [x] 2.1 Real entry: `runGate(runDir, 'trace')`, `summarizeSessionLog`, `diagnoseRun`, `traceEvents`, and `freezeTraceSummary` observe real DSH v4 `turn/end` (`reason.kind: 'error' | 'aborted' | 'max-tokens' | 'interrupted'`) and reject crashed/stalled/zero-output child subagents (`tests/lib/evidence/trace.spec.mjs`, 108/108 across 7 suites).
- [x] 2.2 Falsifier: per-card reverse patches fail `BUG-376` (`session-log.mjs` + `trajectory-diagnose.mjs`) and `BUG-378` (`trace.mjs` + `gates/trace.mjs`) independently via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: `bsim check --gate trace`、`bsim trace`（含 `--events` 与冻结摘要）及 `diagnoseRun` 按真实 DSH v4 `turn/end` `data.reason.kind` 识别失败/中止/超限/中断回合，并拒绝崩溃、永久卡死或零可见输出的子代理充当必需角色。
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs`, `packages/bizsim-pack/src/lib/trace.mjs`, `packages/bizsim-pack/src/lib/gates/trace.mjs`, `tests/lib/evidence/trace.spec.mjs`, `tests/contracts/module-surface.spec.mjs`, `checks/test/suite-census.json`
- 验收面: L1
- 证据等级: deterministic test
- 失败类: gate / protocol / session-log schema fidelity
- 选层理由: 既往测试手写 DSH v4 永不发出的 `turn/failed`/`turn/aborted`，绕过了真实 `turn/end` + `data.reason.kind` 协议形状；在 `tests/lib/evidence/trace.spec.mjs` 直接以真实 DSH v4 事件驱动 `runGate('trace')`、`summarizeSessionLog`、`diagnoseRun`、`traceEvents` 与 `freezeTraceSummary` 是覆盖全链路且 <2s 的最低确定性层。
- 台阶: 2
- 实际跑了什么: `node --test tests/lib/evidence/trace.spec.mjs tests/lib/evidence/session-log.spec.mjs tests/lib/evidence/trajectory-interrupted.spec.mjs tests/lib/evidence/trajectory-diagnose.spec.mjs tests/contracts/module-surface.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/cli/surface.e2e.mjs` (108/108 pass); `pnpm test:census`; `pnpm backlog:prove-red BUG-376-trace-and-diagnosis-blind-to-dsh-turn-end-error-and-abort` & `BUG-378-trace-gate-accepts-crashed-and-stalled-child-subagents` (both RED then GREEN); `pnpm verify:fast` (PASS)
- 证据坐标: `tests/lib/evidence/trace.spec.mjs :: DSH v4 turn/end with error, aborted, max-tokens, or interrupted reason fails trace and records aborted in diagnosis`; `tests/lib/evidence/trace.spec.mjs :: trace gate rejects crashed, stalled, and zero-output child subagents instead of satisfying required roles`
- 先红检查: `node --test --test-name-pattern="DSH v4 turn/end with error|trace gate rejects crashed" tests/lib/evidence/trace.spec.mjs` -> 2/2 FAIL (`BUG-376`: `'end' !== 'error'`; `BUG-378`: `crashed child subagents must fail trace gate (true !== false)`)
- 未执行的检查: `pnpm test` (full suite will run right after C0 closeout), `pnpm verify` (pack-artifact/pack-install skipped in `verify:fast`, will run at C0 closeout)

## Deviation Register

- none: landed as scoped without altering `cockpit/process.mjs` subagent schema or `vendor/dsh`.
