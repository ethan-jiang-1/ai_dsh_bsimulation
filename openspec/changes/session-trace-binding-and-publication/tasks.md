# Tasks

## 1. Binding

- [x] 1.1 `markHostViewSession`/`isHostViewSession` become process-wide (BUG-668)
- [x] 1.2 `attachSession` reads the whole log and binds the last committed working directory (BUG-669)
- [x] 1.3 The host bind refuses a verifiable foreign owner and relinks a stale one for a verified requester (BUG-673)

## 2. Trace and publication

- [x] 2.1 `traceRun` flags a session working in another run as foreign (BUG-670)
- [x] 2.2 `turn/start` resets `turnEnded`/`lastTurnOutcome` (BUG-671)
- [x] 2.3 Whole-file zstd reads keep the complete frames before a torn tail (BUG-672)
- [x] 2.4 `findWorkspaceSessions` decides from a bounded tail with a head fallback (BUG-674)
- [x] 2.5 Red: `tests/lib/host/session-trace-contract.spec.ts` (7 tests)

## 3. Expectations

- [x] 3.1 Owner-guard tests use a verifiable owner (the refusal is about a real owner)
- [x] 3.2 The corrupt-tail fixture asserts the repaired-read contract

## Delivery Record

- 外部行为: a moved session binds only the run it works in; TRACE.md names a foreign session; an open turn fails trace; a torn tail keeps evidence readable and a stale receipt refused; a verified session relinks a stale owner; the orphan listing includes the working session.
- 影响面: `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `tests/lib/host/session-trace-contract.spec.ts`, `tests/lib/host/host-session-link.spec.ts`, `tests/lib/host/host-workspace.spec.ts`, `tests/lib/evidence/session-log-cost.spec.ts`, `checks/test/suite-census.json`, `tests/lib/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: protocol drift (a wrong run bound), persistence (a receipt accepted over a torn log), CLI exit
- 选层理由: the trace/session-log seam is the lowest one that reads the real log; a browser or CLI wrapper would add a process without adding a shape.
- 台阶: 2 (in-process trace suite over real log fixtures)
- 实际跑了什么: `pnpm typecheck`; `pnpm lint`; `pnpm test:spec`; `pnpm test:census`; per-card `pnpm backlog:prove-red`
- 证据坐标: `tests/lib/host/session-trace-contract.spec.ts` (7 tests); each card's `## 红绿证据`
- 先红检查: reverse-applying the source diff makes the named test fail (each card's diff)
- 未执行的检查: `pnpm test:client:whole` (no client change); `pnpm test:mutants` (no mutant entry)

## Deviation Register

- none: one change; the two test-expectation updates encode the new contract
  (a verifiable owner still refuses; a repaired tail is readable).
